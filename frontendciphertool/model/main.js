/**
 * main.js - 大模型模块主入口
 * 整合所有模块，处理事件绑定和初始化
 */

(function () {
    let agentRuntime = null;
    // 用户在本轮历史同步开始后手动点开过会话：同步完成后不要再用 latest/newChat 覆盖他的选择。
    let lastUserChatSelectionAt = 0;

    const AGENT_VOICE_LONG_PRESS_MS = 550;
    const agentVoiceInput = {
        timer: null,
        maxTimer: null,
        client: null,
        active: false,
        starting: false,
        stopping: false,
        pointerId: null,
        holdStartX: 0,
        holdStartY: 0,
        releaseRequested: false,
        pendingAction: null,
        hud: null,
        initialText: '',
        placeholder: '请输入你的问题...长按输入框可以语音转文字'
    };

    // 默认客户端实例保留给兼容路径；每个并发运行会创建独立客户端。
    let client = null;

    // 状态
    let isToolEnabled = true;
    let isDeepThinkEnabled = true;
    let eventsInitialized = false;
    let durableRecoveryInitialized = false;
    let attachments = [];
    const selectedChatIds = new Set();
    const activeRunRegistry = new Map();
    const runningRunOrderByChat = new Map();
    const lastGeneratedImageByChat = new Map();
    let agentHistorySyncTimer = null;
    let agentHistorySyncPromise = null;
    const AGENT_TEMPLATE_FILES = [
        './model/agent/agent-template-nobel-chemistry.txt',
        './model/agent/agent-template-esports-hotel.txt',
        './model/agent/agent-template-stm32-shuttle.txt'
    ];
    const AGENT_TEMPLATE_ASSET_VERSION = '20261216-01';
    let guestTemplates = [];
    let guestTemplatesPromise = null;
    let guestTemplatesLoaded = false;
    let activeTemplateId = null;
    let guestTemplateQuery = '';

    const MAX_ATTACHMENTS = 80;
    // 本地 checkpoint 恢复提示语：所有写入/比较都必须走这个常量，避免再有第二份字面量口径不一致。
    const RECOVERY_PLACEHOLDER_TEXT = '运行已恢复到本地检查点。可以继续此任务，系统会带上上次的 AgentRun 状态。';
    const MAX_TEXT_BYTES_PER_FILE = 512 * 1024;
    const MAX_TEXT_CHARS_PER_FILE = 12000;
    const MAX_TOTAL_TEXT_CHARS = 60000;
    const MAX_IMAGE_ATTACHMENTS = 8;
    const MAX_INLINE_IMAGE_BYTES = 5 * 1024 * 1024;
    const MAX_IMAGE_BYTES = 64 * 1024 * 1024;
    // 作图模式参考图走本地压缩：上限低于后端 20MB data URL 限制，也避免大图走 Files API 慢上传。
    const IMAGE_REFERENCE_MAX_SIDE = 2048;
    const IMAGE_REFERENCE_MAX_CHARS = 4 * 1024 * 1024;
    // 消息气泡里的图片缩略预览只持久化轻量 JPEG data URL，点开后再加载原图。
    const IMAGE_PREVIEW_MAX_SIDE = 960;
    const IMAGE_PREVIEW_MAX_CHARS = 260 * 1024;
    const MAX_DOCUMENT_BYTES = 96 * 1024 * 1024;
    const IMAGE_UPLOAD_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
    const DOCUMENT_TEXT_RECOGNITION_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'bmp', 'tiff', 'tif']);
    const DOCUMENT_USER_DATA_EXTENSIONS = new Set(['xlsx', 'xls', 'epub', 'mobi']);
    const OCR_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif']);
    const OCR_REQUEST_RE = /(?:\bocr\b|识别.{0,8}(?:文字|文本|字)|提取.{0,8}(?:文字|文本|字)|文字识别|图.{0,4}(?:转|变).{0,4}文字)/i;
    const SKIPPED_ATTACHMENT_DIRS = new Set(['.git', 'node_modules', 'target', 'dist', 'build', '.idea', '.vscode', '__pycache__']);
    const SKIPPED_ATTACHMENT_FILES = new Set(['.env', '.env.local', '.env.production', 'agentmaster.local.js', 'llm.txt']);
    const SKIPPED_ATTACHMENT_EXTENSIONS = new Set(['pem', 'key', 'p12', 'pfx']);
    const TEXT_EXTENSIONS = new Set([
        'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'xml', 'html', 'htm', 'css', 'scss',
        'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'java', 'py', 'rb', 'go', 'rs', 'c', 'h', 'cpp',
        'hpp', 'cs', 'php', 'swift', 'kt', 'kts', 'sql', 'sh', 'bat', 'ps1', 'yml', 'yaml',
        'toml', 'ini', 'properties', 'env', 'log', 'svg'
    ]);

    function getAttachmentElements() {
        return {
            addBtn: document.getElementById('attachment-add-btn'),
            menu: document.getElementById('attachment-menu'),
            fileInput: document.getElementById('attachment-file-input'),
            folderInput: document.getElementById('attachment-folder-input'),
            chatImportInput: document.getElementById('import-chat-history-input'),
            list: document.getElementById('attachment-list'),
            status: document.getElementById('attachment-status')
        };
    }

    function formatBytes(bytes) {
        const value = Number(bytes) || 0;
        if (value < 1024) return `${value} B`;
        if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
        return `${(value / 1024 / 1024).toFixed(1)} MB`;
    }

    function getAttachmentPath(file) {
        return file.webkitRelativePath || file.name || 'unnamed';
    }

    function getFileExtension(file) {
        const name = (file.name || '').toLowerCase();
        const idx = name.lastIndexOf('.');
        return idx >= 0 ? name.slice(idx + 1) : '';
    }

    function isTextAttachment(file) {
        const mime = file.type || '';
        return mime.startsWith('text/') || TEXT_EXTENSIONS.has(getFileExtension(file));
    }

    function getAttachmentKind(file) {
        const ext = getFileExtension(file);
        if (IMAGE_UPLOAD_EXTENSIONS.has(ext)) return 'image';
        if (DOCUMENT_TEXT_RECOGNITION_EXTENSIONS.has(ext) || DOCUMENT_USER_DATA_EXTENSIONS.has(ext)) return 'document';
        if (isTextAttachment(file)) return 'text';
        return 'binary';
    }

    function resolveBackendBase() {
        try {
            const override = window.CIPHERTOOL_API_BASE || localStorage.getItem('CIPHERTOOL_API_BASE') || '';
            if (/^https?:\/\//i.test(override)) {
                return override.replace(/\/+$/, '');
            }
        } catch (error) {
            // Fall through to the local default.
        }
        return 'http://127.0.0.1:8080';
    }

    function buildBackendHeaders(extra = {}) {
        const headers = { Accept: 'application/json', ...extra };
        try {
            const auth = window.CipherAuth;
            if (auth && typeof auth.getAuthHeaders === 'function') {
                Object.assign(headers, auth.getAuthHeaders());
            }
        } catch (error) {
            // Ignore auth header failures and fall back to anonymous request.
        }
        return headers;
    }

    async function parseBackendPayload(response) {
        const raw = await response.text();
        let payload = null;
        try { payload = raw ? JSON.parse(raw) : null; } catch (error) { /* non-JSON */ }
        if (!response.ok) {
            throw new Error(payload?.message || payload?.error || raw || `HTTP ${response.status}`);
        }
        if (payload && payload.success === false) {
            throw new Error(payload.message || payload.error || '请求失败');
        }
        let data = payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
        if (typeof data === 'string') {
            try { data = JSON.parse(data); } catch (error) { /* keep string */ }
        }
        if (data && typeof data === 'object' && data.error) {
            throw new Error(String(data.error));
        }
        return data;
    }

    async function deepseekUploadAttachment(item, purpose, expiresSeconds = 3600) {
        const form = new FormData();
        form.append('purpose', purpose);
        form.append('expires_seconds', String(expiresSeconds));
        form.append('file', item.file, item.name || 'file');
        const response = await fetch(`${resolveBackendBase()}/api/crawler/deepseek/files`, {
            method: 'POST',
            headers: buildBackendHeaders(),
            body: form
        });
        return await parseBackendPayload(response);
    }

    async function deepseekOcrAttachment(item, purpose = 'text_recognition') {
        const form = new FormData();
        form.append('purpose', purpose);
        form.append('file', item.file, item.name || 'file');
        const response = await fetch(`${resolveBackendBase()}/api/crawler/deepseek/ocr`, {
            method: 'POST',
            headers: buildBackendHeaders(),
            body: form
        });
        return await parseBackendPayload(response);
    }

    let latestReminderCache = { text: '', at: 0 };

    function buildClientLatestReminder() {
        const now = new Date();
        const weekdayNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
        const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        return `${date},${weekdayNames[now.getDay()]},本地,Web,中文`;
    }

    async function getLatestReminder() {
        if (latestReminderCache.text && Date.now() - latestReminderCache.at < 60000) {
            return latestReminderCache.text;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        try {
            const response = await fetch(`${resolveBackendBase()}/api/chat/reminder`, {
                headers: buildBackendHeaders(),
                signal: controller.signal
            });
            const payload = await response.json();
            const text = payload?.data?.reminder;
            if (response.ok && text) {
                latestReminderCache = { text, at: Date.now() };
                return text;
            }
        } catch (error) {
            // Fall back to client metadata below.
        } finally {
            clearTimeout(timer);
        }
        return buildClientLatestReminder();
    }

    function shouldSkipAttachment(path) {
        const parts = String(path || '').split(/[\\/]/);
        if (parts.some(part => SKIPPED_ATTACHMENT_DIRS.has(part))) return true;
        const fileName = (parts[parts.length - 1] || '').toLowerCase();
        if (SKIPPED_ATTACHMENT_FILES.has(fileName)) return true;
        const ext = fileName.includes('.') ? fileName.slice(fileName.lastIndexOf('.') + 1) : '';
        return SKIPPED_ATTACHMENT_EXTENSIONS.has(ext);
    }

    function setAttachmentStatus(message) {
        const { status } = getAttachmentElements();
        if (status) status.textContent = message || '';
    }

    function toggleAttachmentMenu(force) {
        const { addBtn, menu } = getAttachmentElements();
        if (!menu || !addBtn) return;
        const shouldOpen = typeof force === 'boolean' ? force : !menu.classList.contains('active');
        menu.classList.toggle('active', shouldOpen);
        addBtn.classList.toggle('active', shouldOpen);
        menu.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
    }

    function addAttachments(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;

        let added = 0;
        let skipped = 0;
        for (const file of files) {
            const path = getAttachmentPath(file);
            if (shouldSkipAttachment(path)) {
                skipped++;
                continue;
            }
            if (attachments.length >= MAX_ATTACHMENTS) {
                skipped++;
                continue;
            }
            const fingerprint = `${path}:${file.size}:${file.lastModified}`;
            const duplicated = attachments.some(item => item.fingerprint === fingerprint);
            if (duplicated) {
                skipped++;
                continue;
            }
            attachments.push({
                id: `att-${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`,
                fingerprint,
                file,
                name: file.name || path,
                path,
                size: file.size || 0,
                type: file.type || '',
                kind: getAttachmentKind(file)
            });
            added++;
        }

        renderAttachments();
        const parts = [];
        if (added) parts.push(`已导入 ${added} 个附件`);
        if (skipped) parts.push(`跳过 ${skipped} 个`);
        setAttachmentStatus(parts.join('，'));
    }

    function removeAttachment(id) {
        attachments = attachments.filter(item => item.id !== id);
        renderAttachments();
        if (!attachments.length) setAttachmentStatus('');
    }

    function clearAttachments() {
        attachments = [];
        renderAttachments();
        setAttachmentStatus('');
    }

    function renderAttachments() {
        const { list } = getAttachmentElements();
        if (!list) return;
        list.innerHTML = '';
        list.classList.toggle('has-items', attachments.length > 0);

        attachments.forEach(item => {
            const chip = document.createElement('span');
            chip.className = 'attachment-chip';
            chip.title = item.path;

            const kind = document.createElement('span');
            kind.className = 'attachment-chip-kind';
            kind.textContent = item.kind;

            const name = document.createElement('span');
            name.className = 'attachment-chip-name';
            name.textContent = item.path;

            const size = document.createElement('span');
            size.className = 'attachment-chip-size';
            size.textContent = formatBytes(item.size);

            const remove = document.createElement('button');
            remove.className = 'attachment-remove-btn';
            remove.type = 'button';
            remove.setAttribute('aria-label', `移除 ${item.path}`);
            remove.textContent = '×';
            remove.addEventListener('click', () => removeAttachment(item.id));

            chip.append(kind, name, size, remove);
            list.appendChild(chip);
        });

        if (attachments.length > 1) {
            const clear = document.createElement('button');
            clear.className = 'attachment-clear-btn';
            clear.type = 'button';
            clear.textContent = '清空';
            clear.addEventListener('click', clearAttachments);
            list.appendChild(clear);
        }
    }

    function bindAttachmentEvents() {
        const { addBtn, menu, fileInput, folderInput, chatImportInput } = getAttachmentElements();
        if (!addBtn || !menu || !fileInput || !folderInput) return;

        addBtn.addEventListener('click', event => {
            event.stopPropagation();
            toggleAttachmentMenu();
        });

        document.getElementById('attachment-file-btn')?.addEventListener('click', event => {
            event.stopPropagation();
            toggleAttachmentMenu(false);
            fileInput.click();
        });

        document.getElementById('attachment-folder-btn')?.addEventListener('click', event => {
            event.stopPropagation();
            toggleAttachmentMenu(false);
            folderInput.click();
        });

        document.getElementById('import-chat-history-btn')?.addEventListener('click', event => {
            event.stopPropagation();
            toggleAttachmentMenu(false);
            chatImportInput?.click();
        });

        fileInput.addEventListener('change', event => {
            addAttachments(event.target.files);
            fileInput.value = '';
        });

        folderInput.addEventListener('change', event => {
            addAttachments(event.target.files);
            folderInput.value = '';
        });

        chatImportInput?.addEventListener('change', event => {
            importChatHistoryFiles(event.target.files);
            chatImportInput.value = '';
        });

        document.addEventListener('click', event => {
            if (!menu.contains(event.target) && event.target !== addBtn) {
                toggleAttachmentMenu(false);
            }
        });
    }

    async function readAttachmentText(item) {
        const blob = item.file.slice(0, MAX_TEXT_BYTES_PER_FILE);
        const text = await blob.text();
        const truncatedByBytes = item.file.size > MAX_TEXT_BYTES_PER_FILE;
        const truncatedByChars = text.length > MAX_TEXT_CHARS_PER_FILE;
        return {
            text: text.slice(0, MAX_TEXT_CHARS_PER_FILE),
            truncated: truncatedByBytes || truncatedByChars
        };
    }

    async function readAttachmentImage(item) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error || new Error('Image read failed'));
            reader.readAsDataURL(item.file);
        });
    }

    function renderImageToJpegDataUrl(image, maxSide, quality) {
        const sourceWidth = image?.naturalWidth || image?.width || 0;
        const sourceHeight = image?.naturalHeight || image?.height || 0;
        if (!sourceWidth || !sourceHeight) return '';
        const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
        const width = Math.max(1, Math.round(sourceWidth * scale));
        const height = Math.max(1, Math.round(sourceHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) return '';
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);
        return canvas.toDataURL('image/jpeg', quality);
    }

    /**
     * 在浏览器内把图片压缩到指定体积预算以内。大图参考图和消息气泡缩略图都走这里，
     * 不依赖外网，避免 8MB 级 JPG 先上传 DeepSeek Files API 才继续发消息。
     */
    function encodeBoundedImageDataUrl(image, options = {}) {
        const maxSide = Math.max(320, Number(options.maxSide) || IMAGE_PREVIEW_MAX_SIDE);
        const minSide = Math.max(240, Number(options.minSide) || 480);
        const maxChars = Math.max(10000, Number(options.maxChars) || IMAGE_PREVIEW_MAX_CHARS);
        let quality = Math.max(0.3, Math.min(0.95, Number(options.quality) || 0.82));
        const minQuality = Math.max(0.3, Math.min(quality, Number(options.minQuality) || 0.56));
        let side = maxSide;
        let dataUrl = '';
        for (let attempt = 0; attempt < 8; attempt += 1) {
            dataUrl = renderImageToJpegDataUrl(image, side, quality);
            if (dataUrl && dataUrl.length <= maxChars) return dataUrl;
            if (quality > minQuality + 0.01) {
                quality = Math.max(minQuality, quality - 0.1);
            } else if (side > minSide) {
                side = Math.max(minSide, Math.round(side * 0.8));
            } else {
                break;
            }
        }
        return dataUrl && dataUrl.length <= maxChars * 1.35 ? dataUrl : '';
    }

    async function createBoundedImageDataUrl(file, options = {}) {
        const objectUrl = URL.createObjectURL(file);
        try {
            const image = await loadImageForStorage(objectUrl);
            return encodeBoundedImageDataUrl(image, options);
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    }

    async function createBoundedImageDataUrlFromUrl(url, options = {}) {
        const image = await loadImageForStorage(url);
        return encodeBoundedImageDataUrl(image, options);
    }

    function getGeneratedImagePreviewUrl(url) {
        const value = String(url || '');
        if (!/\/api\/images\/generated\/[^/?#]+\.(?:png|jpe?g|webp|gif)(?:[?#]|$)/i.test(value)) {
            return value;
        }
        try {
            const parsed = new URL(value, window.location.href);
            if (parsed.searchParams.get('preview') === '1') return parsed.href;
            parsed.searchParams.set('preview', '1');
            return parsed.href;
        } catch (error) {
            return value + (value.includes('?') ? '&' : '?') + 'preview=1';
        }
    }

    /**
     * 续图时上一张生成图在历史里是 9MB 级 PNG 相对 URL。直接把它整张转 data URL
     * 发给上游会超出上游可接受体积并导致编辑接口返回空；这里统一在浏览器里压成
     * 有界 JPEG data URL（生成图优先走服务端 1600px JPEG 预览）再作为参考图发送。
     */
    async function prepareGenerationReferenceImage(referenceImage) {
        const value = String(referenceImage || '').trim();
        if (!value) return '';
        if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(value) && value.length <= IMAGE_REFERENCE_MAX_CHARS) {
            return value;
        }
        const isGenerated = /\/api\/images\/generated\/[^/?#]+\.(?:png|jpe?g|webp|gif)(?:[?#]|$)/i.test(value);
        const isBlob = /^blob:/i.test(value);
        const isData = /^data:image\//i.test(value);
        const isHttp = /^https?:\/\//i.test(value);
        if (!isGenerated && !isBlob && !isData && !isHttp) return value;
        const candidates = [];
        if (isGenerated) candidates.push(getGeneratedImagePreviewUrl(value), value);
        else candidates.push(value);
        for (const candidate of candidates) {
            if (!candidate) continue;
            try {
                const compressed = await createBoundedImageDataUrlFromUrl(candidate, {
                    maxSide: IMAGE_REFERENCE_MAX_SIDE,
                    minSide: 1024,
                    quality: 0.9,
                    minQuality: 0.72,
                    maxChars: IMAGE_REFERENCE_MAX_CHARS
                });
                if (compressed) return compressed;
            } catch (error) {
                console.warn('Reference image compression failed.', error);
            }
        }
        if (isData && value.length <= 20 * 1024 * 1024) return value;
        return value;
    }

    async function createImageReferenceDataUrl(item) {
        if (item.size <= MAX_INLINE_IMAGE_BYTES) {
            return await readAttachmentImage(item);
        }
        const compressed = await createBoundedImageDataUrl(item.file, {
            maxSide: IMAGE_REFERENCE_MAX_SIDE,
            minSide: 1024,
            quality: 0.9,
            minQuality: 0.72,
            maxChars: IMAGE_REFERENCE_MAX_CHARS
        });
        if (compressed) return compressed;
        const original = await readAttachmentImage(item);
        if (original.length <= 20 * 1024 * 1024) return original;
        throw new Error('图片过大，无法压缩为作图参考图，请缩小图片后重试');
    }

    async function createImagePreviewDataUrl(item) {
        if (item.size <= 200 * 1024) {
            try {
                const original = await readAttachmentImage(item);
                if (original && original.length <= IMAGE_PREVIEW_MAX_CHARS) return original;
            } catch (error) {
                // Fall through to canvas compression.
            }
        }
        return await createBoundedImageDataUrl(item.file, {
            maxSide: IMAGE_PREVIEW_MAX_SIDE,
            minSide: 480,
            quality: 0.8,
            minQuality: 0.56,
            maxChars: IMAGE_PREVIEW_MAX_CHARS
        });
    }

    function createAttachmentViewUrl(item) {
        try {
            return URL.createObjectURL(item.file);
        } catch (error) {
            return '';
        }
    }

    function escapeAttachmentAttr(value) {
        return String(value || '').replace(/"/g, '&quot;');
    }

    async function prepareAttachmentsForModel(userMessage = '', options = {}) {
        const historyAttachments = attachments.map(item => ({
            name: item.name,
            path: item.path,
            size: item.size,
            type: item.type,
            kind: item.kind
        }));

        if (!attachments.length) {
            return { contextText: '', imageParts: [], fileParts: [], historyAttachments, routingText: '', uploadedFileIds: [] };
        }

        const isImageMode = Boolean(options.imageMode);
        const manifest = [];
        const textSections = [];
        const ocrSections = [];
        const notes = [];
        const imageParts = [];
        const fileParts = [];
        const uploadedFileIds = [];
        const promptText = String(userMessage || '');
        const wantsOcr = !isImageMode && OCR_REQUEST_RE.test(promptText);
        const wantsRichLayout = /图片|图表|表格|示意图|幻灯片|版式|插图|图里|图中/i.test(promptText);
        let totalTextChars = 0;
        let imageCount = 0;

        for (let attachmentIndex = 0; attachmentIndex < attachments.length; attachmentIndex += 1) {
            const item = attachments[attachmentIndex];
            const historyAttachment = historyAttachments[attachmentIndex];
            manifest.push(`- ${item.path} | ${item.kind} | ${formatBytes(item.size)} | ${item.type || 'unknown'}`);
            const ext = getFileExtension(item);

            if (item.kind === 'text') {
                if (totalTextChars >= MAX_TOTAL_TEXT_CHARS) {
                    notes.push(`${item.path}: 文本上下文总量已达上限，仅保留文件清单。`);
                    continue;
                }
                try {
                    const result = await readAttachmentText(item);
                    let text = result.text;
                    const remaining = MAX_TOTAL_TEXT_CHARS - totalTextChars;
                    if (text.length > remaining) {
                        text = text.slice(0, remaining);
                    }
                    totalTextChars += text.length;
                    const truncated = result.truncated || text.length < result.text.length;
                    textSections.push(
                        `<attached_file path="${escapeAttachmentAttr(item.path)}" type="${escapeAttachmentAttr(item.type || 'text')}" truncated="${truncated}">\n${text}\n</attached_file>`
                    );
                } catch (error) {
                    notes.push(`${item.path}: 文本读取失败：${error.message}`);
                }
                continue;
            }

            if (item.kind === 'image') {
                if (item.size > MAX_IMAGE_BYTES) {
                    notes.push(`${item.path}: 图片超过 ${formatBytes(MAX_IMAGE_BYTES)}，未作为视觉附件发送。`);
                    continue;
                }
                if (imageCount >= MAX_IMAGE_ATTACHMENTS) {
                    notes.push(`${item.path}: 图片数量超过 ${MAX_IMAGE_ATTACHMENTS} 张，仅保留文件清单。`);
                    continue;
                }
                try {
                    // 气泡预览只做本地缩略图，当前会话额外保留原图 blob URL；展示不阻塞后面的模型调用。
                    const previewTask = createImagePreviewDataUrl(item)
                        .then(previewUrl => {
                            if (previewUrl) historyAttachment.previewUrl = previewUrl;
                        })
                        .catch(error => {
                            console.warn('Attachment preview failed.', error);
                        });
                    const viewUrl = createAttachmentViewUrl(item);
                    if (viewUrl) historyAttachment.viewUrl = viewUrl;

                    if (wantsOcr && OCR_EXTENSIONS.has(ext)) {
                        try {
                            const ocr = await deepseekOcrAttachment(item, 'text_recognition');
                            const ocrText = String(ocr?.text || '').trim();
                            if (ocrText) {
                                ocrSections.push(
                                    `<attachment_ocr path="${escapeAttachmentAttr(item.path)}">\n${ocrText.slice(0, 8000)}\n</attachment_ocr>`
                                );
                            }
                        } catch (error) {
                            notes.push(`${item.path}: DeepSeek OCR 失败：${error.message}`);
                        }
                    }
                    if (isImageMode) {
                        // 作图模式只要参考图本身：在浏览器本地读取/压缩后直接随生图请求发送，
                        // 不上传 DeepSeek Files API（那条路径慢且文件 file_id 无法作为生图参考图）。
                        const dataUrl = await createImageReferenceDataUrl(item);
                        imageParts.push({
                            type: 'image_url',
                            image_url: { url: dataUrl, detail: 'auto' }
                        });
                    } else if (item.size > MAX_INLINE_IMAGE_BYTES) {
                        const uploaded = await deepseekUploadAttachment(item, 'user_data', 3600);
                        if (!uploaded?.id) throw new Error('DeepSeek Files API 未返回 file_id');
                        fileParts.push({ type: 'file', file_id: uploaded.id });
                        uploadedFileIds.push(uploaded.id);
                    } else {
                        const dataUrl = await readAttachmentImage(item);
                        imageParts.push({
                            type: 'image_url',
                            image_url: { url: dataUrl, detail: 'auto' }
                        });
                    }
                    await previewTask;
                    imageCount++;
                } catch (error) {
                    notes.push(`${item.path}: 图片读取失败：${error.message}`);
                }
                continue;
            }

            if (item.kind === 'document') {
                if (item.size > MAX_DOCUMENT_BYTES) {
                    notes.push(`${item.path}: 文档超过 ${formatBytes(MAX_DOCUMENT_BYTES)}，未上传解析。`);
                    continue;
                }
                try {
                    let purpose = 'user_data';
                    if (DOCUMENT_TEXT_RECOGNITION_EXTENSIONS.has(ext)) {
                        const rich = ext === 'ppt' || ext === 'pptx' || wantsRichLayout;
                        purpose = rich ? 'rich_layout_recognition' : 'text_recognition';
                    }
                    const uploaded = await deepseekUploadAttachment(item, purpose, 3600);
                    if (!uploaded?.id) throw new Error('DeepSeek Files API 未返回 file_id');
                    fileParts.push({ type: 'file', file_id: uploaded.id });
                    uploadedFileIds.push(uploaded.id);
                    if (wantsOcr && OCR_EXTENSIONS.has(ext)) {
                        try {
                            const ocr = await deepseekOcrAttachment(item, 'text_recognition');
                            const ocrText = String(ocr?.text || '').trim();
                            if (ocrText) {
                                ocrSections.push(
                                    `<attachment_ocr path="${escapeAttachmentAttr(item.path)}">\n${ocrText.slice(0, 12000)}\n</attachment_ocr>`
                                );
                            }
                        } catch (error) {
                            notes.push(`${item.path}: DeepSeek OCR 失败：${error.message}`);
                        }
                    }
                } catch (error) {
                    notes.push(`${item.path}: DeepSeek Files API 上传/解析失败：${error.message}`);
                }
                continue;
            }

            notes.push(`${item.path}: 暂不支持的文件类型，仅提供文件名、类型与大小。`);
        }

        const contextParts = [
            '以下是用户导入给你阅读的附件。请优先基于附件内容回答；如果内容被截断或只有元数据，请明确说明限制。',
            '<attachment_manifest>',
            manifest.join('\n'),
            '</attachment_manifest>'
        ];
        if (fileParts.length) {
            contextParts.push(
                `<attachment_files>${fileParts.length} 个文档/大图已通过 DeepSeek Files API 上传并解析（file_id 以 file 内容块随本条消息附带）。</attachment_files>`
            );
        }
        if (textSections.length) {
            contextParts.push('<attachment_texts>', textSections.join('\n\n'), '</attachment_texts>');
        }
        if (ocrSections.length) {
            contextParts.push('<attachment_ocr_texts>', ocrSections.join('\n\n'), '</attachment_ocr_texts>');
        }
        if (notes.length) {
            contextParts.push('<attachment_notes>', notes.join('\n'), '</attachment_notes>');
        }
        if (imageParts.length) {
            contextParts.push(`<attachment_images>${imageParts.length} image_url attachment(s) included. 只有支持视觉输入的模型才能直接读取图片内容。</attachment_images>`);
        }

        return {
            contextText: contextParts.join('\n'),
            imageParts,
            fileParts,
            historyAttachments,
            routingText: manifest.join('\n'),
            uploadedFileIds
        };
    }

    function buildUserApiContent(userText, preparedAttachments) {
        const text = [userText, preparedAttachments.contextText].filter(Boolean).join('\n\n');
        const fileParts = Array.isArray(preparedAttachments?.fileParts) ? preparedAttachments.fileParts : [];
        const imageParts = Array.isArray(preparedAttachments?.imageParts) ? preparedAttachments.imageParts : [];
        if (fileParts.length > 0 || imageParts.length > 0) {
            return [
                { type: 'text', text },
                ...fileParts,
                ...imageParts
            ];
        }
        return text;
    }

    function buildContextPack({ chatId, userMessage, routingMessage, priorMessages, priorAgentRuns = [], preparedAttachments, isImageModeEnabled, isModelingModeEnabled }) {
        if (window.AgentContract?.createContextPack) {
            return window.AgentContract.createContextPack({
                chatId,
                userMessage,
                routingMessage,
                priorMessages,
                priorAgentRuns,
                preparedAttachments,
                isImageModeEnabled,
                isModelingModeEnabled,
                isToolEnabled,
                isDeepThinkEnabled,
                maxAttachments: MAX_ATTACHMENTS,
                maxTotalTextChars: MAX_TOTAL_TEXT_CHARS,
                maxImageAttachments: MAX_IMAGE_ATTACHMENTS
            });
        }

        const historyAttachments = preparedAttachments.historyAttachments || [];
        const textAttachmentCount = historyAttachments.filter(item => item.kind === 'text').length;
        const imageAttachmentCount = historyAttachments.filter(item => item.kind === 'image').length;
        const documentAttachmentCount = historyAttachments.filter(item => item.kind === 'document').length;
        return {
            id: `ctx-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`,
            contract_version: 'agent-contract-v1',
            task: {
                text: userMessage,
                routingText: routingMessage,
                imageMode: Boolean(isImageModeEnabled),
                modelingMode: Boolean(isModelingModeEnabled),
                toolEnabled: Boolean(isToolEnabled),
                deepThinkEnabled: Boolean(isDeepThinkEnabled)
            },
            recentMessages: (priorMessages || []).slice(-12).map(msg => ({
                role: msg.role,
                contentPreview: String(msg.content || '').slice(0, 600)
            })),
            attachmentsManifest: historyAttachments.map(item => ({
                name: item.name,
                path: item.path,
                size: item.size,
                type: item.type,
                kind: item.kind
            })),
            attachmentChunks: historyAttachments.filter(item => item.kind === 'text').map(item => ({
                path: item.path,
                kind: 'text',
                includedInPrompt: true
            })),
            imageInputs: historyAttachments.filter(item => item.kind === 'image').map(item => ({
                path: item.path,
                kind: 'image',
                includedInPrompt: true
            })),
            fileInputs: historyAttachments.filter(item => item.kind === 'document').map(item => ({
                path: item.path,
                kind: 'document',
                includedInPrompt: true
            })),
            projectSnippets: [],
            toolResultSummaries: [],
            agentRunSummaries: priorAgentRuns,
            toolResultSummaries: priorAgentRuns.flatMap(run => run.toolResultSummaries || []).slice(-12),
            evidenceLedger: priorAgentRuns.flatMap(run => run.evidence || []).slice(-24),
            outputPolicy: {
                citeSourcesWhenEvidenceExists: true,
                preserveUserLanguage: true
            },
            limits: {
                maxAttachments: MAX_ATTACHMENTS,
                maxTotalTextChars: MAX_TOTAL_TEXT_CHARS,
                maxImageAttachments: MAX_IMAGE_ATTACHMENTS
            },
            summary: {
                chatId,
                priorMessageCount: (priorMessages || []).length,
                attachmentCount: historyAttachments.length,
                textAttachmentCount,
                imageAttachmentCount,
                documentAttachmentCount,
                hasAttachmentContext: Boolean(preparedAttachments.contextText),
                priorAgentRunCount: priorAgentRuns.length,
                priorEvidenceCount: priorAgentRuns.reduce((sum, run) => sum + (Array.isArray(run.evidence) ? run.evidence.length : 0), 0)
            }
        };
    }

    function buildPriorAgentRunSummaries(messages = []) {
        return (Array.isArray(messages) ? messages : [])
            .filter(message => message?.role === 'assistant' && resolveAgentRunForMessage(message))
            .slice(-4)
            .map(message => summarizeAgentRunForContext(resolveAgentRunForMessage(message), message.content || ''))
            .filter(Boolean);
    }

    function resolveAgentRunForMessage(message) {
        if (!message || typeof message !== 'object') return null;
        return message.agent_run || null;
    }

    function summarizeAgentRunForContext(run, assistantContent) {
        if (!run || typeof run !== 'object') return null;
        const evidence = selectAgentRunEvidence(run.evidence_ledger || []);
        const metrics = run.metrics || {};
        return {
            runId: run.runId || '',
            mode: run.mode || '',
            researchProfile: run.researchProfile || '',
            selectedTools: Array.isArray(run.selectedTools) ? run.selectedTools.slice(0, 12) : [],
            finalAnswerPreview: truncateContextText(assistantContent, 700),
            metrics: {
                tool_calls: metrics.tool_calls || 0,
                evidence_items: metrics.evidence_items || 0,
                citation_markers: metrics.citation_markers || 0,
                matched_citation_markers: metrics.matched_citation_markers || 0,
                unmatched_citation_markers: metrics.unmatched_citation_markers || 0,
                weak_citation_markers: metrics.weak_citation_markers || 0
            },
            warnings: Array.isArray(run.warnings) ? run.warnings.slice(0, 5).map(warning => truncateContextText(warning, 240)) : [],
            citationVerification: summarizeCitationVerification(run.citation_verification),
            evidence,
            toolResultSummaries: summarizeToolResultsForContext(run.tool_results || [])
        };
    }

    function selectAgentRunEvidence(evidenceLedger = []) {
        const trustRank = { primary: 5, high: 4, medium: 3, low: 2, unknown: 1 };
        return (Array.isArray(evidenceLedger) ? evidenceLedger : [])
            .filter(item => item && (item.url || item.title || item.source_id))
            .slice()
            .sort((a, b) => {
                const usedDelta = Number(Boolean(b.usedInFinalAnswer)) - Number(Boolean(a.usedInFinalAnswer));
                if (usedDelta) return usedDelta;
                return (trustRank[b.trustLevel] || 0) - (trustRank[a.trustLevel] || 0);
            })
            .slice(0, 8)
            .map(item => ({
                id: item.id || '',
                source_id: item.source_id ?? item.sourceId ?? '',
                kind: item.kind || '',
                title: truncateContextText(item.title || '', 180),
                url: truncateContextText(item.url || '', 320),
                trustLevel: item.trustLevel || 'unknown',
                usedInFinalAnswer: Boolean(item.usedInFinalAnswer),
                claimIds: Array.isArray(item.claimIds) ? item.claimIds.slice(0, 6) : []
            }));
    }

    function summarizeCitationVerification(verification) {
        if (!verification || typeof verification !== 'object') return null;
        return {
            matched: Array.isArray(verification.matched) ? verification.matched.slice(0, 8).map(item => ({
                marker: item.marker,
                evidence_ids: Array.isArray(item.evidence_ids) ? item.evidence_ids.slice(0, 6) : [],
                strongestTrustLevel: item.strongestTrustLevel || ''
            })) : [],
            unmatched: Array.isArray(verification.unmatched) ? verification.unmatched.slice(0, 8).map(item => ({
                marker: item.marker,
                source_line: truncateContextText(item.source_line || '', 240)
            })) : [],
            weak: Array.isArray(verification.weak) ? verification.weak.slice(0, 8).map(item => ({
                marker: item.marker,
                reason: truncateContextText(item.reason || '', 180)
            })) : []
        };
    }

    function summarizeToolResultsForContext(toolResults = []) {
        return (Array.isArray(toolResults) ? toolResults : [])
            .slice(-8)
            .map(result => ({
                name: result.name || '',
                status: result.status || '',
                risk: result.risk || '',
                approval_required: Boolean(result.approval_required),
                result_preview: truncateContextText(result.result_preview || '', 260)
            }));
    }

    function truncateContextText(value, max) {
        const text = String(value ?? '').replace(/\s+/g, ' ').trim();
        return text.length <= max ? text : `${text.slice(0, max)}...`;
    }

    function buildImageBrief(userText, preparedAttachments) {
        return [
            String(userText || '').trim(),
            preparedAttachments?.contextText
                ? `参考用户导入的附件内容生成图片。附件上下文如下：\n${preparedAttachments.contextText}`
                : ''
        ].filter(Boolean).join('\n\n');
    }

    function buildVideoBrief(userText, preparedAttachments) {
        const brief = String(userText || '').trim();
        const contextText = truncateContextText(preparedAttachments?.contextText || '', 4000);
        return [
            brief,
            contextText ? `创作参考素材：\n${contextText}` : ''
        ].filter(Boolean).join('\n\n');
    }

    function getUserMessageText(message) {
        const content = message?.content;
        if (Array.isArray(content)) {
            return content
                .filter(part => part?.type === 'text')
                .map(part => String(part.text || ''))
                .join('\n')
                .trim();
        }
        return String(content || '').trim();
    }

    function isUsableReferenceImageUrl(value) {
        const url = String(value || '').trim();
        if (!url) return false;
        if (/^\[(data|base64) image omitted,/i.test(url)) return false;
        // 生图改用服务端文件后，历史里存的是 /api/images/generated/<name> 相对 URL。
        if (/^\/api\/images\/generated\/[A-Za-z0-9_-]+\.(png|jpe?g|webp|gif)$/i.test(url)) return true;
        return /^data:image\/[a-z0-9.+-]+;base64,/i.test(url) || /^https?:\/\//i.test(url);
    }

    function collectPriorImageTurns(messages = []) {
        const list = Array.isArray(messages) ? messages : [];
        const turns = [];
        list.forEach((message, index) => {
            if (message?.role !== 'assistant' || !Array.isArray(message.images) || !message.images.length) return;
            let userIndex = index - 1;
            while (userIndex >= 0 && list[userIndex]?.role !== 'user') userIndex -= 1;
            const userText = userIndex >= 0 ? getUserMessageText(list[userIndex]) : '';
            const image = message.images.find(item => isUsableReferenceImageUrl(item?.url));
            const revisedPrompt = message.images
                .map(item => String(item?.revisedPrompt || '').trim())
                .find(Boolean) || '';
            turns.push({
                userText: truncateContextText(userText, 600),
                imagePrompt: truncateContextText(message.image_prompt || '', 900),
                revisedPrompt: truncateContextText(revisedPrompt, 500),
                imageUrl: image?.url || '',
                mimeType: image?.mimeType || 'image/png'
            });
        });
        return turns.slice(-3);
    }

    function findReferenceImage(turns = []) {
        for (let index = turns.length - 1; index >= 0; index -= 1) {
            const url = turns[index]?.imageUrl;
            if (isUsableReferenceImageUrl(url)) return url;
        }
        return '';
    }

    function findLastRenderedImageUrl() {
        if (typeof document === 'undefined') return '';
        const images = document.querySelectorAll('#chat-messages .generated-image-frame img');
        for (let index = images.length - 1; index >= 0; index -= 1) {
            const url = images[index].currentSrc || images[index].src;
            if (isUsableReferenceImageUrl(url)) return url;
        }
        return '';
    }

    function findAttachmentReferenceImage(preparedAttachments) {
        const parts = Array.isArray(preparedAttachments?.imageParts) ? preparedAttachments.imageParts : [];
        for (const part of parts) {
            const url = part?.image_url?.url || part?.url || '';
            if (isUsableReferenceImageUrl(url)) return url;
        }
        return '';
    }

    function isImageResetRequest(text) {
        const value = String(text || '');
        return /(?:不要|别)(?:参考|基于|沿用)|换(?:个|一个)?(?:主题|主体|内容)|从头(?:画|来|生成)|完全重新|另起一张|另一张完全不同/i.test(value);
    }

    function buildImageGenerationPrompt(userText, preparedAttachments, options = {}) {
        const brief = options.brief || buildImageBrief(userText, preparedAttachments);
        const priorTurns = Array.isArray(options.priorImageTurns)
            ? options.priorImageTurns.filter(Boolean).slice(-3)
            : [];

        // 有参考图时只把用户原始要求交给模型，不再拼接参考图规则模板；
        // 画幅仍由下方 size 参数按参考图比例控制。
        if (options.hasReferenceImage) return brief;

        if (!priorTurns.length) return brief;

        const lines = [
            '这是同一会话中的连续图片精调，不是重新创作。',
            '【前序图片记录】'
        ];
        priorTurns.forEach((turn, index) => {
            const label = `第${index + 1}轮`;
            const pieces = [];
            if (turn.userText) pieces.push(`${label}用户要求：${turn.userText}`);
            if (turn.imagePrompt && turn.imagePrompt !== turn.userText) {
                pieces.push(`${label}实际图片提示词：${turn.imagePrompt}`);
            }
            if (turn.revisedPrompt && turn.revisedPrompt !== turn.imagePrompt && turn.revisedPrompt !== turn.userText) {
                pieces.push(`${label}图片服务修订提示：${turn.revisedPrompt}`);
            }
            if (!pieces.length) pieces.push(`${label}：已生成一张图片。`);
            lines.push(...pieces);
        });
        lines.push('', '【本轮精调要求】', brief, '', '【连续性规则】');
        lines.push('以上一轮的提示词、修订提示和已确认细节为基准。只修改本轮明确点名的对象或区域；未提到的构图、视角、背景、光线、风格、配色和其他细节保持不变，不要重新设计成无关的新图。');
        return lines.join('\n');
    }

    function loadImageForStorage(src) {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('image decode failed'));
            image.src = src;
        });
    }

    async function compressImageForStorage(image) {
        const url = String(image?.url || '');
        if (!url.startsWith('data:image/') || url.length < 350000) return image;
        try {
            const decoded = await loadImageForStorage(url);
            const maxSide = 1024;
            const scale = Math.min(1, maxSide / Math.max(decoded.width || maxSide, decoded.height || maxSide));
            const width = Math.max(1, Math.round((decoded.width || maxSide) * scale));
            const height = Math.max(1, Math.round((decoded.height || maxSide) * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext('2d');
            if (!context) return image;
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, width, height);
            context.drawImage(decoded, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.88);
            if (!compressed || compressed.length >= url.length) return image;
            return {
                ...image,
                url: compressed,
                mimeType: 'image/jpeg'
            };
        } catch (error) {
            return image;
        }
    }

    async function getPersistableImages(images = []) {
        const MAX_STORED_IMAGE_CHARS = 4200000;
        const compressed = await Promise.all((Array.isArray(images) ? images : [])
            .filter(image => image?.url)
            .map(image => compressImageForStorage(image)));
        return compressed
            .map(image => {
                const url = String(image?.url || '');
                if (!url) return null;
                if (url.startsWith('data:') && url.length > MAX_STORED_IMAGE_CHARS) {
                    return {
                        url: `[data image omitted, ${url.length} chars]`,
                        mimeType: image.mimeType || 'image',
                        revisedPrompt: image.revisedPrompt || ''
                    };
                }
                return {
                    url,
                    mimeType: image.mimeType || 'image',
                    revisedPrompt: image.revisedPrompt || ''
                };
            })
            .filter(Boolean);
    }

    function getPersistableVideos(videos = []) {
        return (Array.isArray(videos) ? videos : [])
            .filter(video => video?.url)
            .slice(0, 4)
            .map(video => ({
                url: String(video.url),
                mimeType: video.mimeType || 'video/mp4',
                durationSeconds: video.durationSeconds ?? null,
                aspectRatio: video.aspectRatio || ''
            }));
    }

    /**
     * 检查登录状态
     * @returns {Object|null} 用户信息或 null
     */
    function checkLogin() {
        try {
            return window.CipherAuth?.getUser?.() || null;
        } catch (error) {
            return null;
        }
    }

    let agentUsageRequestSeq = 0;

    function resolveUsageSummaryUrl() {
        const base = (() => {
            try {
                const override = window.CIPHERTOOL_API_BASE || localStorage.getItem('CIPHERTOOL_API_BASE') || '';
                if (/^https?:\/\//i.test(override)) {
                    return override.replace(/\/+$/, '');
                }
            } catch (error) {
                // Fall through to local backend.
            }
            return 'http://127.0.0.1:8080';
        })();
        return `${base}/api/usage/summary`;
    }

    function syncAgentRechargeControls(loggedIn) {
        const rechargeLink = document.querySelector('.agent-recharge-link');
        const loginButton = document.querySelector('.agent-login-inline');
        if (rechargeLink) rechargeLink.hidden = !loggedIn;
        if (loginButton) loginButton.hidden = loggedIn;
    }

    async function updateAgentUsageBadge() {
        const badge = document.getElementById('agent-usage-count');
        if (!badge) return;
        if (!checkLogin()) {
            badge.textContent = '登录后启用';
            syncAgentRechargeControls(false);
            return;
        }
        syncAgentRechargeControls(true);

        const seq = ++agentUsageRequestSeq;
        try {
            const response = await fetch(resolveUsageSummaryUrl(), {
                headers: window.CipherAuth?.getAuthHeaders?.() || {}
            });
            const result = await response.json();
            if (seq !== agentUsageRequestSeq) return;
            if (!checkLogin()) {
                badge.textContent = '登录后启用';
                return;
            }
            const agentUsage = result?.data?.agent;
            if (!result?.success || !agentUsage) {
                badge.textContent = '暂不可用';
                return;
            }
            const purchased = Number(agentUsage.credits) || 0;
            if (agentUsage.unlimited) {
                badge.textContent = '不限次';
            } else {
                badge.textContent = purchased > 0
                    ? `${agentUsage.remaining} 次 · 已购 ${purchased} 次`
                    : `${agentUsage.remaining} 次`;
            }
        } catch (error) {
            if (seq === agentUsageRequestSeq) badge.textContent = '暂不可用';
        }
    }

    /**
     * 初始化客户端
     */
    function initClient() {
        if (!client) {
            // 使用后端代理，API 密钥由后端管理
            client = new DeepSeekClient();
        }
        if (!agentRuntime && window.AgentRuntime) {
            agentRuntime = new AgentRuntime({
                client,
                registry: window.toolRegistry,
                ui: window.chatUI
            });
        }
        return client;
    }

    function createRunClient() {
        return new DeepSeekClient();
    }

    function createRunRuntime(runClient) {
        if (!window.AgentRuntime) return null;
        return new AgentRuntime({
            client: runClient,
            registry: window.toolRegistry,
            ui: window.chatUI
        });
    }

    function getRunKey(chatId, messageId) {
        return `${chatId || ''}:${messageId || ''}`;
    }

    function createAssistantMessageId() {
        if (window.historyManager?.createMessageId) {
            return window.historyManager.createMessageId('assistant');
        }
        return `assistant_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 8)}`;
    }

    function getCurrentAccountId() {
        try {
            const auth = window.CipherAuth || window.cipherAuth || null;
            const user = auth?.getCurrentUser?.() || auth?.currentUser || window.currentUser || null;
            return user?.id || user?.user_id || user?.account_id || user?.username || null;
        } catch (e) {
            return null;
        }
    }

    function copyContainerRefs(target, source) {
        if (!target || !source) return target;
        [
            'element',
            'reasoningDetails',
            'reasoningSummary',
            'reasoningContent',
            'contentDiv',
            'cursorSpan',
            'agentRunStatus',
            'agentRunPanel',
            'agentStages',
            'agentApprovalDeck',
            'toolDeck',
            'agentTrace',
            'agentEventTimeline',
            'agentEventLog',
            'agentEventCount',
            'agentThoughtPanel',
            'agentThoughtBody',
            'agentThoughtStatus',
            'agentThoughtCount',
            'runtimeStartTime',
            'runtimeElapsedMs',
            'runtimeTimerId',
            'runtimeStopped'
        ].forEach(key => {
            if (source[key] !== undefined && source[key] !== null) target[key] = source[key];
        });
        return target;
    }

    function registerActiveRun(chatId, messageId, container, initial = {}) {
        const entry = {
            chatId,
            messageId,
            container,
            status: initial.status || 'running',
            latestContent: initial.content || '',
            latestReasoning: initial.reasoning_content || '',
            latestAgentRun: initial.agent_run || null,
            latestToolCalls: initial.tool_calls || null,
            latestImages: initial.images || null,
            latestImagePrompt: initial.image_prompt || '',
            latestVideos: initial.videos || null,
            latestVideoPrompt: initial.video_prompt || '',
            durableRunId: initial.durableRunId || null,
            latestResumePrompt: initial.resume_prompt || '',
            latestErrorMessage: initial.error_message || null,
            abortController: initial.abortController || null,
            runtime: initial.runtime || null,
            client: initial.client || null,
            lastPersistAt: 0,
            pendingPersistTimer: null
        };
        activeRunRegistry.set(getRunKey(chatId, messageId), entry);
        if (!runningRunOrderByChat.has(chatId)) {
            runningRunOrderByChat.set(chatId, []);
        }
        runningRunOrderByChat.get(chatId).push(messageId);
        return entry;
    }

    function getActiveRun(chatId, messageId) {
        return activeRunRegistry.get(getRunKey(chatId, messageId));
    }

    function buildAssistantPatch(entry, patch = {}) {
        const next = {
            role: 'assistant',
            id: entry.messageId,
            message_id: entry.messageId,
            status: patch.status || entry.status || 'running',
            content: patch.content ?? entry.latestContent ?? '',
            reasoning_content: patch.reasoning_content ?? entry.latestReasoning ?? null,
            tool_calls: patch.tool_calls ?? entry.latestToolCalls ?? null,
            agent_run: patch.agent_run ?? entry.latestAgentRun ?? null,
            images: patch.images ?? entry.latestImages ?? null,
            image_prompt: patch.image_prompt ?? entry.latestImagePrompt ?? null,
            videos: patch.videos ?? entry.latestVideos ?? null,
            video_prompt: patch.video_prompt ?? entry.latestVideoPrompt ?? null,
            durable_run_id: patch.durable_run_id ?? entry.durableRunId ?? null,
            resume_prompt: patch.resume_prompt ?? entry.latestResumePrompt ?? null,
            error_message: patch.error_message ?? entry.latestErrorMessage ?? null,
            owner_id: getCurrentAccountId()
        };
        return next;
    }

    function buildActiveRunLatestPatch(entry, patch = {}) {
        return {
            status: entry.status || patch.status || 'running',
            content: entry.latestContent || '',
            reasoning_content: entry.latestReasoning || null,
            tool_calls: entry.latestToolCalls || null,
            agent_run: entry.latestAgentRun || null,
            images: entry.latestImages || null,
            image_prompt: entry.latestImagePrompt || null,
            videos: entry.latestVideos || null,
            video_prompt: entry.latestVideoPrompt || null,
            durable_run_id: entry.durableRunId || null,
            resume_prompt: entry.latestResumePrompt || null,
            error_message: entry.latestErrorMessage || null,
            checkpoint_reason: patch.checkpoint_reason || patch.status || 'message.persisted'
        };
    }

    function persistActiveRun(entry, patch = {}, options = {}) {
        if (!entry) return null;
        if (patch.status) entry.status = patch.status;
        if (patch.content !== undefined) entry.latestContent = patch.content || '';
        if (patch.reasoning_content !== undefined) entry.latestReasoning = patch.reasoning_content || '';
        if (patch.agent_run !== undefined) entry.latestAgentRun = patch.agent_run || null;
        if (patch.tool_calls !== undefined) entry.latestToolCalls = patch.tool_calls || null;
        if (patch.images !== undefined) entry.latestImages = patch.images || null;
        if (patch.image_prompt !== undefined) entry.latestImagePrompt = patch.image_prompt || '';
        if (patch.videos !== undefined) entry.latestVideos = patch.videos || null;
        if (patch.video_prompt !== undefined) entry.latestVideoPrompt = patch.video_prompt || '';
        if (patch.durable_run_id !== undefined) entry.durableRunId = patch.durable_run_id || null;
        if (patch.resume_prompt !== undefined) entry.latestResumePrompt = patch.resume_prompt || '';
        if (patch.error_message !== undefined) entry.latestErrorMessage = patch.error_message || null;

        const save = () => {
            entry.lastPersistAt = Date.now();
            entry.pendingPersistTimer = null;
            const latestPatch = buildActiveRunLatestPatch(entry, patch);
            const durableRecord = checkpointDurableRun(entry, latestPatch);
            if (durableRecord?.resume_prompt) {
                entry.latestResumePrompt = durableRecord.resume_prompt;
                latestPatch.resume_prompt = durableRecord.resume_prompt;
            }
            return window.historyManager.updateMessage(entry.chatId, entry.messageId, buildAssistantPatch(entry, latestPatch));
        };

        if (options.immediate) {
            if (entry.pendingPersistTimer) {
                clearTimeout(entry.pendingPersistTimer);
                entry.pendingPersistTimer = null;
            }
            return save();
        }

        const elapsed = Date.now() - entry.lastPersistAt;
        if (elapsed > 900) return save();
        if (!entry.pendingPersistTimer) {
            entry.pendingPersistTimer = setTimeout(save, 900 - elapsed);
        }
        return null;
    }

    function completeActiveRun(entry, patch = {}) {
        if (!entry) return;
        persistActiveRun(entry, { ...patch, status: patch.status || 'completed' }, { immediate: true });
        finishDurableRun(entry, patch.status || 'completed', patch);
        activeRunRegistry.delete(getRunKey(entry.chatId, entry.messageId));
        removeRunFromOrder(entry.chatId, entry.messageId);
    }

    function getDurableStore() {
        return window.agentDurableStore || null;
    }

    function startDurableRun(entry, details = {}) {
        const store = getDurableStore();
        if (!store || !entry) return null;
        const record = store.startRun({
            chatId: entry.chatId,
            messageId: entry.messageId,
            userMessage: details.userMessage || '',
            routingMessage: details.routingMessage || '',
            contextPack: details.contextPack || null
        });
        entry.durableRunId = record.durableRunId;
        entry.latestResumePrompt = record.resume_prompt || '';
        persistActiveRun(entry, {
            durable_run_id: record.durableRunId,
            resume_prompt: record.resume_prompt || '',
            status: entry.status || 'running'
        }, { immediate: true });
        return record;
    }

    function checkpointDurableRun(entry, patch = {}) {
        const store = getDurableStore();
        if (!store || !entry?.durableRunId) return null;
        return store.checkpoint({
            durableRunId: entry.durableRunId,
            chatId: entry.chatId,
            messageId: entry.messageId,
            status: patch.status || entry.status || 'running',
            content: patch.content ?? entry.latestContent ?? '',
            reasoning_content: patch.reasoning_content ?? entry.latestReasoning ?? '',
            agent_run: patch.agent_run ?? entry.latestAgentRun ?? null,
            reason: patch.checkpoint_reason || patch.status || 'message.persisted'
        });
    }

    function finishDurableRun(entry, status, patch = {}) {
        const store = getDurableStore();
        if (!store || !entry?.durableRunId) return null;
        return store.finish(entry.durableRunId, status, {
            content: patch.content ?? entry.latestContent ?? '',
            reasoning_content: patch.reasoning_content ?? entry.latestReasoning ?? '',
            agent_run: patch.agent_run ?? entry.latestAgentRun ?? null,
            reason: `run.${status}`
        });
    }

    function recoverDurableRunsIntoHistory() {
        if (durableRecoveryInitialized) return;
        durableRecoveryInitialized = true;
        const store = getDurableStore();
        if (!store || !window.historyManager) return;
        const recovered = store.recoverStaleRuns();
        recovered.forEach(record => {
            const existing = window.historyManager.getMessage(record.chatId, record.messageId);
            if (!existing) return;
            if (!['running', 'aborting'].includes(existing.status)) return;
            window.historyManager.updateMessage(record.chatId, record.messageId, {
                ...existing,
                status: 'recoverable',
                content: existing.content || record.content || RECOVERY_PLACEHOLDER_TEXT,
                agent_run: existing.agent_run || record.agent_run || null,
                durable_run_id: record.durableRunId,
                resume_prompt: record.resume_prompt || '',
                error_message: '页面或会话中断后，运行已恢复为可继续状态。'
            });
        });
    }

    function appendRecoverableRunActions(chatId, msg, rendered) {
        if (!rendered?.element || msg?.role !== 'assistant' || msg.status !== 'recoverable') return;
        if (!msg.resume_prompt && !msg.durable_run_id) return;
        if (rendered.element.querySelector('.agent-recovery-actions')) return;
        // 这条消息对应的后台任务还在跑（或刚跑完）时，运行面板会/已经接管，
        // 不要再显示「本地检查点」的继续按钮，避免用户误以为任务已中断。
        if (window.AgentJobClient?.getJobForMessage?.(chatId, msg.message_id || msg.id)) return;

        const actions = document.createElement('div');
        actions.className = 'agent-recovery-actions';
        const label = document.createElement('span');
        label.className = 'agent-recovery-note';
        label.textContent = '本地检查点已恢复，可从上次阶段继续。';
        const resume = document.createElement('button');
        resume.type = 'button';
        resume.className = 'agent-recovery-btn';
        resume.textContent = '继续此任务';
        resume.addEventListener('click', async () => {
            if (resume.disabled) return;
            getDurableStore()?.markResumed?.(msg.durable_run_id);
            window.historyManager.setCurrentChatId(chatId);
            // 后台任务可用时直接续跑同一条回答：checkpoint 只作为模型内部上下文，
            // 不再把整段说明塞进输入框、显示成一条新的长文用户消息。
            if (window.AgentJobClient?.resumeMessage) {
                resume.disabled = true;
                try {
                    const handled = await window.AgentJobClient.resumeMessage({
                        chatId,
                        message: msg,
                        rendered
                    });
                    if (handled) return;
                } catch (error) {
                    console.warn('Agent job resume failed, falling back to local resume prompt.', error);
                }
                resume.disabled = false;
            }
            const input = document.getElementById('user-input');
            if (input) {
                input.value = msg.resume_prompt || buildFallbackResumePrompt(msg);
                input.focus();
                resizeChatInput();
            }
            sendMessage();
        });
        actions.append(label, resume);
        rendered.element.appendChild(actions);
    }

    function buildFallbackResumePrompt(msg) {
        const preview = String(msg?.content || '').trim();
        return [
            '继续刚才中断的 Agent 任务。',
            '请基于上一条 Agent Run 状态、已有工具结果和证据继续推进，避免重复已经完成的步骤。',
            preview ? `上次输出预览：${preview.slice(0, 900)}` : ''
        ].filter(Boolean).join('\n');
    }

    /**
     * 只有本页确实不再持有活跃运行时，checkpoint 才有资格决定这条消息渲染成什么。
     *
     * 之前的实现无条件用 checkpoint 补正文：只要切走再切回时正文还是空的
     * （Agent 运行开头有几十秒只做分类/计划/并行专家，正文区确实是空的），
     * 就会把"已恢复到本地检查点"这句占位正文写进历史、并把状态降级成 recoverable，
     * 于是界面停在占位句上，而真正的运行还在往一个已经脱离文档的容器里继续写内容。
     */
    function hydrateLiveRunMessage(chatId, msg) {
        const messageId = msg.message_id || msg.id;
        const entry = getActiveRun(chatId, messageId);
        // registry 里还有这条消息的条目 = 运行仍然活着（running / aborting 都算），
        // 完成时 completeActiveRun 会把条目删掉。
        if (!entry) return null;

        const storedContent = String(msg.content || '');
        const liveContent = String(entry.latestContent || '');
        const content = liveContent || (storedContent === RECOVERY_PLACEHOLDER_TEXT ? '' : storedContent);
        const restored = {
            ...msg,
            status: 'running',
            content,
            agent_run: entry.latestAgentRun || msg.agent_run || null,
            durable_run_id: msg.durable_run_id || entry.durableRunId || null
        };

        const dirty = msg.status !== 'running'
            || storedContent === RECOVERY_PLACEHOLDER_TEXT
            || (liveContent && storedContent !== content);
        if (dirty) {
            window.historyManager.updateMessage(chatId, messageId, {
                content,
                status: 'running',
                durable_run_id: restored.durable_run_id,
                resume_prompt: null,
                error_message: null
            });
        }
        return restored;
    }

    function hydrateMessageFromDurableCheckpoint(chatId, msg) {
        if (!msg || msg.role !== 'assistant') return msg;

        // 活跃运行优先：运行还在本页跑，就不允许 checkpoint 覆盖正文或降级状态。
        const live = hydrateLiveRunMessage(chatId, msg);
        if (live) return live;

        const store = getDurableStore();
        const record = msg.durable_run_id
            ? store?.get?.(msg.durable_run_id)
            : store?.getByMessage?.(chatId, msg.message_id || msg.id);

        // 修复：运行已完成（durable 记录 completed），但最终消息状态因持久化失败仍停在 running；
        // 此时正文已存在，应据 durable 记录纠正为 completed，避免历史渲染成无限 spinner。
        if (['running', 'aborting'].includes(msg.status)
            && record && record.status === 'completed'
            && String(msg.content || '').trim()) {
            const fixed = {
                ...msg,
                status: 'completed',
                agent_run: msg.agent_run || record.agent_run || null,
                error_message: msg.error_message || ''
            };
            window.historyManager.updateMessage(chatId, fixed.message_id || fixed.id, fixed);
            return fixed;
        }

        if (String(msg.content || '').trim()) return msg;
        if (!['running', 'aborting', 'recoverable'].includes(msg.status)) return msg;
        if (!record) return msg;

        const recoveredContent = String(record.content || record.content_preview || '').trim();
        const recovered = {
            ...msg,
            durable_run_id: msg.durable_run_id || record.durableRunId,
            resume_prompt: msg.resume_prompt || record.resume_prompt || ''
        };

        if (recoveredContent) {
            recovered.content = recoveredContent;
            recovered.status = record.status === 'completed' ? 'completed' : 'recoverable';
            recovered.agent_run = msg.agent_run || record.agent_run || null;
            recovered.error_message = msg.error_message || (record.status === 'completed'
                ? ''
                : '历史正文已从本地 AgentRun checkpoint 恢复。');
            window.historyManager.updateMessage(chatId, recovered.message_id || recovered.id, recovered);
            return recovered;
        }

        if (msg.status === 'running') {
            recovered.status = 'recoverable';
            recovered.content = RECOVERY_PLACEHOLDER_TEXT;
            recovered.agent_run = msg.agent_run || record.agent_run || null;
            recovered.error_message = msg.error_message || '历史正文为空；本地 checkpoint 没有可恢复正文。';
            window.historyManager.updateMessage(chatId, recovered.message_id || recovered.id, recovered);
            return recovered;
        }

        return recovered;
    }

    function removeRunFromOrder(chatId, messageId) {
        const order = runningRunOrderByChat.get(chatId);
        if (!order) return;
        const next = order.filter(id => id !== messageId);
        if (next.length) runningRunOrderByChat.set(chatId, next);
        else runningRunOrderByChat.delete(chatId);
    }

    function getLatestActiveRunForChat(chatId) {
        const order = runningRunOrderByChat.get(chatId) || [];
        for (let i = order.length - 1; i >= 0; i--) {
            const entry = getActiveRun(chatId, order[i]);
            if (entry?.status === 'running') return entry;
        }
        return null;
    }

    function abortActiveRun(entry) {
        if (!entry || entry.status !== 'running') return false;
        entry.status = 'aborting';
        if (entry.abortController && !entry.abortController.signal?.aborted) {
            entry.abortController.abort();
            return true;
        }
        if (entry.client && typeof entry.client.abort === 'function') {
            entry.client.abort();
            return true;
        }
        return false;
    }

    function setSendButtonLabel(label) {
        const tag = document.querySelector('#send-message .cyber-button__tag');
        if (tag) tag.textContent = label;
    }

    function refreshSendButtonState() {
        const inputElement = document.getElementById('user-input');
        const rawMessage = inputElement?.value?.trim() || '';
        if (document.body.classList.contains('pzm-engineering-mode')) {
            setSendButtonLabel('发送');
            return;
        }
        const chatId = window.historyManager?.getCurrentChatId?.();
        const hasRunningCurrentChat = Boolean(chatId && getLatestActiveRunForChat(chatId));
        setSendButtonLabel(!rawMessage && !attachments.length && hasRunningCurrentChat ? '停止' : '发送');
    }

    function hasAssistantOutput(content, options = {}) {
        return Boolean(
            String(content || '').trim()
            || (Array.isArray(options.images) && options.images.length)
            || (Array.isArray(options.videos) && options.videos.length)
        );
    }

    function assertAssistantOutput(content, options = {}) {
        if (hasAssistantOutput(content, options)) return;
        const diagnosticParts = [];
        if (options.agentRun) diagnosticParts.push('已收到 AgentRun 快照');
        if (options.toolCalls) diagnosticParts.push('已收到工具调用');
        const diagnostic = diagnosticParts.length ? ` (${diagnosticParts.join('，')}，但没有最终正文)` : '';
        throw new Error(`模型代理返回了空响应${diagnostic}，未收到可保存的助手正文。请检查后端 /api/chat/completions 的 SSE 返回是否包含 data: ... choices[0].delta.content。`);
    }

    function bindActiveRunContainer(chatId, messageId, restoredContainer) {
        const entry = getActiveRun(chatId, messageId);
        if (!entry || !restoredContainer) return;
        copyContainerRefs(entry.container, restoredContainer);
        const panelAttached = entry.container?.agentRunPanel && entry.container?.element?.contains(entry.container.agentRunPanel);
        if (!panelAttached && entry.latestAgentRun && entry.container?.element && entry.container?.contentDiv) {
            const panel = window.chatUI.restoreAgentRunPanel(entry.container.element, entry.container.contentDiv, entry.latestAgentRun);
            if (panel) panel.open = true;
            copyContainerRefs(entry.container, {
                agentRunPanel: entry.container.element.querySelector('.agent-run-panel'),
                agentStages: entry.container.element.querySelector('.agent-stage-strip'),
                agentApprovalDeck: entry.container.element.querySelector('.agent-approval-deck'),
                toolDeck: entry.container.element.querySelector('.agent-tool-deck'),
                agentTrace: entry.container.element.querySelector('.agent-trace-log'),
                agentEventTimeline: entry.container.element.querySelector('.agent-event-panel'),
                agentEventLog: entry.container.element.querySelector('.agent-event-log'),
                agentEventCount: entry.container.element.querySelector('.agent-event-count')
            });
        }
        if (entry.latestContent && entry.container?.contentDiv) {
            window.chatUI.updateContent(entry.container, entry.latestContent);
        }
        if (entry.status && entry.status !== 'running' && entry.container?.reasoningDetails) {
            window.chatUI.finalizeMessage(entry.container);
        }
    }

    /**
     * 发送消息
     */
    async function sendMessage() {
        // 检查登录状态
        const authUser = checkLogin();
        updateAgentUsageBadge();
        if (!authUser) {
            window.chatUI?.showLoginRequired?.();
            return;
        }

        const sendButton = document.getElementById('send-message');
        const inputElement = document.getElementById('user-input');

        if (!inputElement) return;

        const rawMessage = inputElement.value.trim();
        const hasAttachments = attachments.length > 0;

        // 普通模式：生成中按钮是“停止”；工程模式像微信一样允许连续发消息，不中止当前任务。
        const isEngineeringMode = document.body.classList.contains('pzm-engineering-mode');
        if (!isEngineeringMode) {
            const currentChatId = window.historyManager.getCurrentChatId();
            const activeIds = [...(runningRunOrderByChat.get(currentChatId) || [])];
            let abortedAny = false;
            activeIds.forEach(messageId => {
                const entry = getActiveRun(currentChatId, messageId);
                if (entry?.status === 'running' && abortActiveRun(entry)) abortedAny = true;
            });
            if (abortedAny) {
                refreshSendButtonState();
                return;
            }
        }

        if (!rawMessage && !hasAttachments) return;

        const message = rawMessage || '请阅读这些附件并总结重点。';
        const videoModeToggle = document.getElementById('video-mode-toggle');
        const imageModeToggle = document.getElementById('image-mode-toggle');
        const isVideoModeEnabled = videoModeToggle && videoModeToggle.classList.contains('active');
        const isImageModeEnabled = imageModeToggle && imageModeToggle.classList.contains('active');

        // 更新按钮状态
        if (sendButton) {
            sendButton.querySelector('.cyber-button__tag').textContent = isEngineeringMode
                ? '发送'
                : (hasAttachments ? '读取中' : isImageModeEnabled ? '作图中' : isVideoModeEnabled ? '视频中' : '停止');
        }

        let preparedAttachments;
        try {
            preparedAttachments = await prepareAttachmentsForModel(message, { imageMode: isImageModeEnabled });
        } catch (error) {
            setAttachmentStatus(`附件读取失败：${error.message}`);
            refreshSendButtonState();
            return;
        }
        const apiUserContent = buildUserApiContent(message, preparedAttachments);

        // 显示用户消息
        window.chatUI.displayUserMessage(message, preparedAttachments.historyAttachments);

        // 保存用户消息到历史
        let chatId = window.historyManager.getCurrentChatId();
        if (!chatId) {
            chatId = window.historyManager.createNewChat();
        }
        // 手机端：会话一开始就把返回键落点记成「回到首页欢迎面板」。
        if (isAgentMobileLayout() && !getAgentNavLayer()) {
            pushAgentNavLayer('chat');
        }
        window.agentPerformanceMonitor?.setChatContext?.(chatId);
        window.agentContextManager?.setChatContext?.(chatId);
        const priorStoredMessages = window.historyManager.getMessages(chatId);
        const priorMessages = window.historyManager.getMessagesForAPI(chatId);
        const priorAgentRuns = buildPriorAgentRunSummaries(priorStoredMessages);
        window.historyManager.addMessage(chatId, {
            role: 'user',
            content: message,
            attachments: preparedAttachments.historyAttachments
        });

        // 清空输入框和本轮附件
        inputElement.value = '';
        clearAttachments();
        resizeChatInput();

        // 创建助手消息容器
        const container = window.chatUI.createAssistantMessageContainer();
        const assistantMessageId = createAssistantMessageId();
        const runClient = createRunClient();
        if (typeof runClient.beginUsageTurn === 'function') {
            runClient.beginUsageTurn(`agent_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
        }
        const abortController = new AbortController();
        let runRuntime = null;
        let activeRun = null;
        let assistantMessagePersisted = false;
        let finalReasoning = '';
        let finalContent = '';
        let agentRunSnapshot = null;
        let collectedToolCalls = []; // 收集工具调用信息

        try {
            runRuntime = createRunRuntime(runClient);
            activeRun = registerActiveRun(chatId, assistantMessageId, container, {
                status: 'running',
                abortController,
                client: runClient,
                runtime: runRuntime
            });
            assistantMessagePersisted = window.historyManager.addMessage(chatId, {
                role: 'assistant',
                id: assistantMessageId,
                message_id: assistantMessageId,
                status: 'running',
                content: '',
                owner_id: getCurrentAccountId()
            }) !== false;

            // 工具与深度思考已并入插件层，默认常开；作图/视频创作模式下由 syncModeControls 关闭
            isDeepThinkEnabled = !isImageModeEnabled && !isVideoModeEnabled;
            isToolEnabled = !isImageModeEnabled && !isVideoModeEnabled;

            // 构建消息：用户元信息标记使用服务器元信息（日期/星期/地点/平台/语言）
            const latestReminder = await getLatestReminder();
            const messages = [
                { role: 'system', content: window.PZM_SYSTEM_PROMPT },
                ...priorMessages,
                { role: 'latest_reminder', content: latestReminder },
                { role: 'user', content: apiUserContent }
            ];
            const routingMessage = [isImageModeEnabled ? '作图模式' : isVideoModeEnabled ? '视频创作' : '', message, preparedAttachments.routingText].filter(Boolean).join('\n');
            const contextPack = buildContextPack({
                chatId,
                userMessage: message,
                routingMessage,
                priorMessages,
                priorAgentRuns,
                preparedAttachments,
                isImageModeEnabled,
                isModelingModeEnabled: false
            });
            startDurableRun(activeRun, {
                userMessage: message,
                routingMessage,
                contextPack
            });

            // 初始化客户端
            initClient();
            refreshSendButtonState();

            if (isImageModeEnabled) {
                const priorImageTurns = collectPriorImageTurns(priorStoredMessages);
                // 同一提示词再次发送视为重新生成，而不是拿上一张图做局部精调；
                // 否则上一张是方图时，新图会被参考图比例锁死，无法按内容切到竖版。
                const repeatedPrompt = priorImageTurns.some(turn =>
                    turn.userText && turn.userText === truncateContextText(message, 600)
                );
                const imageReset = isImageResetRequest(message) || repeatedPrompt;
                const memoryReference = imageReset ? '' : lastGeneratedImageByChat.get(chatId) || '';
                const renderedReference = imageReset ? '' : findLastRenderedImageUrl();
                const attachmentReference = findAttachmentReferenceImage(preparedAttachments);
                const hasAttachmentReference = Boolean(attachmentReference);
                const isImageContinuation = !imageReset
                    && (priorImageTurns.length > 0 || Boolean(memoryReference) || Boolean(renderedReference));
                const historyReference = isImageContinuation ? findReferenceImage(priorImageTurns) : '';
                // 本轮明确上传的参考图优先级最高；没有新附件时才接续本会话上一张图。
                const referenceImage = attachmentReference || memoryReference || historyReference || renderedReference;
                const hasReferenceImage = Boolean(referenceImage);
                const imageBrief = buildImageBrief(message, preparedAttachments);
                const imageStartedAt = Date.now();
                const imageConfig = window.ImageGenerationClient?.resolveConfig?.() || {};
                const imageModel = imageConfig.model || runClient.imageModel || 'gpt-image-2.6-sunburst';
                const imageProgress = window.chatUI.startImageGenerationProgress(container, {
                    startedAt: imageStartedAt,
                    model: imageModel,
                    continuation: isImageContinuation,
                    reference: hasReferenceImage
                });
                const rawUserPrompt = String(message || '').trim();
                const imagePrompt = hasAttachmentReference
                    ? rawUserPrompt
                    : buildImageGenerationPrompt(message, preparedAttachments, {
                        brief: imageBrief,
                        priorImageTurns: isImageContinuation ? priorImageTurns : [],
                        hasReferenceImage
                    });
                let generationReferenceImage = referenceImage;
                if (hasReferenceImage) {
                    try {
                        const preparedReference = await prepareGenerationReferenceImage(referenceImage);
                        if (preparedReference) generationReferenceImage = preparedReference;
                    } catch (error) {
                        console.warn('参考图预处理失败，继续使用原参考图。', error);
                    }
                }
                // 后台任务会绕过 ImageGenerationClient 的前端生成逻辑，所以在这里先算好
                // 自适应画幅并显式传入 size，保证前台直连和后台任务两条路径一致。
                let imageRequest = { prompt: imagePrompt, size: '' };
                if (window.ImageGenerationClient?.prepareRequest) {
                    try {
                        imageRequest = await window.ImageGenerationClient.prepareRequest(imagePrompt, generationReferenceImage);
                        // 有参考图时提示词只保留用户原始要求；画幅仍通过 size 参数下发。
                        if (hasReferenceImage) {
                            imageRequest = { ...imageRequest, prompt: imagePrompt };
                        }
                    } catch (error) {
                        console.warn('图片画幅自适应准备失败，使用默认尺寸。', error);
                    }
                }
                let imageResponse;
                try {
                    imageResponse = await runClient.generateImage({
                        prompt: imageRequest.prompt || imagePrompt,
                        size: imageRequest.size || undefined,
                        referenceImage: generationReferenceImage,
                        signal: abortController.signal,
                        startedAt: imageStartedAt,
                        onProgress: event => imageProgress.update?.(event)
                    });
                } catch (error) {
                    imageProgress.stop?.();
                    throw error;
                }
                imageProgress.stop?.();
                finalContent = hasAttachmentReference
                    ? '已基于参考图完成编辑。'
                    : (isImageContinuation
                        ? (hasReferenceImage ? '已基于上一轮图片完成精调。' : '已结合上一轮上下文完成重绘。')
                        : (hasReferenceImage ? '已基于参考图完成编辑。' : (imageResponse.content || '已生成图片。')));
                window.chatUI.displayGeneratedImages(container, imageResponse.images, finalContent);
                window.chatUI.finalizeMessage(container);
                window.chatUI.scrollToBottom?.();

                const persistableImages = await getPersistableImages(imageResponse.images);
                const generatedReference = persistableImages
                    .map(image => String(image?.url || ''))
                    .find(isUsableReferenceImageUrl)
                    || imageResponse.images.map(image => String(image?.url || '')).find(isUsableReferenceImageUrl);
                if (generatedReference) {
                    lastGeneratedImageByChat.set(chatId, generatedReference);
                }

                completeActiveRun(activeRun, {
                    content: finalContent,
                    images: persistableImages,
                    image_prompt: hasAttachmentReference ? rawUserPrompt : imageBrief
                });
                return;
            } else if (isVideoModeEnabled) {
                const videoBrief = buildVideoBrief(message, preparedAttachments);
                const videoStartedAt = Date.now();
                const videoConfig = window.VideoGenerationClient?.resolveConfig?.() || {};
                const videoProgress = window.chatUI.startVideoGenerationProgress(container, {
                    startedAt: videoStartedAt,
                    model: videoConfig.model || 'muse-video-2',
                    aspectRatio: videoConfig.aspectRatio || ''
                });
                let videoResponse;
                try {
                    videoResponse = await runClient.generateVideo({
                        prompt: videoBrief,
                        signal: abortController.signal,
                        startedAt: videoStartedAt,
                        onProgress: event => videoProgress.update?.(event)
                    });
                } catch (error) {
                    videoProgress.stop?.();
                    throw error;
                }
                videoProgress.stop?.();
                finalContent = videoResponse.content || '已生成视频。';
                window.chatUI.displayGeneratedVideos(container, videoResponse.videos, finalContent);
                window.chatUI.finalizeMessage(container);
                window.chatUI.scrollToBottom?.();

                completeActiveRun(activeRun, {
                    content: finalContent,
                    videos: getPersistableVideos(videoResponse.videos),
                    video_prompt: videoBrief
                });
                return;
            } else if (runRuntime) {
                const response = await runRuntime.run({
                    messages,
                    userMessage: routingMessage,
                    enableThinking: isDeepThinkEnabled,
                    toolEnabled: isToolEnabled,
                    hasAttachments: preparedAttachments.historyAttachments.length > 0,
                    contextPack,
                    toolContext: {
                        attachmentContext: preparedAttachments.contextText || '',
                        attachmentManifest: preparedAttachments.historyAttachments || [],
                        priorAgentRuns
                    },
                    container,
                    signal: abortController.signal,
                    onRunSnapshot: (snapshot, meta = {}) => {
                        agentRunSnapshot = snapshot || agentRunSnapshot;
                        if (meta.content !== undefined) {
                            finalContent = meta.content || finalContent;
                        }
                        // 持久化白名单：仅在关键节点落盘，避免每个事件/每个流式增量都触发全量快照序列化。
                        const persistReasons = new Set(['panel.created', 'content.updated', 'run.completed']);
                        if (!persistReasons.has(meta.reason) && meta.content === undefined) {
                            return;
                        }
                        persistActiveRun(activeRun, {
                            content: finalContent,
                            agent_run: agentRunSnapshot,
                            checkpoint_reason: meta.reason || 'run.snapshot'
                        }, { immediate: meta.reason === 'panel.created' || meta.reason === 'run.completed' });
                    }
                });

                finalContent = response?.content || finalContent;
                finalReasoning = '';
                collectedToolCalls = response?.agent_tool_calls || response?.tool_calls || collectedToolCalls;
                agentRunSnapshot = response?.agent_run || null;
            } else {
                // 普通对话（无工具）
                const response = await runClient.chat({
                    messages,
                    enableThinking: isDeepThinkEnabled,
                    signal: abortController.signal,
                    onReasoning: (text) => {
                        finalReasoning += text;
                        window.chatUI.appendAgentThought(container, 'think', text, { streamKey: 'reasoning', status: '思考中' });
                        persistActiveRun(activeRun, { reasoning_content: finalReasoning });
                    },
                    onContent: (delta, full) => {
                        if (container.reasoningDetails.classList.contains('thinking-state')) {
                            window.chatUI.finishReasoning(container);
                        }
                        finalContent = full;
                        window.chatUI.updateContent(container, full, { streaming: true });
                        persistActiveRun(activeRun, {
                            content: finalContent,
                            reasoning_content: finalReasoning || null
                        });
                    },
                    onToolCall: () => { }
                });

                finalContent = response.content || finalContent;
                finalReasoning = response.reasoning_content || finalReasoning;
            }

            assertAssistantOutput(finalContent, {
                agentRun: agentRunSnapshot,
                toolCalls: collectedToolCalls.length ? collectedToolCalls : null
            });

            // 完成消息
            window.chatUI.finalizeMessage(container);
            window.chatUI.scrollToBottom?.();

            // 保存助手消息到历史（包含工具调用信息）
            completeActiveRun(activeRun, {
                content: finalContent,
                reasoning_content: finalReasoning || null,
                tool_calls: collectedToolCalls.length > 0 ? collectedToolCalls : null,
                agent_run: agentRunSnapshot
            });

        } catch (error) {
            if (error.name === 'AbortError') {
                window.chatUI.showInterrupted(container);
                finalContent += '\n[TRANSMISSION INTERRUPTED]';
                window.chatUI.updateContent(container, finalContent);

                const interruptedPatch = {
                    status: 'interrupted',
                    content: finalContent,
                    reasoning_content: finalReasoning || null
                };
                if (activeRun) {
                    completeActiveRun(activeRun, interruptedPatch);
                } else if (!assistantMessagePersisted) {
                    window.historyManager.addMessage(chatId, {
                        role: 'assistant',
                        id: assistantMessageId,
                        message_id: assistantMessageId,
                        ...interruptedPatch
                    });
                }
            } else {
                window.chatUI.showError(container, error.message);
                const errorPatch = {
                    status: 'error',
                    content: finalContent || `[SYSTEM FAILURE]: ${error.message}`,
                    reasoning_content: finalReasoning || null,
                    agent_run: agentRunSnapshot,
                    error_message: error.message
                };
                if (activeRun) {
                    completeActiveRun(activeRun, errorPatch);
                } else if (!assistantMessagePersisted) {
                    window.historyManager.addMessage(chatId, {
                        role: 'assistant',
                        id: assistantMessageId,
                        message_id: assistantMessageId,
                        ...errorPatch,
                        owner_id: getCurrentAccountId()
                    });
                }
                console.error('Chat error:', error);
            }
        } finally {
            runClient.reset();
            updateHistoryUI();
            refreshSendButtonState();
            updateAgentUsageBadge();
        }
    }

    /**
     * 把会话自己的性能/上下文指标恢复到输入框下方，避免沿用上一个会话的实时数字。
     */
    function restoreChatTelemetry(chatId, messages = []) {
        const latest = (() => {
            for (let i = messages.length - 1; i >= 0; i -= 1) {
                const run = resolveAgentRunForMessage(messages[i]);
                if (run && (run.performance || run.context_usage)) {
                    return { run, message: messages[i] };
                }
            }
            return null;
        })();

        const performanceMonitor = window.agentPerformanceMonitor;
        if (performanceMonitor) {
            performanceMonitor.setChatContext(chatId || '');
            if (latest?.run?.performance) {
                const label = latest.message?.created_at
                    ? `历史 · ${window.historyManager.formatDate(latest.message.created_at)}`
                    : '历史对话';
                performanceMonitor.showHistorical(latest.run.performance, { chatId, label });
            } else if (!(performanceMonitor.run && performanceMonitor.runChatId === chatId)) {
                performanceMonitor.reset();
            }
        }

        const contextManager = window.agentContextManager;
        if (contextManager) {
            contextManager.setChatContext?.(chatId || '');
            const historyMessages = messages.filter(message => message && message.role !== 'system');
            if (latest?.run?.context_usage) {
                contextManager.showHistorical(latest.run.context_usage, historyMessages);
            } else if (historyMessages.length) {
                contextManager.showHistorical({}, historyMessages);
            } else {
                contextManager.reset();
            }
        }
    }

    // 手机端 Agent 的「首页 / 历史面板 / 会话」层级：把右侧历史面板和打开的会话写进页面历史，
    // 系统返回键（安卓 WebView、浏览器返回手势）先回到首页欢迎面板或收起面板，而不是直接退出网页或 App。
    const AGENT_NAV_STATE_KEY = 'pzmAgentNavLayer';
    let agentNavLastLayer = '';

    function isAgentMobileLayout() {
        return window.innerWidth <= 768;
    }

    function getAgentNavLayer() {
        try {
            const state = window.history.state;
            return state && typeof state === 'object' ? state[AGENT_NAV_STATE_KEY] || '' : '';
        } catch (error) {
            return '';
        }
    }

    function pushAgentNavLayer(layer) {
        if (!layer || !isAgentMobileLayout() || getAgentNavLayer() === layer) return;
        try {
            const state = Object.assign({}, window.history.state || {});
            state[AGENT_NAV_STATE_KEY] = layer;
            window.history.pushState(state, '', window.location.href);
            agentNavLastLayer = layer;
        } catch (error) {
            // 隐私模式或受限 WebView 禁用 History API 时保持原有返回行为。
        }
    }

    function replaceAgentNavLayer(layer) {
        if (!isAgentMobileLayout()) return;
        try {
            const state = Object.assign({}, window.history.state || {});
            state[AGENT_NAV_STATE_KEY] = layer;
            window.history.replaceState(state, '', window.location.href);
            agentNavLastLayer = layer;
        } catch (error) {
            // 忽略受限环境里的 History API 异常。
        }
    }

    function showAgentHistoryPanel() {
        document.querySelector('.chat-sidebar')?.classList.add('active');
        document.getElementById('sidebar-toggle')?.classList.add('active');
    }

    function hideAgentHistoryPanel() {
        document.querySelector('.chat-sidebar')?.classList.remove('active');
        document.getElementById('sidebar-toggle')?.classList.remove('active');
    }

    /**
     * 首页欢迎面板：复用已有的空会话（没有就新建一个），与「新建会话」落到同一个状态，
     * 但不抢输入框焦点，避免按返回键时手机弹出键盘。
     */
    function showAgentHomePanel() {
        hideAgentHistoryPanel();
        const emptyChatId = window.historyManager?.findEmptyChat?.();
        if (emptyChatId) {
            window.historyManager.setCurrentChatId(emptyChatId);
        } else {
            const newChatId = window.historyManager.createNewChat();
            window.historyManager.saveChatHistory(newChatId);
        }
        window.chatUI.clearMessages();
        window.chatUI.syncWelcomeMode?.();
        updateHistoryUI();
        refreshSendButtonState();
    }

    function openAgentHistoryPanel() {
        showAgentHistoryPanel();
        pushAgentNavLayer('panel');
    }

    function closeAgentHistoryPanel() {
        hideAgentHistoryPanel();
        if (isAgentMobileLayout() && getAgentNavLayer() === 'panel') {
            try {
                window.history.back();
            } catch (error) {
                // 忽略受限环境里的 History API 异常。
            }
        }
    }

    /**
     * 返回键落点：
     * - 在会话里按返回：回到首页欢迎面板（不再回到历史列表）；
     * - 历史面板只是叠在会话上：先收起面板，会话保持打开；
     * - 已经在首页：交给浏览器/系统退出。
     */
    function handleAgentNavPopState(event) {
        if (!isAgentMobileLayout()) return;
        const previousLayer = agentNavLastLayer;
        const state = event.state;
        const layer = state && typeof state === 'object' ? state[AGENT_NAV_STATE_KEY] || '' : '';
        agentNavLastLayer = layer;
        if (layer === 'panel') {
            showAgentHistoryPanel();
            return;
        }
        hideAgentHistoryPanel();
        if (layer === 'chat' && previousLayer === 'panel') return;
        if (!document.querySelector('.agent-welcome')) showAgentHomePanel();
    }

    if (!window.__agentNavPopStateBound) {
        window.__agentNavPopStateBound = true;
        agentNavLastLayer = getAgentNavLayer();
        window.addEventListener('popstate', handleAgentNavPopState);
    }

    /**
     * 加载聊天
     */
    function loadChat(chatId) {
        window.historyManager.setCurrentChatId(chatId);
        const messages = window.historyManager.getMessages(chatId);

        window.chatUI.init();

        if (messages.length === 0) {
            window.chatUI.clearMessages();
        } else {
            const container = document.getElementById('chat-messages');
            if (container) {
                container.innerHTML = '';
                messages.forEach(msg => {
                    if (msg.role !== 'tool' && msg.role !== 'system') {
                        try {
                            const displayMsg = hydrateMessageFromDurableCheckpoint(chatId, msg);
                            const rendered = window.chatUI.displayMessageFromHistory(displayMsg);
                            if (displayMsg.role === 'assistant' && displayMsg.status === 'running') {
                                bindActiveRunContainer(chatId, displayMsg.message_id || displayMsg.id, rendered);
                            }
                            appendRecoverableRunActions(chatId, displayMsg, rendered);
                        } catch (e) {
                            console.warn('Failed to render history message:', e, msg);
                        }
                    }
                });
            }
        }

        updateHistoryUI();
        restoreChatTelemetry(chatId, messages);

        // 移动端关闭侧边栏；打开会话时把「历史面板 / 首页」那一层换成「会话」层，
        // 这样系统返回键会回到首页欢迎面板，而不是又弹回历史列表或直接退出。
        if (isAgentMobileLayout()) {
            if (getAgentNavLayer() === 'panel') replaceAgentNavLayer('chat');
            else if (messages.length > 0 && !getAgentNavLayer()) pushAgentNavLayer('chat');
            hideAgentHistoryPanel();
        }
        refreshSendButtonState();
    }

    /**
     * 从右侧历史面板打开一个会话。
     * 手机端由 loadChat 把「历史面板」这一层换成「会话」层，返回键会直接回到首页欢迎面板。
     */
    function selectHistoryChat(chatId) {
        lastUserChatSelectionAt = Date.now();
        loadChat(chatId);
    }

    function closeAgentSidebar() {
        closeAgentHistoryPanel();
    }

    function isEngineeringModeActive() {
        try {
            return Boolean(window.historyManager?.isEngineeringMode?.() || document.body.classList.contains('pzm-engineering-mode'));
        } catch (error) {
            return false;
        }
    }

    /**
     * 新建聊天
     */
    function newChat(force = false) {
        clearAttachments();
        const history = window.historyManager.getChatHistory();
        const currentId = window.historyManager.getCurrentChatId();

        if (!force) {
            // 检查当前聊天是否为空
            if (currentId && history[currentId]) {
                const currentChat = history[currentId];
                if (!currentChat.messages || currentChat.messages.length === 0) {
                    document.getElementById('user-input')?.focus();
                    return;
                }
            }

            // 检查是否有空聊天
            const emptyChat = window.historyManager.findEmptyChat();
            if (emptyChat) {
                loadChat(emptyChat);
                return;
            }
        }

        // 创建新聊天
        const newChatId = window.historyManager.createNewChat();
        window.historyManager.saveChatHistory(newChatId);
        window.chatUI.clearMessages();
        window.agentPerformanceMonitor?.reset?.();
        window.agentPerformanceMonitor?.setChatContext?.(newChatId);
        window.agentContextManager?.reset?.();
        window.agentContextManager?.setChatContext?.(newChatId);
        updateHistoryUI();
        refreshSendButtonState();
    }

    /**
     * 删除选中的聊天
     */
    function deleteSelectedChats() {
        document.querySelectorAll('.history-checkbox:checked').forEach(checkbox => {
            const chatId = checkbox.getAttribute('data-id');
            if (chatId) selectedChatIds.add(chatId);
        });

        const chatIds = Array.from(selectedChatIds);
        if (chatIds.length === 0) return;
        chatIds.forEach(chatId => {
            const order = runningRunOrderByChat.get(chatId) || [];
            order
                .map(messageId => getActiveRun(chatId, messageId))
                .filter(Boolean)
                .forEach(abortActiveRun);
        });
        getDurableStore()?.removeForChats?.(chatIds);
        const currentDeleted = window.historyManager.deleteChats(chatIds);
        selectedChatIds.clear();

        if (currentDeleted) {
            const history = window.historyManager.getChatHistory();
            const sorted = window.historyManager.getSortedHistory(history);
            if (sorted.length > 0) {
                loadChat(sorted[0].id);
            } else {
                window.chatUI.clearMessages();
                updateHistoryUI();
            }
        } else {
            updateHistoryUI();
        }
        refreshSendButtonState();
    }

    /**
     * 搜索历史
     */
    function searchHistory(query) {
        if (!checkLogin()) {
            guestTemplateQuery = String(query || '').trim();
            renderGuestTemplateHistory();
            return;
        }
        const filtered = window.historyManager.searchHistory(query);
        const sorted = window.historyManager.getSortedHistory(filtered);
        window.chatUI.updateHistoryList(sorted, window.historyManager.getCurrentChatId(), selectHistoryChat, selectedChatIds, updateHistorySelection);
    }

    /**
     * 更新历史列表 UI
     */
    function updateHistoryUI() {
        if (!checkLogin()) {
            renderGuestTemplateHistory();
            return;
        }
        const history = window.historyManager.getChatHistory();
        pruneHistorySelection(history);
        const sorted = window.historyManager.getSortedHistory(history);
        window.chatUI.updateHistoryList(sorted, window.historyManager.getCurrentChatId(), selectHistoryChat, selectedChatIds, updateHistorySelection);
    }

    function updateHistorySelection(chatId, checked) {
        if (!chatId) return;
        if (checked) {
            selectedChatIds.add(chatId);
        } else {
            selectedChatIds.delete(chatId);
        }
    }

    function selectAllVisibleHistory() {
        const checkboxes = document.querySelectorAll('#chat-history-list .history-checkbox');
        checkboxes.forEach(checkbox => {
            const chatId = checkbox.getAttribute('data-id');
            if (!chatId) return;
            checkbox.checked = true;
            selectedChatIds.add(chatId);
        });
    }

    function pruneHistorySelection(history) {
        selectedChatIds.forEach(chatId => {
            if (!history[chatId]) selectedChatIds.delete(chatId);
        });
    }

    function exportSelectedChats() {
        document.querySelectorAll('#chat-history-list .history-checkbox:checked').forEach(checkbox => {
            const chatId = checkbox.getAttribute('data-id');
            if (chatId) selectedChatIds.add(chatId);
        });

        const history = window.historyManager.getChatHistory();
        pruneHistorySelection(history);

        let chatIds = Array.from(selectedChatIds).filter(id => history[id]);
        const currentId = window.historyManager.getCurrentChatId();
        if (chatIds.length === 0 && currentId && history[currentId]) {
            chatIds = [currentId];
        }
        if (chatIds.length === 0) {
            alert('没有可导出的聊天记录');
            return;
        }

        const sortedChats = window.historyManager
            .getSortedHistory(history)
            .filter(chat => chatIds.includes(chat.id));

        const exportedAt = new Date().toLocaleString('zh-CN', {
            timeZone: 'Asia/Shanghai',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });

        const content = [
            'PzM Agent 聊天导出',
            `导出时间: ${exportedAt}`,
            `会话数量: ${sortedChats.length}`,
            '',
            sortedChats.map(formatChatForExport).join('\n\n' + '='.repeat(72) + '\n\n')
        ].join('\n');

        const blob = new Blob(['\ufeff' + content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `PzM-chat-export-${formatExportDate(new Date())}.txt`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
    }

    function formatChatForExport(chat) {
        const debugExport = shouldExportDebugInternals();
        const lines = [
            `会话标题: ${chat.title || '未命名会话'}`,
            `会话 ID: ${chat.id}`,
            `更新时间: ${new Date(chat.timestamp || Date.now()).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`,
            '',
            '消息记录:',
            ''
        ];

        const messages = Array.isArray(chat.messages) ? chat.messages : [];
        if (!messages.length) {
            lines.push('(空会话)');
            return lines.join('\n');
        }

        messages.forEach((msg, index) => {
            lines.push(`--- ${index + 1}. ${formatRole(msg.role)} ---`);
            lines.push(formatMessageContentForExport(msg.content, msg));

            if (msg.status && msg.status !== 'completed') {
                lines.push('', '[状态]');
                lines.push(String(msg.status));
            }
            if (msg.error_message) {
                lines.push('', '[错误]');
                lines.push(String(msg.error_message));
            }
            if (msg.durable_run_id) {
                lines.push('', '[Durable Run]');
                lines.push(String(msg.durable_run_id));
            }

            if (Array.isArray(msg.attachments) && msg.attachments.length) {
                lines.push('', '[附件]');
                msg.attachments.forEach(file => {
                    lines.push(`- ${file.path || file.name || 'attachment'} | ${file.kind || 'file'} | ${formatBytes(file.size || 0)} | ${file.type || 'unknown'}`);
                });
            }

            if (debugExport && (msg.reasoning_content || msg.reasoning)) {
                lines.push('', '[思维链]');
                lines.push(String(msg.reasoning_content || msg.reasoning));
            }

            if (debugExport && Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
                lines.push('', '[工具调用]');
                msg.tool_calls.forEach((toolCall, toolIndex) => {
                    lines.push(formatToolCallForExport(toolCall, toolIndex));
                });
            }

            const agentRunForExport = resolveAgentRunForMessage(msg);
            if (agentRunForExport) {
                lines.push('', '[Agent Run 状态]');
                lines.push(formatAgentRunForExport(agentRunForExport));
            }

            if (Array.isArray(msg.images) && msg.images.length) {
                lines.push('', '[生成图片]');
                msg.images.forEach((image, imageIndex) => {
                    const url = String(image.url || '');
                    const outputUrl = url.startsWith('data:') ? `[base64 image omitted, ${url.length} chars]` : url;
                    lines.push(`${imageIndex + 1}. ${outputUrl}`);
                    if (image.revisedPrompt) lines.push(`   revisedPrompt: ${image.revisedPrompt}`);
                });
            }

            if (Array.isArray(msg.videos) && msg.videos.length) {
                lines.push('', '[生成视频]');
                msg.videos.forEach((video, videoIndex) => {
                    lines.push(`${videoIndex + 1}. ${String(video.url || '')}`);
                });
            }

            lines.push('');
        });

        return lines.join('\n');
    }

    function shouldExportDebugInternals() {
        try {
            return localStorage.getItem('PZM_EXPORT_DEBUG') === '1';
        } catch (e) {
            return false;
        }
    }

    function formatRole(role) {
        const map = {
            user: '用户',
            assistant: '助手',
            system: '系统',
            tool: '工具'
        };
        return map[role] || role || '未知';
    }

    function formatMessageContentForExport(content, message = null) {
        let text;
        if (Array.isArray(content)) {
            text = content.map(part => {
                if (part?.type === 'text') return part.text || '';
                if (part?.type === 'image_url') return `[image_url] ${part.image_url?.url || ''}`;
                return JSON.stringify(part, null, 2);
            }).join('\n');
        } else if (content == null || content === '') {
            text = '(空内容)';
        } else {
            text = String(content);
        }
        if (message?.role === 'assistant') {
            return normalizeExportFinalAnswerText(normalizeExportSourceSections(text));
        }
        return text;
    }

    function normalizeExportFinalAnswerText(text) {
        return String(text || '')
            .split('\n')
            .map(line => normalizeExportSummaryHeadingLine(line))
            .join('\n');
    }

    function normalizeExportSummaryHeadingLine(line) {
        const raw = String(line || '');
        if (!/一句话/.test(raw)) return raw;
        const heading = raw.match(/^(\s{0,3}#{1,6}\s+).*一句话.*$/u);
        if (heading) return `${heading[1]}总结`;
        const trimmed = raw.trim();
        if (/^\d+[.)、]\s+/.test(trimmed)) return raw;
        const labelish = /^(\*\*)?[^:：\n]{0,28}一句话[^:：\n]{0,28}(\*\*)?\s*[:：]/u.test(trimmed)
            || /^(\*\*)?[^:：\n]{0,28}一句话[^:：\n]{0,28}(\*\*)?$/u.test(trimmed)
            || /^[\-*+> ]{0,4}[^:：\n]{0,16}一句话[^:：\n]{0,16}\s*[:：]/u.test(trimmed);
        if (!labelish) return raw;
        const boldLabel = raw.match(/^(\s*(?:[-*+]\s+|>\s*)?)(\*\*)?[^:：\n]{0,40}一句话[^:：\n]{0,40}([:：])(\*\*)?\s*(.*)$/u);
        if (boldLabel) {
            const marker = boldLabel[2] || boldLabel[4] ? '**' : '';
            const suffix = boldLabel[5] ? ` ${boldLabel[5].replace(/^\*\*\s*/, '').trim()}` : '';
            return `${boldLabel[1] || ''}${marker}总结${boldLabel[3]}${marker}${suffix}`.trimEnd();
        }
        const plainLabel = raw.match(/^(\s*(?:[-*+]\s+|>\s*)?)(\*\*)?[^:：\n]{0,40}一句话[^:：\n]{0,40}(\*\*)?\s*$/u);
        if (plainLabel) {
            const marker = plainLabel[2] || plainLabel[3] ? '**' : '';
            return `${plainLabel[1] || ''}${marker}总结${marker}`.trimEnd();
        }
        return raw;
    }

    function normalizeExportSourceSections(text) {
        const value = String(text || '').trimEnd();
        const matches = Array.from(value.matchAll(exportSourceHeadingPattern()));
        if (matches.length < 2) return value;

        const last = matches[matches.length - 1];
        const headingStart = last.index + (last[1] ? last[1].length : 0);
        const before = stripTrailingExportSourceSections(value.slice(0, headingStart));
        const finalSourceBlock = value.slice(headingStart).trimStart();
        return [before, finalSourceBlock].filter(Boolean).join('\n\n').trimEnd();
    }

    function exportSourceHeadingPattern() {
        return /(^|\n)\s*(?:#{1,6}\s*)?(?:\*\*)?\s*(来源|参考|Sources|References)\s*(?:\*\*)?\s*[:：]?\s*(?:\*\*)?\s*(?=\n|$)/gi;
    }

    function matchExportSourceHeadingAtStart(value) {
        return String(value || '').match(/^\s*(?:#{1,6}\s*)?(?:\*\*)?\s*(来源|参考|Sources|References)\s*(?:\*\*)?\s*[:：]?\s*(?:\*\*)?\s*/i);
    }

    function stripTrailingExportSourceSections(value) {
        let body = String(value || '').trimEnd();
        while (body) {
            const matches = Array.from(body.matchAll(exportSourceHeadingPattern()));
            if (!matches.length) return body;
            const match = matches[matches.length - 1];
            const headingStart = match.index + (match[1] ? match[1].length : 0);
            const trailing = body.slice(headingStart);
            if (!looksLikeExportSourceSection(trailing)) return body;
            body = body.slice(0, headingStart).trimEnd();
        }
        return body;
    }

    function looksLikeExportSourceSection(value) {
        const heading = matchExportSourceHeadingAtStart(value);
        const body = heading ? String(value || '').slice(heading[0].length).trim() : String(value || '').trim();
        if (!body) return true;
        const sourceLikeLines = body
            .split('\n')
            .map(line => line.trim())
            .filter(Boolean)
            .filter(line => /\[\d+\]|https?:\/\/|agentearth\.ai|[\u2014-]{2,}/i.test(line));
        return sourceLikeLines.length >= 2 || /https?:\/\/|\[\d+\]/.test(body);
    }

    function formatToolCallForExport(toolCall, index) {
        const fn = toolCall.function || {};
        const lines = [
            `${index + 1}. id: ${toolCall.id || ''}`,
            `   name: ${fn.name || ''}`
        ];
        if (fn.arguments) {
            lines.push('   arguments:');
            lines.push(indentText(formatJsonLike(fn.arguments), '     '));
        }
        return lines.join('\n');
    }

    function formatAgentRunForExport(run) {
        const lines = [
            `contract_version: ${run.contract_version || 'agent-contract-v1'}`,
            `runId: ${run.runId || ''}`,
            `mode: ${run.mode || ''}`,
            `researchProfile: ${run.researchProfile || ''}`,
            `agentEarthTargetCalls: ${run.agentEarthTargetCalls || 0}`,
            `maxIterations: ${run.maxIterations ?? ''}`
        ];
        if (Array.isArray(run.selectedTools) && run.selectedTools.length) {
            lines.push(`selectedTools: ${run.selectedTools.join(', ')}`);
        }
        if (Array.isArray(run.tool_contracts) && run.tool_contracts.length) {
            lines.push('tool_contracts:');
            lines.push(indentText(JSON.stringify(run.tool_contracts, null, 2), '  '));
        }
        if (run.collaboration) {
            lines.push('collaboration:');
            lines.push(indentText(JSON.stringify(run.collaboration, null, 2), '  '));
        }
        if (Array.isArray(run.events) && run.events.length) {
            const exportableEvents = run.events.filter(event => event?.type !== 'model.delta').slice(0, 3000);
            lines.push('events:');
            lines.push(indentText(JSON.stringify(exportableEvents, null, 2), '  '));
        }
        if (run.metrics) {
            lines.push('metrics:');
            lines.push(indentText(JSON.stringify(run.metrics, null, 2), '  '));
        }
        if (run.context_pack_summary) {
            lines.push('context_pack_summary:');
            lines.push(indentText(JSON.stringify(run.context_pack_summary, null, 2), '  '));
        }
        if (Array.isArray(run.warnings) && run.warnings.length) {
            lines.push('warnings:');
            run.warnings.forEach(warning => {
                lines.push(`  - ${warning}`);
            });
        }
        if (run.citation_verification) {
            lines.push('citation_verification:');
            lines.push(indentText(JSON.stringify(run.citation_verification, null, 2), '  '));
        }
        if (Array.isArray(run.evidence_ledger) && run.evidence_ledger.length) {
            lines.push('evidence_ledger:');
            lines.push(indentText(JSON.stringify(run.evidence_ledger, null, 2), '  '));
        }
        if (Array.isArray(run.tool_results) && run.tool_results.length) {
            lines.push('tool_results:');
            lines.push(indentText(JSON.stringify(run.tool_results, null, 2), '  '));
        }
        if (Array.isArray(run.stages) && run.stages.length) {
            lines.push('stages:');
            run.stages.forEach(stage => {
                lines.push(`  - ${stage.id || stage.label || ''} | ${stage.state || ''} | ${stage.note || ''}`);
            });
        }
        if (Array.isArray(run.traces) && run.traces.length) {
            lines.push('traces:');
            run.traces.forEach(trace => {
                lines.push(`  - [${trace.stage || ''}] ${trace.message || ''}`);
            });
        }
        return lines.join('\n');
    }

    function formatJsonLike(value) {
        try {
            return JSON.stringify(JSON.parse(value), null, 2);
        } catch (e) {
            return String(value);
        }
    }

    function indentText(text, prefix) {
        return String(text).split('\n').map(line => prefix + line).join('\n');
    }

    function formatExportDate(date) {
        const pad = value => String(value).padStart(2, '0');
        return [
            date.getFullYear(),
            pad(date.getMonth() + 1),
            pad(date.getDate())
        ].join('') + '-' + [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join('');
    }

    async function importChatHistoryFiles(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;

        const importedChats = [];
        const errors = [];
        for (const file of files) {
            try {
                const text = await file.text();
                const chats = parseChatExportText(text);
                if (!chats.length) {
                    errors.push(`${file.name}: 未识别到聊天记录`);
                    continue;
                }
                importedChats.push(...chats);
            } catch (error) {
                errors.push(`${file.name}: ${error.message}`);
            }
        }

        if (!importedChats.length) {
            alert(errors.length ? `导入失败：\n${errors.join('\n')}` : '没有可导入的聊天记录');
            return;
        }

        const importedIds = window.historyManager.importChats(importedChats);
        selectedChatIds.clear();
        updateHistoryUI();
        loadChat(importedIds[0]);
        setAttachmentStatus(`已导入 ${importedIds.length} 个聊天`);
        if (errors.length) {
            alert(`已导入 ${importedIds.length} 个聊天，部分文件失败：\n${errors.join('\n')}`);
        }
    }

    function parseChatExportText(rawText) {
        const text = String(rawText || '').replace(/^\ufeff/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        if (!text.includes('PzM Agent 聊天导出') && !text.includes('会话标题:')) {
            throw new Error('不是 PzM Agent 聊天导出文件');
        }

        const body = text.replace(/^PzM Agent 聊天导出[\s\S]*?(?=会话标题:)/, '');
        return body
            .split(/\n={20,}\n/g)
            .map(section => section.trim())
            .filter(Boolean)
            .map(parseExportedChatSection)
            .filter(chat => chat.messages.length > 0);
    }

    async function loadAgentTemplateChats() {
        if (guestTemplatesLoaded) return guestTemplates;
        if (guestTemplatesPromise) return guestTemplatesPromise;
        guestTemplatesPromise = (async () => {
            const loaded = [];
            for (const file of AGENT_TEMPLATE_FILES) {
                try {
                    const response = await fetch(`${file}?v=${AGENT_TEMPLATE_ASSET_VERSION}`);
                    if (!response.ok) continue;
                    const text = await response.text();
                    const chat = parseChatExportText(text)[0];
                    if (!chat?.messages?.length) continue;
                    loaded.push({
                        ...chat,
                        id: `guest_template_${loaded.length + 1}`,
                        template: true
                    });
                } catch (error) {
                    console.warn('Failed to load Agent template chat.', file, error);
                }
            }
            guestTemplates = loaded.sort((a, b) =>
                (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
            guestTemplatesLoaded = true;
            return guestTemplates;
        })().finally(() => {
            guestTemplatesPromise = null;
        });
        return guestTemplatesPromise;
    }

    // 清理旧版本写入本地存储的三条摘要占位示例会话，完整示例会话改为直接从 txt 模板读取。
    function cleanupLegacyGuestSampleChats() {
        try {
            const raw = localStorage.getItem('chatHistory::guest');
            if (!raw) return;
            const history = JSON.parse(raw) || {};
            let changed = false;
            ['chat_1793572316416', 'chat_1794001883355', 'chat_1793628927407'].forEach(id => {
                if (Object.prototype.hasOwnProperty.call(history, id)) {
                    delete history[id];
                    changed = true;
                }
            });
            if (changed) localStorage.setItem('chatHistory::guest', JSON.stringify(history));
        } catch (error) {
            // 本地历史损坏时保持原状。
        }
    }

    function getFilteredGuestTemplates() {
        const query = guestTemplateQuery.trim().toLowerCase();
        if (!query) return guestTemplates;
        return guestTemplates.filter(chat => {
            const title = String(chat.title || '').toLowerCase();
            if (title.includes(query)) return true;
            return (chat.messages || []).some(message => {
                const content = typeof message?.content === 'string' ? message.content : '';
                return content.toLowerCase().includes(query);
            });
        });
    }

    function renderGuestTemplateHistory() {
        const historyList = document.getElementById('chat-history-list');
        if (!historyList) return;
        historyList.innerHTML = '';
        const items = getFilteredGuestTemplates();
        items.forEach(chat => {
            const item = document.createElement('div');
            item.className = 'history-item';
            if (chat.id === activeTemplateId) item.classList.add('active');
            const title = document.createElement('div');
            title.className = 'history-title';
            title.textContent = chat.title || '示例会话';
            const time = document.createElement('div');
            time.className = 'history-time';
            time.textContent = window.historyManager.formatDate(chat.timestamp);
            item.appendChild(title);
            item.appendChild(time);
            item.addEventListener('click', () => loadTemplateChat(chat));
            historyList.appendChild(item);
        });
    }

    function loadTemplateChat(chat) {
        if (!chat?.messages?.length) return;
        if (checkLogin()) return;
        activeTemplateId = chat.id;
        window.chatUI.init();
        const container = document.getElementById('chat-messages');
        if (!container) return;
        container.innerHTML = '';
        chat.messages.forEach(msg => {
            if (msg.role === 'tool' || msg.role === 'system') return;
            try {
                window.chatUI.displayMessageFromHistory(msg);
            } catch (error) {
                console.warn('Failed to render template message:', error, msg);
            }
        });
        container.scrollTop = 0;
        renderGuestTemplateHistory();
        // 移动端关闭侧边栏；把「历史面板 / 首页」这一层换成「会话」层，返回键回到欢迎面板。
        if (isAgentMobileLayout()) {
            if (getAgentNavLayer() === 'panel') replaceAgentNavLayer('chat');
            else if (!getAgentNavLayer()) pushAgentNavLayer('chat');
            hideAgentHistoryPanel();
        }
        refreshSendButtonState();
    }

    function parseExportedChatSection(section) {
        const title = matchLine(section, /^会话标题:\s*(.*)$/m) || '导入会话';
        const originalId = matchLine(section, /^会话 ID:\s*(.*)$/m) || '';
        const updatedAt = matchLine(section, /^更新时间:\s*(.*)$/m);
        const timestamp = parseExportTimestamp(updatedAt);
        const messagesStart = section.search(/^消息记录:\s*$/m);
        const messageText = messagesStart >= 0
            ? section.slice(messagesStart).replace(/^消息记录:\s*\n?/m, '')
            : section;

        return {
            id: originalId,
            title,
            timestamp,
            messages: parseExportedMessages(messageText)
        };
    }

    function parseExportedMessages(messageText) {
        const messages = [];
        const markerPattern = /^---\s+\d+\.\s+(.+?)\s+---\s*$/gm;
        const markers = [];
        let match;
        while ((match = markerPattern.exec(messageText)) !== null) {
            markers.push({
                roleLabel: match[1],
                start: match.index,
                contentStart: markerPattern.lastIndex
            });
        }

        markers.forEach((marker, index) => {
            const end = markers[index + 1]?.start ?? messageText.length;
            const block = messageText.slice(marker.contentStart, end).trim();
            const message = parseExportedMessageBlock(marker.roleLabel, block);
            if (message) messages.push(message);
        });
        return messages;
    }

    function parseExportedMessageBlock(roleLabel, block) {
        const role = parseExportRole(roleLabel);
        const sections = splitExportMessageSections(block);
        const content = normalizeImportedContent(sections.content);
        const message = { role, content };

        if (sections['附件']) {
            message.attachments = parseImportedAttachments(sections['附件']);
        }
        if (sections['思维链']) {
            message.reasoning_content = sections['思维链'].trim();
        }
        if (sections['工具调用']) {
            message.tool_calls = parseImportedToolCalls(sections['工具调用']);
        }
        if (sections['Agent Run 状态']) {
            const agentRun = parseImportedAgentRun(sections['Agent Run 状态']);
            if (agentRun) {
                message.agent_run = agentRun;
                message.agent_run_id = agentRun.runId || null;
            }
        }
        if (sections['生成图片']) {
            message.images = parseImportedImages(sections['生成图片']);
        }
        if (sections['生成视频']) {
            message.videos = parseImportedVideos(sections['生成视频']);
        }
        if (sections['状态']) {
            message.status = sections['状态'].trim() || undefined;
        }
        if (sections['错误']) {
            message.error_message = sections['错误'].trim();
        }
        if (sections['Durable Run']) {
            message.durable_run_id = sections['Durable Run'].trim();
        }
        return message;
    }

    function splitExportMessageSections(block) {
        const labels = new Set(['附件', '思维链', '工具调用', 'Agent Run 状态', '生成图片', '生成视频', '状态', '错误', 'Durable Run']);
        const sections = { content: [] };
        let current = 'content';

        String(block || '').split('\n').forEach(line => {
            const labelMatch = line.match(/^\[(.+)]\s*$/);
            if (labelMatch && labels.has(labelMatch[1])) {
                current = labelMatch[1];
                sections[current] = [];
                return;
            }
            sections[current].push(line);
        });

        Object.keys(sections).forEach(key => {
            sections[key] = sections[key].join('\n').trim();
        });
        return sections;
    }

    function parseImportedAttachments(section) {
        return String(section || '').split('\n')
            .map(line => line.match(/^-\s*(.*?)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*(.*)$/))
            .filter(Boolean)
            .map(match => ({
                path: match[1].trim(),
                name: match[1].trim().split(/[\\/]/).pop(),
                kind: match[2].trim(),
                size: parseImportedSize(match[3]),
                type: match[4].trim()
            }));
    }

    function parseImportedToolCalls(section) {
        const chunks = String(section || '').split(/(?=^\d+\.\s+id:)/m).map(part => part.trim()).filter(Boolean);
        return chunks.map((chunk, index) => {
            const id = matchLine(chunk, /^\d+\.\s+id:\s*(.*)$/m) || `imported_tool_${index}`;
            const name = matchLine(chunk, /^\s*name:\s*(.*)$/m) || '';
            const argsMatch = chunk.match(/^\s*arguments:\s*\n([\s\S]*)$/m);
            const args = argsMatch ? argsMatch[1].replace(/^ {5}/gm, '').trim() : '';
            return {
                id,
                type: 'function',
                function: {
                    name,
                    arguments: args
                }
            };
        }).filter(toolCall => toolCall.function.name);
    }

    function parseImportedAgentRun(section) {
        const text = String(section || '').trim();
        if (!text) return null;
        const contractVersion = matchLine(text, /^contract_version:\s*(.*)$/m) || 'agent-contract-v1';
        const runId = matchLine(text, /^runId:\s*(.*)$/m);
        const mode = matchLine(text, /^mode:\s*(.*)$/m);
        const researchProfile = matchLine(text, /^researchProfile:\s*(.*)$/m);
        const agentEarthTargetCallsText = matchLine(text, /^agentEarthTargetCalls:\s*(.*)$/m);
        const maxIterationsText = matchLine(text, /^maxIterations:\s*(.*)$/m);
        const selectedToolsText = matchLine(text, /^selectedTools:\s*(.*)$/m);
        const toolContracts = parseIndentedJsonField(text, 'tool_contracts') || [];
        const events = parseIndentedJsonField(text, 'events') || [];
        const metrics = parseIndentedJsonField(text, 'metrics') || null;
        const contextPackSummary = parseIndentedJsonField(text, 'context_pack_summary') || null;
        const citationVerification = parseIndentedJsonField(text, 'citation_verification') || null;
        const collaboration = parseIndentedJsonField(text, 'collaboration') || null;
        const evidenceLedger = parseIndentedJsonField(text, 'evidence_ledger') || [];
        const toolResults = parseIndentedJsonField(text, 'tool_results') || [];
        const stages = parseImportedAgentRunStages(text);
        const traces = parseImportedAgentRunTraces(text);
        const warnings = parseIndentedListField(text, 'warnings');
        const restoredEvents = Array.isArray(events) ? events : [];
        if (!restoredEvents.length && citationVerification) {
            restoredEvents.push(createImportedAgentRunEvent(runId, 1, 'citation.verified', {
                citation_markers: [
                    ...(Array.isArray(citationVerification.matched) ? citationVerification.matched.map(item => item.marker) : []),
                    ...(Array.isArray(citationVerification.unmatched) ? citationVerification.unmatched.map(item => item.marker) : []),
                    ...(Array.isArray(citationVerification.weak) ? citationVerification.weak.map(item => item.marker) : [])
                ].filter(Boolean),
                matched: citationVerification.matched || [],
                unmatched: citationVerification.unmatched || [],
                weak: citationVerification.weak || [],
                imported: true
            }));
        }

        if (!runId && !mode && !metrics && !evidenceLedger.length && !toolResults.length) {
            return null;
        }

        const maxIterations = Number(maxIterationsText);
        const agentEarthTargetCalls = Number(agentEarthTargetCallsText);
        return {
            contract_version: contractVersion,
            runId,
            mode,
            researchProfile,
            selectedTools: selectedToolsText
                ? selectedToolsText.split(',').map(item => item.trim()).filter(Boolean)
                : [],
            agentEarthTargetCalls: Number.isFinite(agentEarthTargetCalls) ? agentEarthTargetCalls : 0,
            maxIterations: Number.isFinite(maxIterations) ? maxIterations : '',
            stages,
            traces,
            context_pack_summary: contextPackSummary,
            tool_contracts: Array.isArray(toolContracts) ? toolContracts : [],
            events: restoredEvents,
            metrics,
            warnings,
            tool_results: Array.isArray(toolResults) ? toolResults : [],
            evidence_ledger: Array.isArray(evidenceLedger) ? evidenceLedger : [],
            citation_verification: citationVerification,
            collaboration,
            artifacts: []
        };
    }

    function createImportedAgentRunEvent(runId, seq, type, payload) {
        return {
            id: `evt-imported-${Date.now().toString(36)}-${seq}`,
            contract_version: 'agent-contract-v1',
            runId: runId || '',
            seq,
            type,
            ts: new Date().toISOString(),
            stage: 'synthesize',
            payload: payload || {},
            visibility: 'history'
        };
    }

    function parseIndentedJsonField(section, label) {
        const block = extractIndentedField(section, label);
        if (!block) return null;
        try {
            return JSON.parse(block);
        } catch (e) {
            console.warn(`AgentRun import skipped invalid JSON field ${label}:`, e);
            return null;
        }
    }

    function parseIndentedListField(section, label) {
        const block = extractIndentedField(section, label);
        if (!block) return [];
        return block.split('\n')
            .map(line => line.replace(/^-\s*/, '').trim())
            .filter(Boolean);
    }

    function extractIndentedField(section, label) {
        const lines = String(section || '').split('\n');
        const start = lines.findIndex(line => line.trim() === `${label}:`);
        if (start < 0) return '';
        const block = [];
        for (let i = start + 1; i < lines.length; i++) {
            const line = lines[i];
            if (line.startsWith('  ')) {
                block.push(line.replace(/^ {2}/, ''));
                continue;
            }
            if (!line.trim()) {
                if (block.length) block.push('');
                continue;
            }
            break;
        }
        return block.join('\n').trim();
    }

    function parseImportedAgentRunStages(section) {
        const block = extractIndentedField(section, 'stages');
        if (!block) return [];
        return block.split('\n')
            .map(line => line.replace(/^-\s*/, '').trim())
            .filter(Boolean)
            .map(line => {
                const parts = line.split('|').map(part => part.trim());
                return {
                    id: parts[0] || '',
                    label: parts[0] || '',
                    state: parts[1] || 'done',
                    note: parts.slice(2).join(' | ')
                };
            });
    }

    function parseImportedAgentRunTraces(section) {
        const block = extractIndentedField(section, 'traces');
        if (!block) return [];
        return block.split('\n')
            .map(line => line.replace(/^-\s*/, '').trim())
            .filter(Boolean)
            .map(line => {
                const match = line.match(/^\[(.*?)]\s*(.*)$/);
                return match
                    ? { stage: match[1], message: match[2] || '' }
                    : { stage: '', message: line };
            });
    }

    function parseImportedImages(section) {
        return String(section || '').split('\n')
            .map(line => line.match(/^\d+\.\s+(.*)$/))
            .filter(Boolean)
            .map(match => ({ url: match[1].trim(), mimeType: 'image' }))
            .filter(image => image.url && !image.url.startsWith('[base64 image omitted'));
    }

    function parseImportedVideos(section) {
        return String(section || '').split('\n')
            .map(line => line.match(/^\d+\.\s+(.*)$/))
            .filter(Boolean)
            .map(match => ({ url: match[1].trim(), mimeType: 'video/mp4' }))
            .filter(video => video.url && !video.url.startsWith('[base64 video omitted'));
    }

    function parseExportRole(label) {
        const normalized = String(label || '').trim();
        const map = {
            '用户': 'user',
            '助手': 'assistant',
            '系统': 'system',
            '工具': 'tool'
        };
        return map[normalized] || normalized.toLowerCase() || 'assistant';
    }

    function normalizeImportedContent(content) {
        const text = String(content || '').trim();
        return text === '(空内容)' ? '' : text;
    }

    function parseExportTimestamp(value) {
        const parsed = Date.parse(String(value || '').trim());
        return Number.isNaN(parsed) ? Date.now() : parsed;
    }

    function parseImportedSize(value) {
        const text = String(value || '').trim();
        const match = text.match(/^([\d.]+)\s*(B|KB|MB)$/i);
        if (!match) return 0;
        const number = Number(match[1]);
        const unit = match[2].toUpperCase();
        if (unit === 'MB') return Math.round(number * 1024 * 1024);
        if (unit === 'KB') return Math.round(number * 1024);
        return Math.round(number);
    }

    function matchLine(text, pattern) {
        const match = String(text || '').match(pattern);
        return match ? match[1].trim() : '';
    }

    /**
     * 处理按键事件
     */
    function handleKeyPress(event) {
        if (event.key !== 'Enter') return;
        if (event.isComposing || event.keyCode === 229) return;
        if (!(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        sendMessage();
    }

    /**
     * 输入框随内容逐行向上增高，顶部最高与“视频创作”按钮对齐。
     * 输入区固定在视口底部，所以增高只发生在上方；到达按钮顶部后改为内部滚动。
     */
    function resizeChatInput() {
        const input = document.getElementById('user-input');
        const anchor = document.getElementById('video-mode-toggle');
        if (!input || !anchor || input.offsetParent === null) return;

        // 输入框是 flex 列的子项；固定 flex-basis 会让 height 失效，这里显式改为内容高度。
        input.style.setProperty('flex', '0 0 auto', 'important');
        const minHeight = parseFloat(window.getComputedStyle(input).minHeight) || 0;
        // 先用 !important 的行内高度归零，覆盖可能存在的固定高度样式，量出内容真实高度。
        input.style.setProperty('height', 'auto', 'important');
        input.style.setProperty('max-height', 'none', 'important');
        const borderHeight = input.offsetHeight - input.clientHeight;
        const contentHeight = input.scrollHeight + borderHeight;
        const inputBottom = input.getBoundingClientRect().bottom;
        const anchorTop = anchor.getBoundingClientRect().top;
        if (!inputBottom || !anchorTop) return;

        const maxHeight = Math.max(minHeight, Math.round(inputBottom - anchorTop));
        const nextHeight = Math.min(Math.max(contentHeight, minHeight), maxHeight);
        input.style.setProperty('max-height', `${maxHeight}px`, 'important');
        input.style.setProperty('height', `${nextHeight}px`, 'important');
        input.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
    }

    function clearAgentVoiceTimer() {
        if (!agentVoiceInput.timer) return;
        clearTimeout(agentVoiceInput.timer);
        agentVoiceInput.timer = null;
    }

    function closeAgentVoiceHud() {
        if (!agentVoiceInput.hud) return;
        agentVoiceInput.hud.close();
        agentVoiceInput.hud = null;
    }

    function resetAgentVoiceInput(options) {
        const focus = !options || options.focus !== false;
        closeAgentVoiceHud();
        clearAgentVoiceTimer();
        clearTimeout(agentVoiceInput.maxTimer);
        agentVoiceInput.maxTimer = null;
        const input = document.getElementById('user-input');
        if (input) {
            input.readOnly = false;
            input.placeholder = agentVoiceInput.placeholder || '请输入你的问题...长按输入框可以语音转文字';
            if (focus) input.focus();
            else input.blur();
        }
        try {
            agentVoiceInput.client?.cancel();
        } catch (error) {
            // Ignore recorder shutdown errors.
        }
        agentVoiceInput.client = null;
        agentVoiceInput.active = false;
        agentVoiceInput.starting = false;
        agentVoiceInput.stopping = false;
        agentVoiceInput.pointerId = null;
        agentVoiceInput.releaseRequested = false;
        agentVoiceInput.pendingAction = null;
    }

    function cancelAgentVoiceInput() {
        const client = agentVoiceInput.client;
        closeAgentVoiceHud();
        clearTimeout(agentVoiceInput.maxTimer);
        agentVoiceInput.maxTimer = null;
        try {
            client?.cancel();
        } catch (error) {
            // Ignore recorder shutdown errors.
        }
        resetAgentVoiceInput({ focus: false });
    }

    function handleAgentVoiceAction(action) {
        if (action === 'cancel') {
            if (agentVoiceInput.starting) {
                agentVoiceInput.pendingAction = 'cancel';
                return;
            }
            if (agentVoiceInput.active || agentVoiceInput.client) cancelAgentVoiceInput();
            return;
        }
        if (agentVoiceInput.starting) {
            agentVoiceInput.pendingAction = 'edit';
            return;
        }
        if (agentVoiceInput.active && !agentVoiceInput.stopping) stopAgentVoiceInput();
    }

    function createAgentVoiceHud() {
        if (!window.PzMVoiceGesture) return null;
        return new window.PzMVoiceGesture({
            defaultAction: 'edit',
            defaultHint: '松手转文字',
            onAction: handleAgentVoiceAction,
            onCancel: () => {
                if (agentVoiceInput.starting) {
                    agentVoiceInput.pendingAction = 'cancel';
                    return;
                }
                if (agentVoiceInput.active || agentVoiceInput.client) cancelAgentVoiceInput();
            }
        });
    }

    async function beginAgentVoiceInput() {
        if (agentVoiceInput.active || agentVoiceInput.starting || agentVoiceInput.stopping) return;
        const input = document.getElementById('user-input');
        if (input && input.value.trim()) return;
        const VoiceInput = window.PzMVoiceInput;
        if (!VoiceInput) {
            setAttachmentStatus('语音输入组件未加载，请刷新页面重试');
            return;
        }
        const client = new VoiceInput();
        agentVoiceInput.client = client;
        agentVoiceInput.starting = true;
        agentVoiceInput.pendingAction = null;
        agentVoiceInput.initialText = input?.value.trim() || '';
        agentVoiceInput.placeholder = input?.placeholder || agentVoiceInput.placeholder;
        agentVoiceInput.hud = createAgentVoiceHud();
        const hasVoiceHud = Boolean(agentVoiceInput.hud);
        agentVoiceInput.hud?.prepare({
            pointerId: agentVoiceInput.pointerId,
            clientX: agentVoiceInput.holdStartX,
            clientY: agentVoiceInput.holdStartY
        });
        if (input) {
            input.readOnly = true;
            input.blur();
            input.placeholder = hasVoiceHud ? '' : '正在请求麦克风权限…';
        }
        setAttachmentStatus(hasVoiceHud ? '' : '正在请求麦克风权限…');
        try {
            await client.start();
            if (agentVoiceInput.client !== client) return;
            agentVoiceInput.starting = false;
            agentVoiceInput.active = true;
            if (input) input.placeholder = hasVoiceHud ? '' : '正在录音，松开结束并转文字';
            setAttachmentStatus(hasVoiceHud ? '' : '正在录音，松开输入框结束并转为文字');
            agentVoiceInput.hud?.begin(client.stream);
            if (agentVoiceInput.pendingAction) {
                const action = agentVoiceInput.pendingAction;
                agentVoiceInput.pendingAction = null;
                if (action === 'cancel') {
                    cancelAgentVoiceInput();
                } else {
                    stopAgentVoiceInput();
                }
                return;
            }
            if (agentVoiceInput.releaseRequested) {
                agentVoiceInput.releaseRequested = false;
                stopAgentVoiceInput();
                return;
            }
            agentVoiceInput.maxTimer = setTimeout(() => stopAgentVoiceInput(), 115000);
        } catch (error) {
            closeAgentVoiceHud();
            resetAgentVoiceInput();
            setAttachmentStatus(`录音启动失败：${error.message}`);
        }
    }

    async function stopAgentVoiceInput() {
        const client = agentVoiceInput.client;
        if (!client || agentVoiceInput.stopping) return;
        if (agentVoiceInput.starting) {
            agentVoiceInput.releaseRequested = true;
            return;
        }
        agentVoiceInput.hud?.transcribing();
        agentVoiceInput.stopping = true;
        const initialText = agentVoiceInput.initialText;
        const input = document.getElementById('user-input');
        const hasVoiceHud = Boolean(agentVoiceInput.hud);
        if (input) input.placeholder = hasVoiceHud ? '' : '正在识别…';
        setAttachmentStatus(hasVoiceHud ? '' : '正在识别语音…');
        try {
            const result = await client.stop();
            const text = String(result?.text || '').trim();
            resetAgentVoiceInput();
            if (!text) {
                setAttachmentStatus('没有识别到语音内容');
                return;
            }
            if (input) {
                input.value = initialText && text ? `${initialText} ${text}` : text;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.focus();
            }
            if (!checkLogin()) {
                setAttachmentStatus('语音已转为文字，发送前请先登录');
            } else {
                setAttachmentStatus('');
            }
        } catch (error) {
            resetAgentVoiceInput();
            setAttachmentStatus(`语音识别失败：${error.message}`);
        }
    }

    function setupAgentInputVoice(input) {
        if (!input || input.dataset.voiceBound) return;
        input.dataset.voiceBound = '1';
        input.title = '长按输入框语音输入';
        input.setAttribute('aria-label', '长按输入框语音输入');
        const releasePointer = pointerId => {
            try {
                input.releasePointerCapture?.(pointerId);
            } catch (error) {
                // Ignore pointer capture release failures.
            }
        };
        const clearHold = () => {
            if (agentVoiceInput.timer) {
                clearTimeout(agentVoiceInput.timer);
                agentVoiceInput.timer = null;
            }
            if (agentVoiceInput.pointerId !== null) {
                releasePointer(agentVoiceInput.pointerId);
                agentVoiceInput.pointerId = null;
            }
        };

        input.addEventListener('pointerdown', event => {
            if (event.button !== undefined && event.button !== 0) return;
            if (agentVoiceInput.active || agentVoiceInput.starting || agentVoiceInput.stopping) return;
            // 输入框已有文字时不激活语音，保留正常的光标定位、选词和右键行为。
            if (input.value.trim()) return;
            clearHold();
            agentVoiceInput.pointerId = event.pointerId;
            agentVoiceInput.holdStartX = event.clientX;
            agentVoiceInput.holdStartY = event.clientY;
            agentVoiceInput.releaseRequested = false;
            agentVoiceInput.pendingAction = null;
            try {
                input.setPointerCapture?.(event.pointerId);
            } catch (error) {
                // Synthetic/expired pointer ids cannot be captured; recording still works.
            }
            agentVoiceInput.timer = setTimeout(() => {
                agentVoiceInput.timer = null;
                if (input.value.trim()) return;
                beginAgentVoiceInput();
            }, AGENT_VOICE_LONG_PRESS_MS);
        });

        // 上滑是语音手势，不取消长按；横向拖动（选词）或明显下滑才放弃。
        input.addEventListener('pointermove', event => {
            if (!agentVoiceInput.timer) return;
            const dx = event.clientX - agentVoiceInput.holdStartX;
            const dy = event.clientY - agentVoiceInput.holdStartY;
            if (dy > 28 || (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy))) clearHold();
        });

        input.addEventListener('pointerup', event => {
            if (agentVoiceInput.hud) return;
            clearHold();
            releasePointer(event.pointerId);
            if (agentVoiceInput.starting) {
                agentVoiceInput.releaseRequested = true;
                return;
            }
            if (agentVoiceInput.active) stopAgentVoiceInput();
        });

        input.addEventListener('pointercancel', event => {
            if (agentVoiceInput.hud) return;
            clearHold();
            releasePointer(event.pointerId);
            if (agentVoiceInput.active || agentVoiceInput.starting) {
                resetAgentVoiceInput({ focus: false });
                setAttachmentStatus('');
            }
        });

        input.addEventListener('contextmenu', event => {
            if (agentVoiceInput.timer || agentVoiceInput.active || agentVoiceInput.starting || agentVoiceInput.hud) {
                event.preventDefault();
            }
        });

        // 长按/录音期间禁止页面跟着手指滚动，否则浏览器会抛 pointercancel，
        // 表现为“上滑一点就取消录音并弹出键盘”。
        window.addEventListener('touchmove', event => {
            if (!(agentVoiceInput.timer || agentVoiceInput.active || agentVoiceInput.starting || agentVoiceInput.hud)) return;
            if (event.cancelable) event.preventDefault();
        }, { passive: false, capture: true });
    }

    /**
     * 绑定事件
     */

    /**
     * 绑定事件
     */
    function bindEvents() {
        if (eventsInitialized) return;

        // 发送按钮
        const sendButton = document.getElementById('send-message');
        if (sendButton) {
            sendButton.addEventListener('click', sendMessage);
        }

        // 输入框
        const inputElement = document.getElementById('user-input');
        if (inputElement) {
            inputElement.addEventListener('keydown', handleKeyPress);
            inputElement.addEventListener('input', () => {
                refreshSendButtonState();
                resizeChatInput();
            });
            setupAgentInputVoice(inputElement);
            resizeChatInput();
        }
        window.addEventListener('resize', resizeChatInput);

        bindAttachmentEvents();

        // 新建聊天
        const newChatButton = document.getElementById('new-chat');
        if (newChatButton) {
            newChatButton.addEventListener('click', () => newChat());
        }

        const selectAllButton = document.getElementById('select-all-history');
        if (selectAllButton) {
            selectAllButton.addEventListener('click', selectAllVisibleHistory);
        }

        const exportChatButton = document.getElementById('export-chat-history');
        if (exportChatButton) {
            exportChatButton.addEventListener('click', exportSelectedChats);
        }

        // 删除历史
        const deleteButton = document.getElementById('delete-history');
        if (deleteButton) {
            deleteButton.addEventListener('click', deleteSelectedChats);
        }

        const videoModeToggle = document.getElementById('video-mode-toggle');
        const imageModeToggle = document.getElementById('image-mode-toggle');
        if (videoModeToggle || imageModeToggle) {
            const inputActions = (videoModeToggle || imageModeToggle).closest('.input-actions');
            const syncModeControls = activeMode => {
                const videoEnabled = activeMode === 'video';
                const imageEnabled = activeMode === 'image';
                videoModeToggle?.classList.toggle('active', videoEnabled);
                imageModeToggle?.classList.toggle('active', imageEnabled);
                inputActions?.classList.toggle('image-mode-only', videoEnabled || imageEnabled);
                isToolEnabled = !videoEnabled && !imageEnabled;
                isDeepThinkEnabled = !videoEnabled && !imageEnabled;
                if (inputElement) {
                    if (videoEnabled) {
                        if (!inputElement.dataset.defaultPlaceholder) {
                            inputElement.dataset.defaultPlaceholder = inputElement.placeholder || '';
                        }
                        inputElement.placeholder = '描述你想创作的视频画面、动作与镜头...';
                    } else if (inputElement.dataset.defaultPlaceholder) {
                        inputElement.placeholder = inputElement.dataset.defaultPlaceholder;
                    }
                }
            };
            const initialMode = videoModeToggle?.classList.contains('active')
                ? 'video'
                : imageModeToggle?.classList.contains('active')
                    ? 'image'
                    : '';
            syncModeControls(initialMode);
            videoModeToggle?.addEventListener('click', () => {
                syncModeControls(videoModeToggle.classList.contains('active') ? '' : 'video');
            });
            imageModeToggle?.addEventListener('click', () => {
                syncModeControls(imageModeToggle.classList.contains('active') ? '' : 'image');
            });
        }

        // 搜索
        const searchInput = document.getElementById('history-search');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => searchHistory(e.target.value));
        }

        // 移动端侧边栏切换
        const sidebarToggle = document.getElementById('sidebar-toggle');
        if (sidebarToggle) {
            sidebarToggle.addEventListener('click', (e) => {
                e.stopPropagation();
                const sidebar = document.querySelector('.chat-sidebar');
                if (!sidebar) return;
                if (sidebar.classList.contains('active')) closeAgentHistoryPanel();
                else openAgentHistoryPanel();
            });
        }

        // 移动端新建聊天
        const newChatMobile = document.getElementById('new-chat-mobile');
        if (newChatMobile) {
            newChatMobile.addEventListener('click', () => {
                closeAgentHistoryPanel();
                newChat();
            });
        }

        // 点击外部关闭侧边栏
        document.addEventListener('click', (e) => {
            if (window.innerWidth <= 768) {
                const sidebar = document.querySelector('.chat-sidebar');
                const toggle = document.getElementById('sidebar-toggle');

                if (sidebar && sidebar.classList.contains('active')) {
                    if (!sidebar.contains(e.target) && (!toggle || !toggle.contains(e.target))) {
                        closeAgentHistoryPanel();
                    }
                }
            }
        });

        eventsInitialized = true;
    }

    const AGENT_HISTORY_SYNC_INTERVAL_MS = 5000;

    function getChatSyncSignature(chatId) {
        if (!chatId) return '';
        return window.historyManager.getMessages(chatId).map(message => [
            message?.message_id || message?.id || '',
            message?.updated_at || message?.created_at || '',
            String(message?.content || '').length,
            message?.status || ''
        ].join(':')).join('|');
    }

    function startAgentHistorySync() {
        if (agentHistorySyncTimer) return;
        agentHistorySyncTimer = setInterval(() => {
            if (document.hidden || !checkLogin()) return;
            const container = document.getElementById('damoxing-container');
            if (!container || container.style.display === 'none') return;
            syncAgentHistoryFromRemote();
        }, AGENT_HISTORY_SYNC_INTERVAL_MS);
    }

    /**
     * 退出网页/切到后台时把还没推送的历史（含删除结果）立即发出去。
     * 只处理已有待推送任务的场景，平时不额外发整包历史。
     */
    function bindHistoryFlushOnExit() {
        if (window.__agentHistoryExitFlushBound) return;
        window.__agentHistoryExitFlushBound = true;
        const flushPendingHistory = () => {
            try {
                if (!window.historyManager?.hasPendingBackendSync?.()) return;
                window.historyManager.flushBackendSync({ keepalive: true });
            } catch (error) {
                // 退出时的推送只做尽力而为；删除本身已在 deleteChats 中立即推送过。
            }
        };
        window.addEventListener('pagehide', flushPendingHistory);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) flushPendingHistory();
        });
    }

    async function syncAgentHistoryFromRemote() {
        if (!checkLogin()) return;
        if (agentHistorySyncPromise) return agentHistorySyncPromise;
        const syncScope = window.historyManager.getAccountScope();
        agentHistorySyncPromise = (async () => {
            const syncStartedAt = Date.now();
            const currentIdBefore = window.historyManager.getCurrentChatId();
            const signatureBefore = getChatSyncSignature(currentIdBefore);
            const result = await window.historyManager.syncFromBackend({ checkVersion: true });
            // 同步期间退出登录或切号：结果属于旧账号，直接丢弃，既不刷新列表也不打开会话。
            if (!checkLogin() || window.historyManager.getAccountScope() !== syncScope) return;
            if (!result?.remoteChanged) return;
            if (lastUserChatSelectionAt > syncStartedAt || (lastUserChatSelectionAt && Date.now() - lastUserChatSelectionAt < 5000)) {
                updateHistoryUI();
                return;
            }
            if (isEngineeringModeActive()) {
                updateHistoryUI();
                return;
            }
            const history = window.historyManager.getChatHistory();
            const currentId = window.historyManager.getCurrentChatId();
            updateHistoryUI();
            if (!currentId || !history[currentId]) {
                // 已经回到首页欢迎面板时，后台同步只更新历史列表，不再把某个会话顶上来。
                if (document.querySelector('#chat-messages .agent-welcome')) return;
                const latest = window.historyManager.getSortedHistory(history)[0];
                if (latest) loadChat(latest.id);
                else newChat();
                return;
            }
            if (getLatestActiveRunForChat(currentId)) return;
            if (currentId === currentIdBefore && getChatSyncSignature(currentId) === signatureBefore) return;
            const container = document.getElementById('damoxing-container');
            if (!container || container.style.display === 'none') return;
            const messages = document.getElementById('chat-messages');
            const previousScrollTop = messages ? messages.scrollTop : 0;
            const stickToBottom = messages
                ? messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80
                : false;
            loadChat(currentId);
            if (messages) {
                messages.scrollTop = stickToBottom ? messages.scrollHeight : previousScrollTop;
            }
        })().finally(() => {
            agentHistorySyncPromise = null;
        });
        return agentHistorySyncPromise;
    }

    function renderAgentHistoryFromLocal() {
        if (isEngineeringModeActive()) {
            updateHistoryUI();
            return;
        }
        // 只恢复历史列表并停留在欢迎面板，不自动打开会话；发送消息时会新建会话。
        window.historyManager.clearCurrentChatId?.();
        selectedChatIds.clear();
        window.chatUI.clearMessages();
        window.chatUI.syncWelcomeMode?.();
        updateHistoryUI();
        refreshSendButtonState();
    }

    async function refreshAgentForCurrentAccount() {
        if (!checkLogin()) {
            selectedChatIds.clear();
            guestTemplateQuery = '';
            cleanupLegacyGuestSampleChats();
            window.historyManager?.clearCurrentChatId?.();
            window.chatUI.clearMessages();
            window.chatUI.syncWelcomeMode?.();
            renderGuestTemplateHistory();
            refreshSendButtonState();
            updateAgentUsageBadge();
            loadAgentTemplateChats().then(() => {
                if (checkLogin()) return;
                renderGuestTemplateHistory();
                refreshSendButtonState();
            });
            return;
        }

        updateAgentUsageBadge();
        const accountScope = window.historyManager.getAccountScope();
        if (window.historyManager.hasLocalHistoryCache()) {
            // 本地有缓存：先立即渲染历史，远端同步放到后台，避免每次进入都等网络。
            renderAgentHistoryFromLocal();
            // checkpoint 恢复必须等远端历史同步之后再跑：本地缓存里的 running 消息
            // 可能已经过时（任务在别的页面/设备上跑完了）。先跑恢复会把占位文写成
            // 最新本地状态，合并时反而盖掉远端 completed 的视频/图片，并整包推回后端。
            Promise.resolve(syncAgentHistoryFromRemote())
                .finally(() => recoverDurableRunsIntoHistory())
                .catch(() => {});
            return;
        }

        // 本地没有缓存时不能先建空会话（可能把空历史推回后端），等本次同步结束后再渲染。
        window.chatUI.clearMessages();
        updateHistoryUI();
        const syncStartedAt = Date.now();
        try {
            await window.historyManager.syncFromBackend({ checkVersion: true });
        } catch (error) {
            console.warn('Failed to sync chat history from backend.', error);
        }
        // 等待期间退出登录/切号时不能继续渲染旧账号结果，否则会把历史写进当前状态。
        if (!checkLogin() || window.historyManager.getAccountScope() !== accountScope) return;
        updateAgentUsageBadge();
        if (lastUserChatSelectionAt > syncStartedAt || (lastUserChatSelectionAt && Date.now() - lastUserChatSelectionAt < 5000)) {
            updateHistoryUI();
            updateAgentUsageBadge();
            return;
        }
        renderAgentHistoryFromLocal();
        recoverDurableRunsIntoHistory();
        updateAgentUsageBadge();
    }

    /**
     * 初始化聊天功能
     */
    function initChatFunctions() {
        // 初始化 UI
        window.chatUI.init();
        const inlineLogin = document.querySelector('[data-agent-login]');
        if (inlineLogin && !inlineLogin.dataset.bound) {
            inlineLogin.dataset.bound = '1';
            inlineLogin.addEventListener('click', () => window.CipherAuth?.openModal?.());
        }
        updateAgentUsageBadge();
        // 先立即铺欢迎面板，不要等账号历史同步完成才把系统提示换掉。
        window.chatUI.clearMessages();
        window.chatUI.syncWelcomeMode?.();
        closeAgentSidebar();

        if (window.agentPluginPanel) {
            window.agentPluginPanel.init();
            const pluginBtn = document.getElementById('agent-plugin-btn');
            if (pluginBtn && !pluginBtn.dataset.pluginBound) {
                pluginBtn.dataset.pluginBound = '1';
                pluginBtn.addEventListener('click', () => window.agentPluginPanel.toggle());
            }
        }

        // 绑定事件
        bindEvents();

        if (!window.__agentAuthEventsBound) {
            window.__agentAuthEventsBound = true;
            window.addEventListener('cipher-login-success', () => {
                durableRecoveryInitialized = false;
                refreshAgentForCurrentAccount();
            });
            window.addEventListener('cipher-logout-success', () => {
                durableRecoveryInitialized = false;
                refreshAgentForCurrentAccount();
            });
            window.addEventListener('focus', () => {
                if (!checkLogin()) return;
                updateAgentUsageBadge();
                syncAgentHistoryFromRemote();
            });
            document.addEventListener('visibilitychange', () => {
                if (document.hidden || !checkLogin()) return;
                updateAgentUsageBadge();
                syncAgentHistoryFromRemote();
            });
        }

        // 登录后才能加载该账号的历史与 Agent
        startAgentHistorySync();
        bindHistoryFlushOnExit();
        refreshAgentForCurrentAccount();
    }

    /**
     * Agent 插件面：所有装卸都经内核校验（manifest + 约束硬拒载）。
     * 控制台可直接操作，后续设置面板复用同一组函数。
     */
    function createAgentPluginApi() {
        const kernel = window.agentPluginKernel || null;
        const skills = window.agentSkillRegistry || null;
        const harnesses = window.agentHarnessRegistry || null;
        const mcp = window.agentMcpClient || null;

        function mount(manifest) {
            if (!kernel) throw new Error('插件内核未加载');
            kernel.mount(manifest);
            return () => kernel.unmount(manifest.id);
        }

        function skillManifest(skill = {}) {
            return {
                id: `skill.${skill.id}`,
                kind: 'skill',
                name: skill.name || skill.id,
                source: 'runtime',
                placement: 'runtime',
                contracts: 'read-only',
                capabilities: [],
                prompt: Array.isArray(skill.prompt) ? skill.prompt : [],
                provides: { skills: [skill.id] },
                mount: ctx => ctx.skills.register(skill)
            };
        }

        function harnessManifest(harness = {}) {
            return {
                id: `harness.${harness.id}`,
                kind: 'harness',
                name: harness.name || harness.id,
                source: 'runtime',
                placement: 'runtime',
                contracts: 'read-only',
                capabilities: [],
                prompt: Array.isArray(harness.prompt) ? harness.prompt : [],
                provides: { harnesses: [harness.id] },
                mount: ctx => ctx.harnesses.register(harness)
            };
        }

        function mcpManifest(server) {
            return {
                id: `mcp.${server.id}`,
                kind: 'mcp',
                name: server.name,
                source: 'runtime',
                placement: 'runtime',
                contracts: 'read-only',
                capabilities: ['network'],
                provides: { tools: [] },
                mount: ctx => () => ctx.mcp.removeServer(server.id)
            };
        }

        return {
            kernel: {
                list: () => (kernel ? kernel.list() : []),
                validate: manifest => (kernel ? kernel.validate(manifest) : ['插件内核未加载']),
                mount,
                unmount: id => Boolean(kernel && kernel.unmount(id))
            },
            skills: {
                list: () => (skills ? skills.list() : []),
                register: skill => mount(skillManifest(skill)),
                unregister: id => Boolean(kernel && kernel.unmount(`skill.${id}`)) || Boolean(skills && skills.unregister(id)),
                activate: (message, mode = 'agent') => (skills ? skills.activate({ mode, text: String(message || '') }) : [])
            },
            harnesses: {
                list: () => (harnesses ? harnesses.list() : []),
                register: harness => mount(harnessManifest(harness)),
                unregister: id => Boolean(kernel && kernel.unmount(`harness.${id}`)) || Boolean(harnesses && harnesses.unregister(id)),
                current: () => (harnesses ? harnesses.resolve() : null),
                use: id => {
                    const next = String(id || '');
                    if (next && harnesses && !harnesses.has(next)) throw new Error(`未知 harness: ${next}`);
                    window.PZM_AGENT_HARNESS = next;
                    return harnesses ? harnesses.resolve() : null;
                }
            },
            mcp: {
                list: () => (mcp ? mcp.listServers() : []),
                add: async config => {
                    if (!mcp) throw new Error('MCP 客户端未加载');
                    const server = mcp.normalizeServer(config);
                    const dispose = mount(mcpManifest(server));
                    mcp.addServer(server);
                    try {
                        const tools = await mcp.connect(server.id);
                        return { server, tools: tools.map(tool => tool.name), dispose };
                    } catch (error) {
                        dispose();
                        throw error;
                    }
                },
                remove: id => {
                    const unmounted = Boolean(kernel && kernel.unmount(`mcp.${id}`));
                    if (unmounted) return true;
                    return Boolean(mcp && mcp.removeServer(id));
                },
                connect: async id => {
                    if (!mcp) throw new Error('MCP 客户端未加载');
                    const tools = await mcp.connect(id);
                    return tools.map(tool => tool.name);
                },
                connectAll: () => (mcp ? mcp.connectAll() : Promise.resolve([])),
                call: (serverId, toolName, args) => mcp.callTool(serverId, toolName, args || {})
            }
        };
    }

    // 导出全局函数
    window.initChatFunctions = initChatFunctions;
    window.bindChatEvents = bindEvents;
    window.PZMAgentPlugins = createAgentPluginApi();

    /**
     * 档位自检：只跑一次路由判定，不启动完整 Agent。
     * 控制台里 PZMAgentRoute.probe('问题') 看单条，PZMAgentRoute.probeAll() 把选题池一次跑完。
     */
    function createRouteProbe() {
        const probe = async text => {
            initClient();
            const runtime = agentRuntime;
            if (!runtime || typeof runtime.decideContract !== 'function') {
                throw new Error('Agent runtime 未就绪');
            }
            const contract = await runtime.decideContract(String(text || ''), {
                mode: 'agent',
                toolEnabled: true,
                client: createRunClient()
            });
            const routing = runtime.lastRouting || {};
            return {
                text: String(text || ''),
                tier: contract ? contract.tier : null,
                label: contract ? contract.tierLabel : null,
                minChars: contract ? contract.minChars : 0,
                panelSize: contract ? contract.panelSize : 0,
                source: routing.source || null,
                reason: routing.reason || '',
                dimensions: contract?.dimensions || []
            };
        };

        return {
            probe,
            async probeAll(list) {
                const pool = Array.isArray(list) && list.length
                    ? list
                    : ((typeof AGENT_WELCOME_GUIDES !== 'undefined' && AGENT_WELCOME_GUIDES) || []).map(item => item.prompt);
                const results = [];
                for (let i = 0; i < pool.length; i += 4) {
                    const batch = await Promise.all(pool.slice(i, i + 4).map(async text => {
                        try {
                            return await probe(text);
                        } catch (error) {
                            return { text, tier: 'error', reason: error?.message || String(error) };
                        }
                    }));
                    results.push(...batch);
                }
                const tally = results.reduce((acc, item) => {
                    acc[item.tier] = (acc[item.tier] || 0) + 1;
                    return acc;
                }, {});
                if (console.table) {
                    console.table(results.map(item => ({
                        问题: item.text.slice(0, 28),
                        档位: item.tier,
                        字数: item.minChars,
                        专家: item.panelSize,
                        来源: item.source,
                        原因: item.reason || ''
                    })));
                }
                console.log('档位分布：', tally);
                return results;
            }
        };
    }

    window.PZMAgentRoute = createRouteProbe();

    // DOM 加载完成后自动初始化（如果在大模型页面）
    document.addEventListener('DOMContentLoaded', function () {
        if (window.location.hash === '#damoxing') {
            initChatFunctions();
        }
    });
})();
