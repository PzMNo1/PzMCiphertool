/**
 * Isolated image-generation adapter for Agent image mode.
 * It patches DeepSeekClient without adding more weight to model/main.js.
 */
(function () {
    const DEFAULT_MODEL = 'gpt-image-2.6-sunburst';
    // 上游 quality 默认 auto 会自行降档；显式锁到最高档 max，保证质感与细节。
    const DEFAULT_QUALITY = 'max';
    const DEFAULT_TIMEOUT_MS = 600000;

    // 构图比例预设：上游支持任意 WIDTHxHEIGHT，这里统一按 16 的倍数取像素。
    // 使用官方文档给出的档位尺寸，避免长边偏小导致细节不足。
    const ASPECT_PRESETS = {
        '9:16': { ratio: '9:16', width: 2160, height: 3840, orientation: '竖版' },
        '3:4': { ratio: '3:4', width: 2480, height: 3312, orientation: '竖版' },
        '1:1': { ratio: '1:1', width: 2880, height: 2880, orientation: '方形' },
        '4:3': { ratio: '4:3', width: 3312, height: 2480, orientation: '横版' },
        '16:9': { ratio: '16:9', width: 3840, height: 2160, orientation: '横版' }
    };
    // 无明确比例、无参考图、无内容倾向时的默认推荐画幅：9:16 竖版。
    const DEFAULT_ASPECT_RATIO = '9:16';

    const EXPLICIT_PORTRAIT_PATTERN = /竖屏|竖版|竖构图|竖图|纵向构图|手机壁纸|手机海报|portrait/i;
    const EXPLICIT_LANDSCAPE_PATTERN = /横屏|横版|横构图|横图|横向构图|宽屏|宽幅|横幅|banner|宽银幕|桌面壁纸|landscape/i;
    const EXPLICIT_SQUARE_PATTERN = /正方形|方形|方图|square/i;

    const SQUARE_CONTENT_PATTERN = /头像|图标|icon|logo|标志|徽章|表情包|贴纸|二维码|产品主图|电商主图/i;
    const PORTRAIT_CONTENT_PATTERN = /人像|肖像|写真|模特|婚纱|半身|全身|立绘|封面|插画|漫画|绘本|角色设定|人物设定|人物|角色|海报|手机壁纸|抖音|快手|小红书|朋友圈|条漫|长图/;
    const LANDSCAPE_CONTENT_PATTERN = /风景|山水|山峦|大海|海洋|草原|森林|星空|宇宙|城市|天际线|街景|建筑群|全景|长卷|战场|史诗|电影感|电影画面|宽幅|横幅|banner|桌面壁纸|静物|美食|食物|菜品|室内|家具|房间|客厅|卧室|合影|合照|产品图|商品图/i;

    const PORTRAIT_SCREEN_PATTERN = /竖屏|竖版|竖构图|竖图|手机壁纸|手机海报|抖音|快手|小红书|朋友圈|条漫|长图|海报/;
    const LANDSCAPE_WIDE_PATTERN = /横屏|横版|横构图|横图|宽屏|宽幅|横幅|banner|宽银幕|桌面壁纸|全景|长卷|电影感|电影画面|风景|山水|城市|天际线|海洋|大海|草原|山脉|战场|宇宙|星空/i;

    function resolveApiBase() {
        try {
            const override = window.CIPHERTOOL_API_BASE || localStorage.getItem('CIPHERTOOL_API_BASE') || '';
            if (/^https?:\/\//i.test(override)) {
                return override.replace(/\/+$/, '');
            }
        } catch (error) {
            // Fall through to local backend.
        }
        return 'http://127.0.0.1:8080';
    }

    function resolveAuthHeaders() {
        try {
            return window.CipherAuth?.getAuthHeaders?.() || {};
        } catch (error) {
            return {};
        }
    }

    function resolveImageConfig(options = {}) {
        const imageConfig = window.IMAGE_GENERATION_CONFIG || {};
        const legacyConfig = window.DEEPSEEK_CONFIG || {};
        const readLocal = key => {
            try {
                return localStorage.getItem(key) || '';
            } catch (error) {
                return '';
            }
        };
        return {
            url: options.url || imageConfig.url || `${resolveApiBase()}/api/images/generations`,
            model: options.model || imageConfig.model || legacyConfig.imageModel || readLocal('CIPHERTOOL_IMAGE_MODEL') || DEFAULT_MODEL,
            // 留空表示按画面内容自适应；显式配置的 size 仍优先使用。
            size: String(options.size || imageConfig.size || legacyConfig.imageSize || readLocal('CIPHERTOOL_IMAGE_SIZE') || '').trim(),
            quality: String(options.quality || imageConfig.quality || legacyConfig.imageQuality || readLocal('CIPHERTOOL_IMAGE_QUALITY') || DEFAULT_QUALITY).trim().toLowerCase(),
            n: normalizeCount(options.n || imageConfig.imageCount || imageConfig.n || readLocal('CIPHERTOOL_IMAGE_COUNT') || 1),
            timeoutMs: normalizeTimeout(options.timeoutMs || imageConfig.timeoutMs || DEFAULT_TIMEOUT_MS)
        };
    }

    function normalizeCount(value) {
        const count = Number(value);
        if (!Number.isFinite(count)) return 1;
        return Math.max(1, Math.min(4, Math.round(count)));
    }

    function normalizeTimeout(value) {
        const timeout = Number(value);
        if (!Number.isFinite(timeout) || timeout < 10000) return DEFAULT_TIMEOUT_MS;
        return Math.min(600000, Math.round(timeout));
    }

    function getPreset(ratio) {
        const preset = ASPECT_PRESETS[ratio];
        if (!preset) return null;
        return { ...preset, size: `${preset.width}x${preset.height}` };
    }

    function normalizePromptText(value) {
        return String(value || '')
            .replace(/：/g, ':')
            .replace(/(\d)\s*比\s*(\d)/g, '$1:$2')
            .trim();
    }

    function detectExplicitAspect(text) {
        const normalized = normalizePromptText(text);
        const pattern = /(?:^|[^0-9])(1|3|4|9|16)\s*:\s*(1|3|4|9|16)(?![0-9])/g;
        let match;
        while ((match = pattern.exec(normalized)) !== null) {
            const ratio = `${match[1]}:${match[2]}`;
            if (ASPECT_PRESETS[ratio]) return ratio;
        }
        if (EXPLICIT_SQUARE_PATTERN.test(normalized)) return '1:1';
        // “横版海报”“竖版海报”这类文字比题材词更明确，先判断横竖版。
        if (EXPLICIT_LANDSCAPE_PATTERN.test(normalized)) return '16:9';
        if (EXPLICIT_PORTRAIT_PATTERN.test(normalized)) return '9:16';
        return '';
    }

    function detectContentAspect(text) {
        const normalized = normalizePromptText(text);
        const hasSquare = SQUARE_CONTENT_PATTERN.test(normalized);
        const hasPortrait = PORTRAIT_CONTENT_PATTERN.test(normalized);
        const hasLandscape = LANDSCAPE_CONTENT_PATTERN.test(normalized);
        if (hasSquare && !hasPortrait) return '1:1';
        if (hasPortrait && !hasLandscape) {
            return PORTRAIT_SCREEN_PATTERN.test(normalized) ? '9:16' : '3:4';
        }
        if (hasLandscape && !hasPortrait) {
            return LANDSCAPE_WIDE_PATTERN.test(normalized) ? '16:9' : '4:3';
        }
        return '';
    }

    function nearestAspectPreset(width, height) {
        const aspect = Number(width) / Number(height);
        if (!Number.isFinite(aspect) || aspect <= 0) return '';
        let bestRatio = '';
        let bestDistance = Infinity;
        Object.keys(ASPECT_PRESETS).forEach(ratio => {
            const preset = ASPECT_PRESETS[ratio];
            const distance = Math.abs(Math.log(aspect / (preset.width / preset.height)));
            if (distance < bestDistance) {
                bestDistance = distance;
                bestRatio = ratio;
            }
        });
        return bestRatio;
    }

    function readImageDimensions(url) {
        const source = String(url || '').trim();
        if (!source) return Promise.resolve(null);
        return new Promise(resolve => {
            let settled = false;
            const finish = value => {
                if (settled) return;
                settled = true;
                resolve(value);
            };
            try {
                const image = new Image();
                const timer = window.setTimeout(() => finish(null), 4000);
                image.onload = () => {
                    window.clearTimeout(timer);
                    const width = image.naturalWidth || image.width || 0;
                    const height = image.naturalHeight || image.height || 0;
                    finish(width > 0 && height > 0 ? { width, height } : null);
                };
                image.onerror = () => {
                    window.clearTimeout(timer);
                    finish(null);
                };
                image.src = source;
            } catch (error) {
                finish(null);
            }
        });
    }

    async function resolveAspectForPrompt(prompt, referenceImage) {
        const explicitRatio = detectExplicitAspect(prompt);
        if (explicitRatio) {
            return { ...getPreset(explicitRatio), source: 'prompt' };
        }
        if (referenceImage) {
            const dimensions = await readImageDimensions(referenceImage);
            if (dimensions) {
                const referenceRatio = nearestAspectPreset(dimensions.width, dimensions.height);
                if (referenceRatio) {
                    return { ...getPreset(referenceRatio), source: 'reference' };
                }
            }
        }
        const contentRatio = detectContentAspect(prompt);
        if (contentRatio) {
            return { ...getPreset(contentRatio), source: 'content' };
        }
        return { ...getPreset(DEFAULT_ASPECT_RATIO), source: 'default' };
    }

    function buildPromptWithAspect(prompt, aspect, hasReferenceImage) {
        if (!aspect) {
            return `${prompt}\n\n【画幅】请根据画面内容选择最合适的画幅比例，不要默认使用正方形；若内容没有明显的横竖倾向，使用 ${DEFAULT_ASPECT_RATIO} 竖版。`;
        }
        const directive = hasReferenceImage
            ? `【画幅】沿用参考图的 ${aspect.ratio} ${aspect.orientation} 画幅（${aspect.size}），不要改成其他比例。`
            : `【画幅】${aspect.ratio} ${aspect.orientation}（${aspect.size}），请按此比例构图，主体和文字完整落在画布内。`;
        return `${prompt}\n\n${directive}`;
    }

    async function prepareImageRequest(prompt, referenceImage) {
        const config = resolveImageConfig();
        if (config.size) {
            return { prompt, size: config.size, aspect: null, source: 'explicit' };
        }
        const aspect = await resolveAspectForPrompt(prompt, referenceImage);
        return {
            prompt: buildPromptWithAspect(prompt, aspect, Boolean(referenceImage)),
            size: aspect ? aspect.size : 'auto',
            aspect,
            source: aspect ? aspect.source : 'auto'
        };
    }

    function resolveMediaUrl(url) {
        const value = String(url || '');
        if (!value.startsWith('/api/images/generated/')) return value;
        const base = resolveApiBase();
        try {
            if (new URL(base).origin !== window.location.origin) return `${base}${value}`;
        } catch (error) {
            // 解析失败时保留相对 URL，同源部署仍可加载。
        }
        return value;
    }

    function normalizeImageItem(item) {
        if (!item || typeof item !== 'object') return null;
        const url = resolveMediaUrl(item.url || item.image_url || '');
        if (!url) return null;
        return {
            url,
            mimeType: item.mimeType || item.mime_type || 'image/png',
            revisedPrompt: item.revisedPrompt || item.revised_prompt || ''
        };
    }

    function normalizeBackendPayload(payload) {
        const data = payload && payload.success !== undefined ? payload.data : payload;
        const rawImages = Array.isArray(data?.images)
            ? data.images
            : Array.isArray(data?.data)
                ? data.data
                : [];
        const images = rawImages.map(normalizeImageItem).filter(Boolean);
        return {
            content: data?.content || (images.length ? '已生成图片。' : ''),
            images
        };
    }

    function emitProgress(options, phase) {
        try {
            options.onProgress?.({
                phase,
                elapsedMs: Math.max(0, Date.now() - (Number(options.startedAt) || Date.now()))
            });
        } catch (error) {
            console.warn('Image generation progress handler failed.', error);
        }
    }

    async function generateImageThroughBackend(options = {}) {
        const prompt = String(options.prompt || '').trim() || 'Create an image for this empty image-mode message.';
        if (!String(options.prompt || '').trim()) {
            throw new Error('图片生成提示不能为空');
        }

        const config = resolveImageConfig(options);
        const prepared = config.size
            ? { prompt, size: config.size }
            : await prepareImageRequest(prompt, options.referenceImage);
        const size = prepared.size;
        const finalPrompt = prepared.prompt;
        const externalSignal = options.signal || null;
        const controller = new AbortController();
        this.abortController = controller;
        let timedOut = false;
        const abortFromExternal = () => controller.abort();
        if (externalSignal) {
            if (externalSignal.aborted) controller.abort();
            else externalSignal.addEventListener('abort', abortFromExternal, { once: true });
        }
        const timeoutId = window.setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, config.timeoutMs);

        try {
            emitProgress(options, 'connecting');
            const body = {
                prompt: finalPrompt,
                model: config.model,
                size,
                quality: config.quality,
                n: config.n
            };
            if (options.referenceImage) {
                body.referenceImage = options.referenceImage;
            }
            const response = await fetch(config.url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...resolveAuthHeaders() },
                body: JSON.stringify(body),
                signal: controller.signal
            });

            emitProgress(options, 'receiving');
            const rawText = await response.text();
            let payload = null;
            try {
                payload = rawText ? JSON.parse(rawText) : null;
            } catch (error) {
                payload = null;
            }

            if (!response.ok || payload?.success === false) {
                const message = payload?.message || rawText || `${response.status} ${response.statusText}`;
                throw new Error(`图片生成失败: ${String(message).slice(0, 500)}`);
            }

            emitProgress(options, 'processing');
            const result = normalizeBackendPayload(payload);
            if (!result.images.length) {
                throw new Error('图片生成接口没有返回图片');
            }
            emitProgress(options, 'completed');
            return result;
        } catch (error) {
            if (timedOut) {
                throw new Error(`图片生成超时（${Math.round(config.timeoutMs / 1000)} 秒），请重试或简化画面描述。`);
            }
            if (error?.name === 'AbortError') {
                throw error;
            }
            console.warn('Image generation failed.', error);
            throw new Error(error?.message || '图片生成失败，请检查后端图片模型配置后重试');
        } finally {
            window.clearTimeout(timeoutId);
            if (externalSignal) externalSignal.removeEventListener('abort', abortFromExternal);
            if (this.abortController === controller) this.abortController = null;
        }
    }

    function installImageGenerationPatch() {
        if (!window.DeepSeekClient || window.DeepSeekClient.__imageGenerationPatched) return Boolean(window.DeepSeekClient);

        window.DeepSeekClient.prototype.resolveImagesUrl = function () {
            return resolveImageConfig().url;
        };
        window.DeepSeekClient.prototype.generateImage = generateImageThroughBackend;
        window.DeepSeekClient.__imageGenerationPatched = true;
        return true;
    }

    if (!installImageGenerationPatch()) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', installImageGenerationPatch, { once: true });
        } else {
            let attempts = 0;
            const retryId = window.setInterval(() => {
                attempts += 1;
                if (installImageGenerationPatch() || attempts >= 30) window.clearInterval(retryId);
            }, 100);
        }
    }

    window.ImageGenerationClient = {
        install: installImageGenerationPatch,
        resolveConfig: resolveImageConfig,
        resolveAspect: resolveAspectForPrompt,
        prepareRequest: prepareImageRequest,
        detectExplicitAspect,
        detectContentAspect,
        presets: ASPECT_PRESETS
    };
})();
