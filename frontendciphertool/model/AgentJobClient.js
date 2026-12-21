/**
 * AgentJobClient - 后台任务客户端。
 *
 * 目标：研报/深度研究、作图、视频创作在关闭网页后继续在服务端执行，重新进入网页时
 * 按任务状态恢复现场。实现方式是把长任务提交到 /api/agent-jobs，由后端任务目录记录
 * 状态，页面只负责轮询和渲染。
 *
 * 本文件不改 main.js / ChatUI.js，而是以补丁方式接入现有链路：
 *   - AgentRuntime.prototype.run：研究型 run（非 chat 档）改为提交后台任务；
 *   - DeepSeekClient.prototype.generateImage / generateVideo：改为提交后台任务；
 *   - ChatUI.prototype.displayMessageFromHistory：历史里仍在 running 的消息，
 *     如果对应后台任务，就恢复进度面板并继续轮询。
 *
 * 后端未部署或接口不可用时自动落回原来的前端执行路径（不会破坏现有功能），
 * 因此前端可以先上线、后端随后部署。
 */
(function () {
    'use strict';

    const STATE = {
        enabled: true,
        disabledReason: '',
        disabledUntil: 0,
        activeLoadedAt: 0,
        activePromise: null,
        jobsByMessage: new Map(),   // chatId::messageId -> job record
        monitors: new Map(),        // jobId -> monitor
        started: false
    };

    // 旧版本没有把交付文件写进历史的工程消息：每个页面会话按消息 id 只尝试修复一次。
    const engineeringRepairAttempts = new Set();
    let engineeringRepairIndexPromise = null;

    const POLL_INTERVAL_MS = 1500;
    const HIDDEN_POLL_INTERVAL_MS = 6000;
    const ACTIVE_REFRESH_MS = 4000;
    const RESUME_RETRY_MS = 5000;
    const RECOVERY_PLACEHOLDER_TEXT = '运行已恢复到本地检查点。可以继续此任务，系统会带上上次的 AgentRun 状态。';
    const ENGINEERING_PROCESSING_TEXT = '正在处理中，您可以随时退出且不影响当前任务';

    function keyOf(chatId, messageId) {
        return `${chatId || ''}::${messageId || ''}`;
    }

    function now() {
        return Date.now();
    }

    function apiBase() {
        try {
            const override = window.CIPHERTOOL_API_BASE || localStorage.getItem('CIPHERTOOL_API_BASE') || '';
            if (/^https?:\/\//i.test(override)) {
                return String(override).replace(/\/+$/, '');
            }
        } catch (error) {
            // ignore
        }
        return '';
    }

    function apiUrl(path) {
        return `${apiBase()}${path}`;
    }

    function resolveMediaUrl(url) {
        const value = String(url || '');
        if (!value.startsWith('/api/images/generated/')) return value;
        const base = apiBase();
        try {
            if (base && new URL(base).origin !== window.location.origin) return `${base}${value}`;
        } catch (error) {
            // 解析失败时保留相对 URL，同源部署仍可加载。
        }
        return value;
    }

    function normalizeJobImages(images) {
        return (Array.isArray(images) ? images : []).map(image => (
            image && image.url ? { ...image, url: resolveMediaUrl(image.url) } : image
        ));
    }

    function authHeaders() {
        try {
            const headers = window.CipherAuth?.getAuthHeaders?.() || {};
            return headers && typeof headers === 'object' ? headers : {};
        } catch (error) {
            return {};
        }
    }

    function isLoggedIn() {
        try {
            return Boolean(window.CipherAuth?.getUser?.()?.token);
        } catch (error) {
            return false;
        }
    }

    function currentChatId() {
        try {
            return window.historyManager?.getCurrentChatId?.() || '';
        } catch (error) {
            return '';
        }
    }

    function runningAssistantMessage(chatId) {
        try {
            const messages = window.historyManager?.getMessages?.(chatId) || [];
            for (let index = messages.length - 1; index >= 0; index -= 1) {
                const message = messages[index];
                if (!message || message.role !== 'assistant') continue;
                if (message.status !== 'running') continue;
                const messageId = message.message_id || message.id;
                if (!messageId) continue;
                const known = STATE.jobsByMessage.get(keyOf(chatId, messageId));
                if (known && !isTerminal(known.view?.status)) continue;
                return { chatId, messageId, message };
            }
        } catch (error) {
            // ignore
        }
        return null;
    }

    function isTerminal(status) {
        return status === 'completed' || status === 'failed' || status === 'cancelled';
    }

    function isEngineeringMode() {
        try {
            if (typeof window.historyManager?.isEngineeringMode === 'function') {
                return Boolean(window.historyManager.isEngineeringMode());
            }
            return document.body.classList.contains('pzm-engineering-mode');
        } catch (error) {
            return false;
        }
    }

    function engineeringTaskType(text) {
        const value = String(text || '').toLowerCase();
        if (/ppt|幻灯片|演示文稿/.test(value)) return 'ppt';
        if (/word|docx|文档|报告/.test(value)) return 'docx';
        if (/excel|xlsx|表格|工作表/.test(value)) return 'xlsx';
        if (/pdf/.test(value)) return 'pdf';
        if (/代码|构建|程序|脚本|code|build|测试/.test(value)) return 'code';
        if (/网页|网站|html|web/.test(value)) return 'web';
        return 'auto';
    }

    function formatFileSize(size) {
        const value = Number(size) || 0;
        if (value < 1024) return `${value} B`;
        if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
        return `${(value / 1024 / 1024).toFixed(2)} MB`;
    }

    let engineeringToastTimer = 0;

    function showEngineeringToast(message) {
        if (!message) return;
        let toast = document.querySelector('.agent-engineering-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.className = 'agent-engineering-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.classList.add('show');
        window.clearTimeout(engineeringToastTimer);
        engineeringToastTimer = window.setTimeout(() => {
            toast.classList.remove('show');
        }, 4200);
    }

    async function describeEngineeringFileResponseError(response) {
        const status = Number(response?.status) || 0;
        let detail = '';
        try {
            const raw = await response.text();
            if (raw) {
                try {
                    const payload = JSON.parse(raw);
                    detail = String(payload?.message || payload?.error || payload?.msg || '').trim();
                } catch (error) {
                    detail = raw.trim().slice(0, 160);
                }
            }
        } catch (error) {
            // ignore
        }
        if (status === 401 || status === 403) {
            return { title: '登录状态已失效', message: '请刷新页面重新登录后再试，或先下载后查看。' };
        }
        if (status === 404 || /任务不存在|无权访问|文件不存在|已被清理|已过期/.test(detail)) {
            return { title: '历史文件已不可用', message: '该历史任务的文件已超过服务器保留期限并被清理，无法预览或下载；如需该文件请重新生成任务。' };
        }
        if (status === 400 && /任务\s*ID\s*不能为空/.test(detail)) {
            return { title: '历史文件已不可用', message: '这条历史消息缺少可用的任务记录，无法预览或下载；请重新生成任务。' };
        }
        if (status >= 500) {
            return { title: '预览加载失败', message: '服务器暂时无法读取该文件，请稍后重试；历史任务的文件也可能已被清理。' };
        }
        const suffix = detail ? `：${detail}` : '';
        return { title: '预览加载失败', message: `文件加载失败（HTTP ${status}）${suffix}，请稍后重试或下载查看。` };
    }

    async function downloadEngineeringFile(jobId, name) {
        if (!jobId || !name) return false;
        try {
            const response = await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(jobId)}/files/${encodeURIComponent(name)}`), {
                headers: { Accept: 'application/octet-stream', ...authHeaders() }
            });
            if (!response.ok) {
                const info = await describeEngineeringFileResponseError(response);
                showEngineeringToast(`${info.title}：${info.message}`);
                return false;
            }
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = name;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
            return true;
        } catch (error) {
            console.warn('[AgentJobClient] 文件下载失败', error);
            showEngineeringToast('下载失败，请检查网络后重试。');
            return false;
        }
    }

    const PREVIEW_LIBRARY_SOURCES = {
        jszip: './vendor/jszip/jszip.min.js',
        docx: './vendor/docx-preview/docx-preview.min.js',
        pptx: './vendor/pptx-preview/pptx-preview.umd.js',
        xlsx: './vendor/xlsx/xlsx.full.min.js',
        pdfjs: './vendor/pdfjs/pdf.min.js'
    };
    const previewLibraryPromises = new Map();
    const PREVIEW_TEXT_LIMIT = 500000;
    const PREVIEW_XLSX_ROW_LIMIT = 200;
    const PREVIEW_XLSX_COL_LIMIT = 50;
    const PREVIEW_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'avif']);
    const PREVIEW_TEXT_EXTENSIONS = new Set([
        'txt', 'md', 'markdown', 'json', 'csv', 'tsv', 'log', 'xml', 'yaml', 'yml', 'ini', 'conf',
        'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'css', 'less', 'scss', 'vue', 'svelte',
        'py', 'java', 'c', 'cc', 'cpp', 'h', 'hpp', 'rs', 'go', 'rb', 'php', 'sh', 'bash', 'bat', 'cmd', 'ps1', 'sql'
    ]);
    const PREVIEW_AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac']);
    const PREVIEW_VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'ogv', 'mov', 'm4v']);
    let activeFilePreview = null;

    function previewFileExtension(name) {
        const value = String(name || '').trim().toLowerCase();
        const index = value.lastIndexOf('.');
        return index >= 0 ? value.slice(index + 1) : '';
    }

    function previewFileKind(name) {
        const ext = previewFileExtension(name);
        if (ext === 'pdf') return 'pdf';
        if (PREVIEW_IMAGE_EXTENSIONS.has(ext)) return 'image';
        if (ext === 'pptx') return 'pptx';
        if (ext === 'docx') return 'docx';
        if (ext === 'xlsx' || ext === 'xls') return 'xlsx';
        if (ext === 'html' || ext === 'htm') return 'html';
        if (PREVIEW_AUDIO_EXTENSIONS.has(ext)) return 'audio';
        if (PREVIEW_VIDEO_EXTENSIONS.has(ext)) return 'video';
        if (PREVIEW_TEXT_EXTENSIONS.has(ext)) return 'text';
        return '';
    }

    function loadPreviewLibrary(key) {
        if (previewLibraryPromises.has(key)) return previewLibraryPromises.get(key);
        const src = PREVIEW_LIBRARY_SOURCES[key];
        if (!src) return Promise.reject(new Error('未知的预览组件'));
        const promise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.dataset.previewLibrary = key;
            script.addEventListener('load', () => resolve(), { once: true });
            script.addEventListener('error', () => {
                previewLibraryPromises.delete(key);
                script.remove();
                reject(new Error('预览组件加载失败，请下载后查看。'));
            }, { once: true });
            document.head.appendChild(script);
        });
        previewLibraryPromises.set(key, promise);
        return promise;
    }

    function closeFilePreview() {
        if (!activeFilePreview) return;
        const state = activeFilePreview;
        activeFilePreview = null;
        try { state.controller?.abort?.(); } catch (error) { /* ignore */ }
        try { state.cleanup?.(); } catch (error) { /* ignore */ }
        state.urls.forEach(url => {
            try { URL.revokeObjectURL(url); } catch (error) { /* ignore */ }
        });
        document.removeEventListener('keydown', state.onKeyDown, true);
        state.element?.remove();
        document.body.classList.remove('agent-file-preview-open');
        try { state.trigger?.focus?.({ preventScroll: true }); } catch (error) { /* ignore */ }
    }

    function setFilePreviewContent(state, node) {
        if (activeFilePreview !== state) return null;
        state.body.replaceChildren(node);
        state.body.scrollTop = 0;
        return node;
    }

    function createPreviewContent(state, kind) {
        const content = document.createElement('div');
        content.className = `agent-file-preview-content agent-file-preview-content--${kind}`;
        return setFilePreviewContent(state, content);
    }

    function showPreviewLoading(state, message) {
        const box = document.createElement('div');
        box.className = 'agent-file-preview-loading';
        const spinner = document.createElement('span');
        spinner.className = 'agent-file-preview-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        const text = document.createElement('span');
        text.textContent = message || '正在加载预览…';
        box.append(spinner, text);
        setFilePreviewContent(state, box);
    }

    function showPreviewNotice(state, title, message) {
        const box = document.createElement('div');
        box.className = 'agent-file-preview-notice';
        const heading = document.createElement('strong');
        heading.textContent = title || '暂无法预览';
        const detail = document.createElement('p');
        detail.textContent = message || '';
        box.append(heading, detail);
        setFilePreviewContent(state, box);
    }

    async function renderPdfPreview(state, blob) {
        showPreviewLoading(state, '正在解析 PDF 文档…');
        await loadPreviewLibrary('pdfjs');
        if (activeFilePreview !== state) return;
        const pdfjsLib = window.pdfjsLib;
        if (!pdfjsLib?.getDocument) throw new Error('预览组件加载失败，请下载后查看。');
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.js', document.baseURI).href;
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
        state.cleanup = () => {
            try { loadingTask.destroy?.(); } catch (error) { /* ignore */ }
        };
        const pdf = await loadingTask.promise;
        if (activeFilePreview !== state) return;
        const total = pdf.numPages || 0;
        if (!total) {
            showPreviewNotice(state, 'PDF 内容为空', '该 PDF 没有可预览的页面，请下载后查看。');
            return;
        }
        const bodyWidth = state.body.clientWidth || window.innerWidth;
        const pageWidth = Math.max(240, Math.min(2048, Math.floor(bodyWidth)));
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const maxPages = 30;
        const count = Math.min(total, maxPages);
        const content = createPreviewContent(state, 'pdf');
        if (!content) return;
        const pages = document.createElement('div');
        pages.className = 'agent-file-preview-pdf-pages';
        content.appendChild(pages);
        for (let index = 1; index <= count; index += 1) {
            if (activeFilePreview !== state) return;
            const page = await pdf.getPage(index);
            if (activeFilePreview !== state) return;
            const baseViewport = page.getViewport({ scale: 1 });
            const cssScale = pageWidth / baseViewport.width;
            const viewport = page.getViewport({ scale: cssScale * pixelRatio });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.floor(viewport.width));
            canvas.height = Math.max(1, Math.floor(viewport.height));
            canvas.style.width = `${Math.round(baseViewport.width * cssScale)}px`;
            canvas.style.height = `${Math.round(baseViewport.height * cssScale)}px`;
            const holder = document.createElement('div');
            holder.className = 'agent-file-preview-pdf-page';
            holder.appendChild(canvas);
            pages.appendChild(holder);
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        }
        if (activeFilePreview !== state) return;
        if (total > maxPages) {
            const note = document.createElement('p');
            note.className = 'agent-file-preview-pdf-note';
            note.textContent = `文档共 ${total} 页，仅预览前 ${maxPages} 页，完整内容请下载查看。`;
            content.appendChild(note);
        }
    }

    async function renderTextPreview(state, blob, file) {
        const ext = previewFileExtension(file.name);
        let text = await blob.text();
        if (activeFilePreview !== state) return;
        if (text.length > PREVIEW_TEXT_LIMIT) {
            text = `${text.slice(0, PREVIEW_TEXT_LIMIT)}\n\n… 文件内容较长，仅预览前 ${PREVIEW_TEXT_LIMIT} 个字符，请下载查看完整内容。`;
        }
        if (ext === 'json') {
            try { text = JSON.stringify(JSON.parse(text), null, 2); } catch (error) { /* keep raw */ }
        }
        const content = createPreviewContent(state, 'text');
        if (!content) return;
        const pre = document.createElement('pre');
        pre.className = 'agent-file-preview-text';
        pre.textContent = text;
        content.appendChild(pre);
    }

    async function renderPptxPreview(state, blob) {
        showPreviewLoading(state, '正在解析 PPTX 演示文稿…');
        await Promise.all([loadPreviewLibrary('jszip'), loadPreviewLibrary('pptx')]);
        if (activeFilePreview !== state) return;
        const buffer = await blob.arrayBuffer();
        let ratio = 9 / 16;
        try {
            if (window.JSZip) {
                const zip = await window.JSZip.loadAsync(buffer);
                const entry = zip.file('ppt/presentation.xml');
                if (entry) {
                    const xml = await entry.async('string');
                    const match = xml.match(/<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
                    if (match) {
                        const value = Number(match[2]) / Number(match[1]);
                        if (Number.isFinite(value) && value > 0.35 && value < 1.5) ratio = value;
                    }
                }
            }
        } catch (error) {
            // 读取演示文稿尺寸失败时沿用 16:9。
        }
        if (activeFilePreview !== state) return;
        const bodyWidth = state.body.clientWidth || window.innerWidth;
        const width = Math.max(240, Math.min(2048, Math.floor(bodyWidth)));
        const height = Math.max(160, Math.round(width * ratio));
        const content = createPreviewContent(state, 'pptx');
        if (!content) return;
        const host = document.createElement('div');
        host.className = 'agent-file-preview-pptx-host';
        host.style.width = `${width}px`;
        content.appendChild(host);
        const previewer = window.pptxPreview?.init?.(host, { width, height, mode: 'list' });
        if (!previewer) throw new Error('预览组件加载失败，请下载后查看。');
        state.cleanup = () => {
            try { previewer.destroy?.(); } catch (error) { /* ignore */ }
        };
        await previewer.preview(buffer);
        if (activeFilePreview !== state) {
            try { previewer.destroy?.(); } catch (error) { /* ignore */ }
            return;
        }
        const wrapper = host.querySelector('.pptx-preview-wrapper');
        if (wrapper) {
            wrapper.style.height = 'auto';
            wrapper.style.overflow = 'visible';
        }
    }

    async function renderDocxPreview(state, blob) {
        showPreviewLoading(state, '正在解析 DOCX 文档…');
        await Promise.all([loadPreviewLibrary('jszip'), loadPreviewLibrary('docx')]);
        if (activeFilePreview !== state) return;
        if (!window.docx?.renderAsync) throw new Error('预览组件加载失败，请下载后查看。');
        const content = createPreviewContent(state, 'docx');
        if (!content) return;
        const host = document.createElement('div');
        host.className = 'agent-file-preview-docx';
        content.appendChild(host);
        const narrow = window.innerWidth <= 640;
        await window.docx.renderAsync(blob, host, null, {
            className: 'docx',
            inWrapper: true,
            ignoreWidth: narrow,
            ignoreHeight: narrow,
            breakPages: !narrow,
            renderHeaders: true,
            renderFooters: true,
            renderFootnotes: true,
            renderEndnotes: true,
            useBase64URL: false
        });
    }

    async function renderXlsxPreview(state, blob) {
        showPreviewLoading(state, '正在解析 XLSX 工作表…');
        await loadPreviewLibrary('xlsx');
        if (activeFilePreview !== state) return;
        const XLSX = window.XLSX;
        if (!XLSX?.read) throw new Error('预览组件加载失败，请下载后查看。');
        const workbook = XLSX.read(await blob.arrayBuffer(), { type: 'array' });
        if (activeFilePreview !== state) return;
        const sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
        if (!sheetNames.length) {
            showPreviewNotice(state, '工作表为空', '该表格没有可预览的工作表内容，请下载后查看。');
            return;
        }
        const content = createPreviewContent(state, 'xlsx');
        if (!content) return;
        const tabs = document.createElement('div');
        tabs.className = 'agent-file-preview-sheet-tabs';
        const wrap = document.createElement('div');
        wrap.className = 'agent-file-preview-sheet-wrap';
        content.append(tabs, wrap);

        const renderSheet = sheetName => {
            if (activeFilePreview !== state) return;
            Array.from(tabs.children).forEach(tab => {
                tab.classList.toggle('active', tab.dataset.sheetName === sheetName);
            });
            wrap.replaceChildren();
            const sheet = workbook.Sheets[sheetName];
            const ref = sheet?.['!ref'];
            if (!ref) {
                const empty = document.createElement('p');
                empty.className = 'agent-file-preview-sheet-note';
                empty.textContent = '空工作表';
                wrap.appendChild(empty);
                return;
            }
            let range;
            try {
                range = XLSX.utils.decode_range(ref);
            } catch (error) {
                range = { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
            }
            const startRow = Math.max(0, range.s.r);
            const startCol = Math.max(0, range.s.c);
            const endRow = Math.min(range.e.r, startRow + PREVIEW_XLSX_ROW_LIMIT - 1);
            const endCol = Math.min(range.e.c, startCol + PREVIEW_XLSX_COL_LIMIT - 1);
            const table = document.createElement('table');
            table.className = 'agent-file-preview-sheet-table';
            const tbody = document.createElement('tbody');
            for (let row = startRow; row <= endRow; row += 1) {
                const tr = document.createElement('tr');
                for (let col = startCol; col <= endCol; col += 1) {
                    const td = document.createElement('td');
                    const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
                    if (cell) {
                        try {
                            td.textContent = XLSX.utils.format_cell(cell);
                        } catch (error) {
                            td.textContent = String(cell.w ?? cell.v ?? '');
                        }
                    }
                    tr.appendChild(td);
                }
                tbody.appendChild(tr);
            }
            table.appendChild(tbody);
            wrap.appendChild(table);
            if (range.e.r > endRow || range.e.c > endCol) {
                const note = document.createElement('p');
                note.className = 'agent-file-preview-sheet-note';
                note.textContent = `表格较大，仅预览前 ${endRow - startRow + 1} 行、${endCol - startCol + 1} 列，完整内容请下载查看。`;
                wrap.appendChild(note);
            }
        };

        sheetNames.forEach(sheetName => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.className = 'agent-file-preview-sheet-tab';
            tab.dataset.sheetName = sheetName;
            tab.textContent = sheetName;
            tab.addEventListener('click', () => renderSheet(sheetName));
            tabs.appendChild(tab);
        });
        renderSheet(sheetNames[0]);
    }

    async function renderFilePreview(state, kind, blob, file) {
        if (kind === 'image') {
            const url = URL.createObjectURL(blob);
            state.urls.push(url);
            const content = createPreviewContent(state, 'image');
            if (!content) return;
            const img = document.createElement('img');
            img.className = 'agent-file-preview-image';
            img.alt = file.name;
            img.src = url;
            img.addEventListener('error', () => {
                if (activeFilePreview === state) showPreviewNotice(state, '图片预览失败', '图片可能已损坏或格式不受支持，请下载后查看。');
            });
            content.appendChild(img);
            return;
        }
        if (kind === 'pdf') {
            await renderPdfPreview(state, blob);
            return;
        }
        if (kind === 'html') {
            const html = await blob.text();
            if (activeFilePreview !== state) return;
            const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
            state.urls.push(url);
            const content = createPreviewContent(state, 'html');
            if (!content) return;
            const frame = document.createElement('iframe');
            frame.className = 'agent-file-preview-frame';
            frame.title = file.name;
            frame.setAttribute('sandbox', '');
            frame.src = url;
            content.appendChild(frame);
            return;
        }
        if (kind === 'audio' || kind === 'video') {
            const url = URL.createObjectURL(blob);
            state.urls.push(url);
            const content = createPreviewContent(state, kind);
            if (!content) return;
            const media = document.createElement(kind);
            media.className = 'agent-file-preview-media';
            media.controls = true;
            media.preload = 'metadata';
            media.src = url;
            content.appendChild(media);
            return;
        }
        if (kind === 'text') {
            await renderTextPreview(state, blob, file);
            return;
        }
        if (kind === 'pptx') {
            await renderPptxPreview(state, blob);
            return;
        }
        if (kind === 'docx') {
            await renderDocxPreview(state, blob);
            return;
        }
        if (kind === 'xlsx') {
            await renderXlsxPreview(state, blob);
        }
    }

    async function loadEngineeringFilePreview(state, jobId, file) {
        const kind = previewFileKind(file.name);
        if (!kind) {
            showPreviewNotice(state, '暂不支持页面内预览', `该文件格式（.${previewFileExtension(file.name) || '未知'}）无法在页面内直接预览，请关闭预览后点击文件行中的“下载”查看。`);
            return;
        }
        try {
            showPreviewLoading(state, '正在加载文件…');
            const response = await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(jobId)}/files/${encodeURIComponent(file.name)}`), {
                headers: { Accept: '*/*', ...authHeaders() },
                signal: state.controller.signal
            });
            if (!response.ok) {
                const info = await describeEngineeringFileResponseError(response);
                if (activeFilePreview !== state) return;
                showPreviewNotice(state, info.title, info.message);
                return;
            }
            const blob = await response.blob();
            if (activeFilePreview !== state) return;
            if (!blob.size) throw new Error('文件内容为空，请下载后查看。');
            await renderFilePreview(state, kind, blob, file);
        } catch (error) {
            if (activeFilePreview !== state || error?.name === 'AbortError') return;
            console.warn('[AgentJobClient] 文件预览失败', error);
            const message = error?.message === 'Failed to fetch'
                ? '网络异常，无法加载文件，请检查网络后重试。'
                : (error?.message || '请稍后重试或下载查看。');
            showPreviewNotice(state, '预览加载失败', message);
        }
    }

    function openEngineeringPreview(jobId, file, trigger) {
        if (!jobId || !file?.name) return;
        closeFilePreview();
        const name = String(file.name);
        const overlay = document.createElement('div');
        overlay.className = 'agent-file-preview';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', `预览 ${name}`);

        const dialog = document.createElement('div');
        dialog.className = 'agent-file-preview-dialog';
        const body = document.createElement('div');
        body.className = 'agent-file-preview-body';
        dialog.appendChild(body);
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'agent-file-preview-close';
        closeBtn.textContent = '关闭';
        closeBtn.setAttribute('aria-label', '关闭预览');
        closeBtn.addEventListener('click', closeFilePreview);
        overlay.append(dialog, closeBtn);

        const state = {
            element: overlay,
            body,
            trigger,
            urls: [],
            cleanup: null,
            controller: new AbortController(),
            onKeyDown: event => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    closeFilePreview();
                }
            }
        };
        document.addEventListener('keydown', state.onKeyDown, true);
        document.body.appendChild(overlay);
        document.body.classList.add('agent-file-preview-open');
        activeFilePreview = state;
        try { closeBtn.focus({ preventScroll: true }); } catch (error) { /* ignore */ }
        loadEngineeringFilePreview(state, jobId, file);
    }

    function renderEngineeringFiles(container, files, jobId) {
        const element = container?.element || container;
        if (!element || !jobsContainFiles(files) || !jobId) return;
        const list = files.filter(file => file && file.name);
        const existing = element.querySelector('.agent-engineering-files');
        if (existing) {
            if (existing.getAttribute('data-job-id') === String(jobId)) return;
            existing.remove();
        }
        const wrap = document.createElement('div');
        wrap.className = 'agent-engineering-files';
        wrap.setAttribute('data-job-id', String(jobId));
        const title = document.createElement('div');
        title.className = 'agent-engineering-files-title';
        title.textContent = '交付文件';
        wrap.appendChild(title);
        list.forEach(file => {
            const row = document.createElement('div');
            row.className = 'agent-engineering-file';
            const name = document.createElement('span');
            name.className = 'agent-engineering-file-name';
            name.textContent = file.name;
            const size = document.createElement('span');
            size.className = 'agent-engineering-file-size';
            size.textContent = formatFileSize(file.size);
            const actions = document.createElement('span');
            actions.className = 'agent-engineering-file-actions';
            const preview = document.createElement('button');
            preview.type = 'button';
            preview.className = 'agent-engineering-file-action agent-engineering-file-preview';
            preview.textContent = '预览';
            preview.title = `预览 ${file.name}`;
            preview.addEventListener('click', event => {
                event.stopPropagation();
                openEngineeringPreview(jobId, file, preview);
            });
            const download = document.createElement('button');
            download.type = 'button';
            download.className = 'agent-engineering-file-action agent-engineering-file-download';
            download.textContent = '下载';
            download.title = `下载 ${file.name}`;
            download.addEventListener('click', event => {
                event.stopPropagation();
                downloadEngineeringFile(jobId, file.name);
            });
            actions.append(preview, download);
            row.append(name, size, actions);
            row.addEventListener('click', event => {
                if (event.target.closest('button')) return;
                downloadEngineeringFile(jobId, file.name);
            });
            wrap.appendChild(row);
        });
        element.appendChild(wrap);
    }

    function cleanEngineeringContent(value) {
        return String(value || '').replace(/\[([^\]]+)\]\((?:\\.\/)?deliverables\/[^)\s]+\)/g, '$1');
    }

    function engineeringProcessingHost(container) {
        if (!container) return null;
        return container.element || (container.nodeType === 1 ? container : null);
    }

    function ensureEngineeringProcessingIndicator(container) {
        if (!isEngineeringMode()) return null;
        const element = engineeringProcessingHost(container);
        if (!element) return null;
        const content = container.contentDiv || element.querySelector('.message-content');
        if (String(content?.textContent || '').trim()) return null;
        let indicator = element.querySelector('.agent-engineering-processing');
        if (indicator) return indicator;
        indicator = document.createElement('div');
        indicator.className = 'agent-engineering-processing';
        indicator.setAttribute('role', 'status');
        indicator.setAttribute('aria-live', 'polite');
        const light = document.createElement('span');
        light.className = 'agent-engineering-processing-light';
        light.setAttribute('aria-hidden', 'true');
        const text = document.createElement('span');
        text.className = 'agent-engineering-processing-text';
        text.textContent = ENGINEERING_PROCESSING_TEXT;
        indicator.append(light, text);
        if (content && content.parentNode === element) element.insertBefore(indicator, content);
        else element.appendChild(indicator);
        return indicator;
    }

    function clearEngineeringProcessingIndicator(container) {
        const element = engineeringProcessingHost(container);
        if (!element) return;
        element.querySelectorAll('.agent-engineering-processing').forEach(node => node.remove());
    }

    function engineeringTicketLabel(view) {
        if (!view || view.decision === 'ignore') return '';
        const title = String(view.ticketTitle || '').trim();
        if (!title && !view.ticketId) return '';
        const decision = String(view.decision || '');
        const prefix = decision === 'continue' ? '延续工单' : (decision === 'new' ? '新建工单' : '工单');
        return title ? `${prefix}「${title}」` : prefix;
    }

    function engineeringTicketFields(view) {
        const patch = {};
        if (!view) return patch;
        if (view.ticketId) patch.engineering_ticket_id = view.ticketId;
        if (view.ticketTitle) patch.engineering_ticket_title = view.ticketTitle;
        if (view.decision) patch.engineering_decision = view.decision;
        return patch;
    }

    function persistEngineeringTicketFields(view) {
        if (!view || !view.chatId || !view.messageId) return;
        const fields = engineeringTicketFields(view);
        if (!Object.keys(fields).length) return;
        const record = getJobRecord(view.chatId, view.messageId);
        const signature = `${fields.engineering_ticket_id || ''}|${fields.engineering_ticket_title || ''}|${fields.engineering_decision || ''}`;
        if (record && record.ticketSignature === signature) return;
        if (record) record.ticketSignature = signature;
        try {
            window.historyManager?.updateMessage?.(view.chatId, view.messageId, fields);
        } catch (error) {
            // ignore
        }
    }

    function upsertEngineeringTicketBadge(container, view) {
        if (!isEngineeringMode()) return;
        const text = engineeringTicketLabel(view);
        if (!text) return;
        const element = engineeringProcessingHost(container);
        if (!element) return;
        const messageElement = element.closest?.('.message') || element;
        let badge = messageElement.querySelector('.agent-engineering-ticket-badge');
        const content = container?.contentDiv || messageElement.querySelector('.message-content');
        if (!badge) {
            badge = document.createElement('div');
            badge.className = 'agent-engineering-ticket-badge';
            if (content && content.parentNode === messageElement) messageElement.insertBefore(badge, content);
            else messageElement.prepend(badge);
        }
        badge.dataset.decision = String(view?.decision || '');
        badge.textContent = text;
    }

    function updateEngineeringProcessingTicket(container, view) {
        if (!isEngineeringMode()) return;
        upsertEngineeringTicketBadge(container, view);
        const element = engineeringProcessingHost(container);
        if (!element) return;
        const indicator = element.querySelector('.agent-engineering-processing');
        if (!indicator) return;
        const label = engineeringTicketLabel(view);
        let line = indicator.querySelector('.agent-engineering-processing-ticket');
        if (!label) {
            if (line) line.remove();
            return;
        }
        if (!line) {
            line = document.createElement('span');
            line.className = 'agent-engineering-processing-ticket';
            indicator.appendChild(line);
        }
        line.textContent = label;
    }

    function jobsContainFiles(files) {
        return Array.isArray(files) && files.some(file => file && file.name);
    }

    class JobUnavailableError extends Error {
        constructor(message) {
            super(message || '后台任务接口不可用');
            this.name = 'JobUnavailableError';
        }
    }

    function disableTemporarily(reason, millis) {
        STATE.enabled = false;
        STATE.disabledReason = reason || '';
        STATE.disabledUntil = now() + (millis || 60000);
        console.warn(`[AgentJobClient] 后台任务暂不可用，回到前端执行：${STATE.disabledReason}`);
    }

    function refreshAvailability() {
        if (!STATE.enabled && STATE.disabledUntil && now() > STATE.disabledUntil) {
            STATE.enabled = true;
            STATE.disabledReason = '';
            STATE.disabledUntil = 0;
        }
        return STATE.enabled;
    }

    async function parseResponse(response) {
        let payload = null;
        const raw = await response.text().catch(() => '');
        try {
            payload = raw ? JSON.parse(raw) : null;
        } catch (error) {
            payload = null;
        }
        return { response, payload, raw };
    }

    async function submitJob(kind, chatId, messageId, payload) {
        if (!refreshAvailability()) throw new JobUnavailableError(STATE.disabledReason);
        if (!isLoggedIn()) throw new JobUnavailableError('未登录');
        const body = JSON.stringify({ kind, chatId, messageId, payload: payload || {} });
        let response;
        try {
            response = await fetch(apiUrl('/api/agent-jobs'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body
            });
        } catch (error) {
            disableTemporarily(`网络错误：${error?.message || error}`, 60000);
            throw new JobUnavailableError(`后台任务接口不可达：${error?.message || error}`);
        }
        const { payload: result } = await parseResponse(response);
        if (response.status === 404 || response.status === 405 || response.status === 501) {
            disableTemporarily(`接口 ${response.status}`, 10 * 60 * 1000);
            throw new JobUnavailableError(`后台任务接口未部署（${response.status}）`);
        }
        if (response.status >= 500) {
            // 后端没有这个接口时 Spring 可能落到 500；暂时回退到前端执行，过一分钟再试。
            disableTemporarily(`接口 ${response.status}`, 60 * 1000);
            throw new JobUnavailableError(`后台任务接口异常（${response.status}）`);
        }
        if (!response.ok || result?.success === false) {
            const message = result?.message || `HTTP ${response.status}`;
            if (response.status === 401 || response.status === 403) {
                throw new JobUnavailableError(`登录状态不可用：${message}`);
            }
            throw new Error(`提交后台任务失败：${message}`);
        }
        const view = result?.data || null;
        if (!view?.id) throw new Error('后台任务接口没有返回任务 ID');
        registerJob(view);
        return view;
    }

    async function getJob(jobId, after, contentVersion, includeResult) {
        const query = new URLSearchParams({
            after: String(after || 0),
            contentVersion: String(contentVersion == null ? -1 : contentVersion)
        });
        if (includeResult) query.set('includeResult', '1');
        const response = await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(jobId)}?${query.toString()}`), {
            headers: { Accept: 'application/json', ...authHeaders() }
        });
        const { payload } = await parseResponse(response);
        if (response.status === 404) throw new JobUnavailableError('任务不存在（后台可能已重启清理）');
        if (response.status === 401 || response.status === 403) throw new JobUnavailableError('登录状态不可用');
        if (!response.ok || payload?.success === false) {
            throw new Error(payload?.message || `查询任务失败：HTTP ${response.status}`);
        }
        return payload?.data || null;
    }

    async function fetchActiveJobs(force) {
        if (!isLoggedIn()) return [];
        if (!force && STATE.activeLoadedAt && now() - STATE.activeLoadedAt < ACTIVE_REFRESH_MS) return [];
        if (STATE.activePromise) return STATE.activePromise;
        STATE.activePromise = (async () => {
            try {
                const response = await fetch(apiUrl('/api/agent-jobs/active'), {
                    headers: { Accept: 'application/json', ...authHeaders() }
                });
                if (response.status === 404 || response.status === 405) {
                    disableTemporarily('active 接口未部署', 10 * 60 * 1000);
                    return [];
                }
                const { payload } = await parseResponse(response);
                if (!response.ok || payload?.success === false) return [];
                const list = Array.isArray(payload?.data) ? payload.data : [];
                STATE.activeLoadedAt = now();
                list.forEach(view => registerJob(view));
                return list;
            } catch (error) {
                return [];
            } finally {
                STATE.activePromise = null;
            }
        })();
        return STATE.activePromise;
    }

    async function fetchJobHistory() {
        if (!isLoggedIn()) return [];
        const response = await fetch(apiUrl('/api/agent-jobs/history'), {
            headers: { Accept: 'application/json', ...authHeaders() }
        });
        const { payload } = await parseResponse(response);
        if (!response.ok || payload?.success === false) {
            throw new Error(payload?.message || `查询任务状态失败：HTTP ${response.status}`);
        }
        return Array.isArray(payload?.data) ? payload.data : [];
    }

    async function fetchEngineeringTickets() {
        if (!isLoggedIn()) return [];
        const response = await fetch(apiUrl('/api/agent-jobs/tickets'), {
            headers: { Accept: 'application/json', ...authHeaders() }
        });
        const { payload } = await parseResponse(response);
        if (!response.ok || payload?.success === false) {
            throw new Error(payload?.message || `查询工程工单失败：HTTP ${response.status}`);
        }
        return Array.isArray(payload?.data) ? payload.data : [];
    }

    async function acknowledgeJob(jobId) {
        try {
            await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(jobId)}/ack`), {
                method: 'POST',
                headers: { ...authHeaders() }
            });
        } catch (error) {
            // 认领失败不影响本地结果；下一次进入页面还会再拿到同一个终态任务。
        }
    }

    async function cancelJob(jobId) {
        try {
            await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(jobId)}/cancel`), {
                method: 'POST',
                headers: { ...authHeaders() }
            });
        } catch (error) {
            // ignore
        }
    }

    function registerJob(view) {
        if (!view?.id || !view.chatId || !view.messageId) return null;
        const key = keyOf(view.chatId, view.messageId);
        const existing = STATE.jobsByMessage.get(key);
        if (existing && existing.view?.id === view.id) {
            existing.view = { ...existing.view, ...view };
            return existing;
        }
        const record = {
            view,
            contentVersion: -1,
            seq: 0,
            lastContent: '',
            lastPersistAt: 0,
            applied: false,
            monitor: null
        };
        STATE.jobsByMessage.set(key, record);
        return record;
    }

    function getJobRecord(chatId, messageId) {
        return STATE.jobsByMessage.get(keyOf(chatId, messageId)) || null;
    }

    function delay(ms, signal) {
        return new Promise(resolve => {
            if (signal?.aborted) {
                resolve(false);
                return;
            }
            const timer = setTimeout(() => {
                signal?.removeEventListener('abort', onAbort);
                resolve(true);
            }, ms);
            const onAbort = () => {
                clearTimeout(timer);
                resolve(false);
            };
            signal?.addEventListener('abort', onAbort, { once: true });
        });
    }

    /**
     * 轮询任务并把状态喂给 onView；终态时 resolve 任务视图。
     * 页面隐藏时降低轮询频率（任务本身在服务端继续，不影响）。
     */
    function monitorJob(record, { signal, onView, onTerminal, onError } = {}) {
        const job = record.view;
        const localController = new AbortController();
        const abort = () => {
            localController.abort();
            if (signal) signal.removeEventListener('abort', abort);
        };
        if (signal) {
            if (signal.aborted) abort();
            else signal.addEventListener('abort', abort, { once: true });
        }
        let stopped = false;
        const loop = async () => {
            let failures = 0;
            while (!stopped && !localController.signal.aborted) {
                try {
                    const view = await getJob(job.id, record.seq || 0, record.contentVersion, isTerminal(record.view?.status));
                    failures = 0;
                    if (view) {
                        applyView(record, view);
                        if (onView) onView(view);
                        if (isTerminal(view.status)) {
                            if (onTerminal) await onTerminal(view);
                            stopped = true;
                            break;
                        }
                    }
                } catch (error) {
                    if (error?.name === 'JobUnavailableError' && /任务不存在/.test(error.message)) {
                        if (onError) onError(error);
                        stopped = true;
                        break;
                    }
                    failures += 1;
                    if (failures >= 8) {
                        if (onError) onError(error);
                        stopped = true;
                        break;
                    }
                    await delay(Math.min(30000, 1000 * Math.pow(2, failures)), localController.signal);
                    continue;
                }
                const interval = document.hidden ? HIDDEN_POLL_INTERVAL_MS : POLL_INTERVAL_MS;
                const keepGoing = await delay(interval, localController.signal);
                if (!keepGoing) break;
            }
        };
        const controller = {
            stop() {
                stopped = true;
                localController.abort();
            }
        };
        record.monitor = controller;
        loop();
        return controller;
    }

    function applyView(record, view) {
        record.view = { ...(record.view || {}), ...view };
        if (typeof view.contentVersion === 'number') {
            record.contentVersion = view.contentVersion;
        }
        if (typeof view.seq === 'number') {
            record.seq = view.seq;
        }
    }

    function resolveChatUI(ui) {
        return ui || window.chatUI;
    }

    function applyAgentEvent(chatUI, container, event) {
        if (!chatUI || !container || !event) return;
        try {
            switch (event.type) {
                case 'panel':
                    if (!container.element?.querySelector?.('.agent-run-panel') && chatUI.createAgentRunPanel) {
                        chatUI.createAgentRunPanel(container, event.plan);
                    }
                    break;
                case 'stage':
                    chatUI.setAgentStage?.(container, event.stage, event.status, event.label);
                    break;
                case 'trace':
                    chatUI.addAgentTrace?.(container, event.stage, event.message);
                    break;
                case 'tool':
                    chatUI.displayToolCall?.(container, {
                        id: event.id,
                        type: 'function',
                        function: { name: event.name, arguments: event.arguments || '{}' }
                    });
                    break;
                case 'toolResult':
                    chatUI.updateToolResult?.(event.id, event.summary, event.success);
                    break;
                case 'reasoning':
                    chatUI.setReasoningStatus?.(container, event.status);
                    break;
                case 'reasoningDone':
                    chatUI.finishReasoning?.(container);
                    break;
                case 'collaboration':
                    chatUI.updateAgentCollaboration?.(container, event.collaboration);
                    break;
                default:
                    break;
            }
        } catch (error) {
            console.warn('[AgentJobClient] 应用事件失败', event.type, error);
        }
    }

    function applyContent(chatUI, container, record, view) {
        if (!view || view.content === undefined) return;
        const content = String(view.content || '');
        if (!content || content === record.lastContent) return;
        record.lastContent = content;
        clearEngineeringProcessingIndicator(container);
        try {
            chatUI?.updateContent?.(container, content, { streaming: view.status !== 'completed' });
        } catch (error) {
            console.warn('[AgentJobClient] 更新正文失败', error);
        }
        persistPartial(record, content);
    }

    function persistPartial(record, content) {
        const view = record.view || {};
        if (view.kind !== 'agent') return;
        if (now() - record.lastPersistAt < 2000) return;
        record.lastPersistAt = now();
        try {
            window.historyManager?.updateMessage?.(view.chatId, view.messageId, {
                status: 'running',
                content
            });
        } catch (error) {
            // ignore
        }
    }

    function startProgress(chatUI, container, view) {
        if (!chatUI || !container) return;
        try {
            if (view.kind === 'video') {
                chatUI.startVideoGenerationProgress?.(container, {
                    startedAt: Number(view.createdAt) || now(),
                    model: view.model || 'muse-video',
                    phase: view.phase || 'submitting'
                });
            } else if (view.kind === 'image') {
                chatUI.startImageGenerationProgress?.(container, {
                    startedAt: Number(view.createdAt) || now(),
                    model: view.model || '',
                    phase: view.phase || 'connecting'
                });
            }
        } catch (error) {
            console.warn('[AgentJobClient] 启动进度面板失败', error);
        }
    }

    function updateProgress(chatUI, container, view) {
        try {
            chatUI?.updateImageGenerationProgress?.(container, {
                phase: view.phase,
                progress: view.progress
            });
        } catch (error) {
            // ignore
        }
    }

    const STORED_IMAGE_MAX_SIDE = 1536;
    const STORED_IMAGE_MAX_CHARS = 1500000;
    const OMITTED_IMAGE_PATTERN = /^\[(data|base64) image omitted,/i;

    function isOmittedImageUrl(url) {
        return OMITTED_IMAGE_PATTERN.test(String(url || '').trim());
    }

    function decodeDataUrlImage(url) {
        return new Promise(resolve => {
            try {
                const image = new Image();
                let settled = false;
                const finish = value => {
                    if (settled) return;
                    settled = true;
                    resolve(value);
                };
                const timer = setTimeout(() => finish(null), 8000);
                image.onload = () => {
                    clearTimeout(timer);
                    finish(image);
                };
                image.onerror = () => {
                    clearTimeout(timer);
                    finish(null);
                };
                image.src = url;
            } catch (error) {
                resolve(null);
            }
        });
    }

    /**
     * 后台任务恢复时的图片没有经过 main.js 的存储压缩，直接把上游返回的原始
     * data URL（常见 3–5MB）写进历史。历史层对单图有体积上限，超过后会替换成
     * “图片数据未保存”的占位，用户就再也看不到图。这里在保留原图分辨率
     * （最长边不超过 1536px）的前提下转成体积可控的 JPEG 再写入，避免为了
     * 能存下来而把图缩糊。
     */
    async function shrinkImageForHistory(image) {
        const source = String(image?.url || '');
        if (!source.startsWith('data:')) return image;
        const decoded = await decodeDataUrlImage(source);
        if (!decoded) return image;
        const width = decoded.naturalWidth || decoded.width || 0;
        const height = decoded.naturalHeight || decoded.height || 0;
        if (!width || !height) return image;
        try {
            let scale = Math.min(1, STORED_IMAGE_MAX_SIDE / Math.max(width, height));
            let quality = 0.92;
            let compressed = '';
            for (let attempt = 0; attempt < 3; attempt += 1) {
                const targetWidth = Math.max(1, Math.round(width * scale));
                const targetHeight = Math.max(1, Math.round(height * scale));
                const canvas = document.createElement('canvas');
                canvas.width = targetWidth;
                canvas.height = targetHeight;
                const context = canvas.getContext('2d');
                if (!context) return image;
                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, targetWidth, targetHeight);
                context.drawImage(decoded, 0, 0, targetWidth, targetHeight);
                compressed = canvas.toDataURL('image/jpeg', quality);
                if (!compressed || !compressed.startsWith('data:image/jpeg')) return image;
                if (compressed.length <= STORED_IMAGE_MAX_CHARS) break;
                scale *= 0.75;
                quality = Math.max(0.72, quality - 0.06);
            }
            if (!compressed || compressed.length >= source.length) return image;
            return { ...image, url: compressed, mimeType: 'image/jpeg' };
        } catch (error) {
            return image;
        }
    }

    async function prepareImagesForHistory(images) {
        const list = Array.isArray(images) ? images.filter(image => image && image.url) : [];
        return Promise.all(list.map(image => shrinkImageForHistory(image).catch(() => image)));
    }

    function hasResultImages(view) {
        return Array.isArray(view?.result?.images)
            && view.result.images.some(image => image && image.url && !isOmittedImageUrl(image.url));
    }

    function hasResultVideos(view) {
        return Array.isArray(view?.result?.videos) && view.result.videos.length > 0;
    }

    function buildTerminalPatch(view) {
        const result = view.result || {};
        if (view.kind === 'engineering') {
            return {
                status: view.status === 'completed' ? 'completed' : (view.status === 'cancelled' ? 'interrupted' : 'error'),
                content: cleanEngineeringContent(result.content || view.content || ''),
                files: Array.isArray(result.files) ? result.files : undefined,
                engineering_job_id: view.id,
                ...engineeringTicketFields(view),
                error_message: view.error || undefined
            };
        }
        if (view.kind === 'image') {
            const patch = {
                status: view.status === 'completed' ? 'completed' : (view.status === 'cancelled' ? 'interrupted' : 'error'),
                content: result.content || view.content || (view.status === 'completed' ? '已生成图片。' : ''),
                error_message: view.error || undefined
            };
            // 结果里没有图片时不要显式写 images: undefined：展开合并会把历史里
            // 已有的图片字段覆盖掉，导致一条已保存图片的消息被改成纯文字。
            if (hasResultImages(view)) patch.images = normalizeJobImages(result.images);
            return patch;
        }
        if (view.kind === 'video') {
            const patch = {
                status: view.status === 'completed' ? 'completed' : (view.status === 'cancelled' ? 'interrupted' : 'error'),
                content: result.content || view.content || (view.status === 'completed' ? '已生成视频。' : ''),
                error_message: view.error || undefined
            };
            if (Array.isArray(result.videos) && result.videos.length) patch.videos = result.videos;
            return patch;
        }
        return {
            status: view.status === 'completed' ? 'completed' : (view.status === 'cancelled' ? 'interrupted' : 'error'),
            content: result.content || view.content || '',
            agent_run: result.agent_run || undefined,
            tool_calls: Array.isArray(result.tool_calls) ? result.tool_calls : undefined,
            error_message: view.error || undefined
        };
    }

    function messageAlreadyFinal(message, patch) {
        if (!message || message.status !== patch.status) return false;
        if (patch.status !== 'completed') return true;
        if (patch.content && String(message.content || '') !== String(patch.content || '')) return false;
        if (patch.images) {
            if (!Array.isArray(message.images) || message.images.length !== patch.images.length) return false;
            // 历史里只剩“图片数据未保存”的占位时，任务结果仍可把它修回来。
            if (message.images.some(image => isOmittedImageUrl(image?.url))) return false;
        }
        if (patch.videos && (!Array.isArray(message.videos) || message.videos.length !== patch.videos.length)) return false;
        if (patch.files && (!Array.isArray(message.files) || message.files.length !== patch.files.length)) return false;
        if (patch.engineering_job_id && message.engineering_job_id !== patch.engineering_job_id) return false;
        if (patch.engineering_ticket_id && message.engineering_ticket_id !== patch.engineering_ticket_id) return false;
        if (patch.engineering_ticket_title && message.engineering_ticket_title !== patch.engineering_ticket_title) return false;
        if (patch.engineering_decision && message.engineering_decision !== patch.engineering_decision) return false;
        return true;
    }

    async function updateHistoryFromJob(view) {
        const patch = buildTerminalPatch(view);
        const message = window.historyManager?.getMessage?.(view.chatId, view.messageId);
        if (!message) return { message: null, patch, changed: false };
        if (patch.images) {
            patch.images = await prepareImagesForHistory(patch.images);
        }
        if (messageAlreadyFinal(message, patch)) {
            return { message, patch, changed: false };
        }
        const updated = window.historyManager.updateMessage(view.chatId, view.messageId, patch);
        return { message: updated || message, patch, changed: true };
    }

    /**
     * 终态任务：写入历史（替换占位/可恢复状态），认领任务，必要时刷新当前 DOM。
     */
    /**
     * 任务已经有终态结果并写回历史后，把这条消息对应的本地 durable checkpoint
     * 一并收尾。否则这条记录会永远停在 running，下次进页面时被 recoverStaleRuns
     * 当成中断运行，用「已恢复到本地检查点」的占位文盖掉刚拿到的视频/图片。
     */
    function finishDurableCheckpointForMessage(message, jobStatus) {
        const store = window.agentDurableStore;
        const durableRunId = String(message?.durable_run_id || '').trim();
        if (!store || !durableRunId || typeof store.finish !== 'function') return null;
        const status = jobStatus === 'completed'
            ? 'completed'
            : (jobStatus === 'cancelled' ? 'interrupted' : 'error');
        try {
            return store.finish(durableRunId, status, { content: String(message?.content || '') });
        } catch (error) {
            // checkpoint 收尾失败不能影响任务结果落盘。
            return null;
        }
    }

    async function applyTerminalJob(record, rendered, chatUI) {
        const view = record.view || {};
        if (!isTerminal(view.status)) return false;
        if (view.kind === 'image' && view.status === 'completed' && !hasResultImages(view)) {
            // active 列表等轻量视图不带 result；先补一次完整结果再写历史。
            try {
                const full = await getJob(view.id, 0, -1, true);
                if (full) applyView(record, full);
            } catch (error) {
                console.warn('[AgentJobClient] 拉取任务图片失败', error);
            }
            if (!hasResultImages(record.view)) {
                // 图片还没拿到就先别认领任务，下次进入页面还能继续修复。
                return false;
            }
        }
        if (view.kind === 'video' && view.status === 'completed' && !hasResultVideos(view)) {
            // 视频与图片同理：没有结果就认领会让视频永久丢失，先补一次完整结果。
            try {
                const full = await getJob(view.id, 0, -1, true);
                if (full) applyView(record, full);
            } catch (error) {
                console.warn('[AgentJobClient] 拉取任务视频失败', error);
            }
            if (!hasResultVideos(record.view)) {
                return false;
            }
        }
        const { message, changed } = await updateHistoryFromJob(record.view);
        clearEngineeringProcessingIndicator(rendered);
        if (message && rendered?.element?.parentElement && changed) {
            try {
                const fresh = ORIGINAL_DISPLAY_MESSAGE.call(chatUI, message);
                rendered.element.replaceWith(fresh.element);
            } catch (error) {
                console.warn('[AgentJobClient] 终态消息重绘失败', error);
            }
        }
        if (message) {
            finishDurableCheckpointForMessage(message, record.view.status);
            acknowledgeJob(record.view.id);
            STATE.jobsByMessage.delete(keyOf(record.view.chatId, record.view.messageId));
            record.applied = true;
        }
        return changed;
    }

    /**
     * 运行中的任务：把历史里那条 running 消息替换成干净容器，回放事件并继续轮询。
     */
    async function attachRunningJob(record, rendered, chatUI) {
        const view = record.view || {};
        let container = rendered;
        try {
            const message = window.historyManager?.getMessage?.(view.chatId, view.messageId);
            // 后台任务接手时不能再把「已恢复到本地检查点」的占位正文留在回答里，
            // 否则面板在跑，正文却还写着运行已中断。
            const storedContent = String(message?.content || '');
            const cleanContent = storedContent === RECOVERY_PLACEHOLDER_TEXT ? '' : storedContent;
            if (message && rendered?.element?.parentElement) {
                const clean = { ...message, status: 'running', content: cleanContent, agent_run: null, tool_calls: null, images: [], videos: [] };
                const fresh = ORIGINAL_DISPLAY_MESSAGE.call(chatUI, clean);
                rendered.element.replaceWith(fresh.element);
                container = fresh;
            }
            window.historyManager?.updateMessage?.(view.chatId, view.messageId, {
                status: 'running',
                content: cleanContent,
                resume_prompt: undefined,
                error_message: undefined
            });
        } catch (error) {
            console.warn('[AgentJobClient] 重绘运行中消息失败', error);
        }
        // 恢复前先回放当前快照里的事件和正文。
        try {
            const full = await getJob(view.id, 0, -1, false);
            if (full) {
                applyView(record, full);
                if (Array.isArray(full.events)) {
                    full.events.forEach(event => applyAgentEvent(chatUI, container, event));
                }
                if (view.kind === 'image' || view.kind === 'video') startProgress(chatUI, container, full);
                if (isTerminal(full.status)) {
                    record.view = { ...record.view, ...full };
                    await applyTerminalJob(record, container, chatUI);
                    return;
                }
                applyContent(chatUI, container, record, full);
            }
        } catch (error) {
            console.warn('[AgentJobClient] 拉取任务快照失败', error);
        }
        if (record.monitor) record.monitor.stop();
        monitorJob(record, {
            onView: current => {
                if (current.events && Array.isArray(current.events)) {
                    current.events.forEach(event => applyAgentEvent(chatUI, container, event));
                }
                if (current.kind === 'image' || current.kind === 'video') updateProgress(chatUI, container, current);
                applyContent(chatUI, container, record, current);
            },
            onTerminal: async () => {
                try {
                    chatUI.finalizeMessage?.(container);
                } catch (error) {
                    // ignore
                }
                await applyTerminalJob(record, container, chatUI);
            },
            onError: error => {
                console.warn('[AgentJobClient] 任务轮询失败', error);
            }
        });
    }

    const imageRepairAttempts = new Set();
    let jobHistoryPromise = null;

    function isImageMessageAwaitingRepair(msg) {
        if (!msg || msg.role !== 'assistant') return false;
        const images = Array.isArray(msg.images) ? msg.images : [];
        if (images.some(image => image?.url && !isOmittedImageUrl(image.url))) return false;
        if (images.some(image => isOmittedImageUrl(image?.url))) return true;
        if (images.length) return false;
        return /已生成图片|已基于(参考图|上一轮图片)/.test(String(msg.content || ''));
    }

    function fetchJobHistoryIndex() {
        if (jobHistoryPromise) return jobHistoryPromise;
        jobHistoryPromise = (async () => {
            if (!isLoggedIn()) return [];
            try {
                const response = await fetch(apiUrl('/api/agent-jobs/history'), {
                    headers: { Accept: 'application/json', ...authHeaders() }
                });
                const { payload } = await parseResponse(response);
                if (!response.ok || payload?.success === false) return [];
                return Array.isArray(payload?.data) ? payload.data : [];
            } catch (error) {
                return [];
            }
        })().then(list => {
            const value = Array.isArray(list) ? list : [];
            // 未登录/网络失败时不要永久缓存空结果，登录或恢复网络后还要能修。
            if (!value.length) jobHistoryPromise = null;
            return value;
        });
        return jobHistoryPromise;
    }

    /**
     * 修复旧版本留下的“图片数据未保存”占位：任务结果还在服务端时，重新取回、
     * 压缩后写回历史，用户就不用重新出图。
     */
    async function repairRenderedImageMessage(chatUI, msg, rendered) {
        const chatId = currentChatId();
        const messageId = msg.message_id || msg.id;
        const key = keyOf(chatId, messageId);
        if (!chatId || !messageId || imageRepairAttempts.has(key)) return;
        imageRepairAttempts.add(key);
        try {
            const list = await fetchJobHistoryIndex();
            const job = list.find(item => item && item.kind === 'image'
                && item.chatId === chatId && item.messageId === messageId
                && isTerminal(item.status));
            if (!job) return;
            const record = getJobRecord(chatId, messageId) || registerJob(job);
            if (!record) return;
            record.view = { ...(record.view || {}), ...job };
            const full = await getJob(job.id, 0, -1, true);
            if (!full) return;
            applyView(record, full);
            if (!hasResultImages(record.view)) return;
            const { message, changed } = await updateHistoryFromJob(record.view);
            if (message && changed && rendered?.element?.parentElement && ORIGINAL_DISPLAY_MESSAGE) {
                const fresh = ORIGINAL_DISPLAY_MESSAGE.call(chatUI, message);
                rendered.element.replaceWith(fresh.element);
            }
            if (message) {
                acknowledgeJob(job.id);
                STATE.jobsByMessage.delete(key);
            }
        } catch (error) {
            console.warn('[AgentJobClient] 历史图片修复失败', error);
        }
    }

    const videoRepairAttempts = new Set();

    /**
     * 只认「视频已经生成、但消息里没有 videos」的旧占位：包括
     * recoverable 的 checkpoint 占位文和旧版只写了“已生成视频。”的消息。
     */
    function isVideoMessageAwaitingRepair(msg) {
        if (!msg || msg.role !== 'assistant') return false;
        if (Array.isArray(msg.videos) && msg.videos.length) return false;
        if (Array.isArray(msg.images) && msg.images.length) return false;
        const content = String(msg.content || '').trim();
        const generated = /已生成视频/.test(content);
        if (content && content !== RECOVERY_PLACEHOLDER_TEXT && !generated) return false;
        return generated || msg.status === 'recoverable' || msg.status === 'running';
    }

    /**
     * 修复「视频任务已完成、但消息停在本地检查点占位」的旧记录：
     * 按 chatId + messageId 在任务历史里找回唯一最新的视频任务，取回结果写回历史。
     * 最新任务仍在跑/已取消时不动，避免把用户主动重跑的结果盖掉。
     */
    async function repairRenderedVideoMessage(chatUI, msg, rendered) {
        const chatId = currentChatId();
        const messageId = msg.message_id || msg.id;
        const key = keyOf(chatId, messageId);
        if (!chatId || !messageId || !isLoggedIn() || videoRepairAttempts.has(key)) return;
        videoRepairAttempts.add(key);
        try {
            const list = await fetchJobHistoryIndex();
            const job = list
                .filter(item => item && item.kind === 'video'
                    && item.chatId === chatId && item.messageId === messageId)
                .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))[0];
            if (!job || job.status !== 'completed') return;
            const record = getJobRecord(chatId, messageId) || registerJob(job);
            if (!record) return;
            record.view = { ...(record.view || {}), ...job };
            const full = await getJob(job.id, 0, -1, true);
            if (!full) return;
            applyView(record, full);
            if (!hasResultVideos(record.view)) return;
            const { message, changed } = await updateHistoryFromJob(record.view);
            if (message && changed && rendered?.element?.parentElement && ORIGINAL_DISPLAY_MESSAGE) {
                const fresh = ORIGINAL_DISPLAY_MESSAGE.call(chatUI, message);
                rendered.element.replaceWith(fresh.element);
            }
            if (message) {
                finishDurableCheckpointForMessage(message, 'completed');
                acknowledgeJob(job.id);
                STATE.jobsByMessage.delete(key);
            }
        } catch (error) {
            console.warn('[AgentJobClient] 历史视频修复失败', error);
        }
    }

    function engineeringMessageNeedsFileRepair(msg) {
        if (!msg || msg.role !== 'assistant') return false;
        if (!isEngineeringMode()) return false;
        if (msg.status !== 'completed' || msg.engineering_job_id) return false;
        return !(Array.isArray(msg.files) && msg.files.length);
    }

    function loadEngineeringRepairIndex() {
        if (!engineeringRepairIndexPromise) {
            engineeringRepairIndexPromise = fetchJobHistory()
                .then(list => (Array.isArray(list) ? list : []))
                .catch(() => {
                    // 未登录/网络失败时不要缓存空结果，登录或恢复网络后还要能修。
                    engineeringRepairIndexPromise = null;
                    return [];
                });
        }
        return engineeringRepairIndexPromise;
    }

    /**
     * 修复旧版本留下的工程消息：交付文件曾经没有随历史落盘，重进网页后只剩正文。
     * 任务结果还在服务端时按 chatId + messageId 找回，补写 files / job id 并重绘。
     */
    async function repairRenderedEngineeringMessage(chatUI, msg, rendered) {
        const chatId = currentChatId();
        const messageId = msg.message_id || msg.id;
        const key = keyOf(chatId, messageId);
        if (!chatId || !messageId || !isLoggedIn() || engineeringRepairAttempts.has(key)) return;
        engineeringRepairAttempts.add(key);
        try {
            const list = await loadEngineeringRepairIndex();
            const job = list.find(item => item && item.kind === 'engineering'
                && item.chatId === chatId && item.messageId === messageId
                && item.status === 'completed');
            if (!job) return;
            const record = getJobRecord(chatId, messageId) || registerJob(job);
            if (!record) return;
            record.view = { ...(record.view || {}), ...job };
            const full = await getJob(job.id, 0, -1, true);
            if (!full) return;
            applyView(record, full);
            const { message, changed } = await updateHistoryFromJob(record.view);
            if (message && changed && rendered?.element?.parentElement && ORIGINAL_DISPLAY_MESSAGE) {
                const fresh = ORIGINAL_DISPLAY_MESSAGE.call(chatUI, message);
                rendered.element.replaceWith(fresh.element);
            }
            if (message) {
                acknowledgeJob(job.id);
                STATE.jobsByMessage.delete(key);
            }
        } catch (error) {
            console.warn('[AgentJobClient] 历史工程交付文件修复失败', error);
        }
    }

    function attachToRenderedMessage(chatUI, msg, rendered) {
        if (!msg || msg.role !== 'assistant') return;
        const chatId = currentChatId();
        const messageId = msg.message_id || msg.id;
        if (!chatId || !messageId) return;
        if (isImageMessageAwaitingRepair(msg)) {
            repairRenderedImageMessage(chatUI, msg, rendered).catch(() => {});
        }
        if (isVideoMessageAwaitingRepair(msg)) {
            repairRenderedVideoMessage(chatUI, msg, rendered).catch(() => {});
        }
        if (isEngineeringMode() && msg.status === 'running' && !String(msg.content || '').trim()) {
            ensureEngineeringProcessingIndicator(rendered);
        }
        const existing = getJobRecord(chatId, messageId);
        const handle = record => {
            if (!record) return;
            // 本页正在跑的 run 由 runAgentJob/runMediaJob 直接驱动；main.js 会在切走再切回时
            // 把活跃运行的容器引用搬到新 DOM，这里不能再起第二个轮询把旧容器当成现场。
            if (record.live) return;
            if (record.view?.kind === 'engineering') {
                if (isTerminal(record.view?.status)) {
                    loadTerminalAndApply(record, rendered, chatUI);
                } else {
                    ensureEngineeringProcessingIndicator(rendered);
                    attachEngineeringJob(record, rendered, chatUI);
                }
                return;
            }
            if (isTerminal(record.view?.status)) {
                loadTerminalAndApply(record, rendered, chatUI);
                return;
            }
            attachRunningJob(record, rendered, chatUI);
        };
        if (existing) {
            handle(existing);
            return;
        }
        // 工程消息可能已从 active 列表里被认领/清理，但 history 里仍带着 job id；直接按 id 接回。
        if (msg.engineering_job_id) {
            const record = registerJob({
                id: msg.engineering_job_id,
                kind: 'engineering',
                chatId,
                messageId,
                status: msg.status || 'running',
                createdAt: msg.created_at
            });
            if (record) {
                handle(record);
                return;
            }
        }
        // 旧版工程消息没留下 files / job id：按 chatId + messageId 从任务历史找回交付文件。
        if (engineeringMessageNeedsFileRepair(msg)) {
            repairRenderedEngineeringMessage(chatUI, msg, rendered).catch(() => {});
            return;
        }
        // 历史里显示为 running/recoverable 的消息才值得查后台任务；已完成的消息不打扰。
        if (msg.status !== 'running' && msg.status !== 'recoverable') return;
        if (msg.status === 'running' && !msg.engineering_job_id && isEngineeringMode()) {
            // 旧版工程任务在取消/清理后没有留下 job id，active 里也查不到；标记为中断，避免永远转圈。
            fetchActiveJobs().then(() => {
                if (getJobRecord(chatId, messageId)) return;
                try {
                    const patch = {
                        status: 'interrupted',
                        content: msg.content || '任务已中断。',
                        error_message: '任务已中断'
                    };
                    const updated = window.historyManager?.updateMessage?.(chatId, messageId, patch);
                    const message = updated || window.historyManager?.getMessage?.(chatId, messageId);
                    if (message && rendered?.element?.parentElement && ORIGINAL_DISPLAY_MESSAGE) {
                        const fresh = ORIGINAL_DISPLAY_MESSAGE.call(chatUI, message);
                        rendered.element.replaceWith(fresh.element);
                    }
                } catch (error) {
                    // ignore
                }
            }).catch(() => {});
            return;
        }
        fetchActiveJobs().then(() => handle(getJobRecord(chatId, messageId))).catch(() => {});
    }

    async function loadTerminalAndApply(record, rendered, chatUI) {
        try {
            const full = await getJob(record.view.id, 0, -1, true);
            if (full) applyView(record, full);
        } catch (error) {
            // 取不到完整结果时先保留 durable 恢复态，等下一次进入页面再试，避免用空正文覆盖历史。
            console.warn('[AgentJobClient] 拉取任务结果失败', error);
            return;
        }
        if (!record.view?.result && record.view?.status === 'completed' && record.view?.kind !== 'image') return;
        await applyTerminalJob(record, rendered, chatUI);
    }

    /**
     * 「继续此任务」：不再把整段 checkpoint 说明塞进输入框、当成新的用户消息发出去。
     *
     * 优先接上同一条消息仍在跑的后台任务；没有对应任务时，用同一个 assistant 消息
     * 直接提交续跑任务，checkpoint 只作为模型内部上下文。界面上看到的仍然是
     * 上次中断的那条回答在继续，而不是多出一条长文用户消息。
     */
    async function resumeMessage({ chatId, message, rendered }) {
        if (!message || !chatId) return false;
        const messageId = message.message_id || message.id;
        if (!messageId) return false;
        if (!isLoggedIn() || !refreshAvailability()) return false;
        const chatUI = resolveChatUI();
        const existing = getJobRecord(chatId, messageId);
        if (existing) {
            if (!isTerminal(existing.view?.status)) {
                attachRunningJob(existing, rendered, chatUI);
                return true;
            }
            loadTerminalAndApply(existing, rendered, chatUI);
            return true;
        }
        const resumePrompt = String(message.resume_prompt || '').trim() || buildInternalResumePrompt(message);
        const messages = buildResumeMessages(chatId, messageId);
        messages.push({ role: 'user', content: resumePrompt });
        const payload = {
            messages,
            userMessage: resumePrompt,
            enableThinking: true,
            toolEnabled: true,
            hasAttachments: false,
            contextPack: null,
            toolContext: null,
            // 续跑沿用中断前的交付档位：对话档不要突然拉起并行专家，
            // 研报档也不要降成一段普通回答。
            routingHint: buildCheckpointRoutingHint(message),
            usageTurnId: `resume_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
        };
        let view = null;
        try {
            view = await submitJob('agent', chatId, messageId, payload);
        } catch (error) {
            console.warn('[AgentJobClient] 续跑任务提交失败', error);
            return false;
        }
        const record = getJobRecord(chatId, messageId);
        if (!record || !view) return false;
        await attachRunningJob(record, rendered, chatUI);
        return true;
    }

    function buildCheckpointRoutingHint(message) {
        const events = message?.agent_run?.events;
        if (!Array.isArray(events)) return null;
        const planEvent = events.slice().reverse().find(event => event?.type === 'plan.created');
        const payload = planEvent?.payload || {};
        const routing = payload.routing || {};
        const tier = String(payload.deliverable_tier || routing.tier || '').trim();
        if (!tier) return null;
        return {
            tier,
            dimensions: Array.isArray(routing.dimensions) ? routing.dimensions.slice(0, 24) : [],
            reason: '沿用中断前的档位判定'
        };
    }

    function buildInternalResumePrompt(message) {
        const preview = String(message?.content || '').trim().slice(0, 1200);
        return [
            '继续这个中断的 Agent 任务，从上次中断的位置接着完成；不要重新开始，也不要重复已经完成的检索和写作。',
            preview ? '上次输出预览：' + preview : ''
        ].filter(Boolean).join('\n');
    }

    function buildResumeMessages(chatId, messageId) {
        const history = window.historyManager?.getMessages?.(chatId) || [];
        const result = [];
        for (const item of history) {
            if (item.role !== 'user' && item.role !== 'assistant') continue;
            const id = item.message_id || item.id;
            if (id === messageId) break;
            const content = String(item.content || '').trim();
            if (!content) continue;
            result.push({ role: item.role, content: content.slice(0, 8000) });
        }
        // 续跑只需要最近的上下文；旧对话不要把任务请求撑得过大。
        return result.slice(-16);
    }

    async function resumeAllJobs() {
        if (!isLoggedIn()) return;
        const list = await fetchActiveJobs(true);
        if (!Array.isArray(list)) return;
        for (const view of list) {
            if (!view?.id) continue;
            const record = registerJob(view);
            if (!record) continue;
            if (!isTerminal(view.status)) continue;
            // 历史里已经没有这条消息（会话被删）时不要为它下载整份结果——
            // 作图结果常常是几 MB，白下载还会让任务一直不被认领。
            const message = window.historyManager?.getMessage?.(view.chatId, view.messageId);
            if (!message) continue;
            // active 列表只带元数据；终态结果要单独取一次，才能写回聊天记录。
            try {
                const full = await getJob(view.id, 0, -1, true);
                if (full) applyView(record, full);
            } catch (error) {
                continue;
            }
            // 图片结果超过历史上限时会被替换成占位；压缩后再写入并认领任务。
            await applyTerminalJob(record, null, null);
        }
        // 工程任务要留在历史里让用户自己点开；进入工程模式时更应该先看到欢迎面板，
        // 所以不要用工程任务自动打开会话。
        if (isEngineeringMode()) return;
        const target = list.find(item => item?.status === 'running' && item.kind !== 'engineering')
            || list.find(item => item && item.kind !== 'engineering' && !item.acknowledged);
        if (target?.chatId) {
            const current = currentChatId();
            const currentMessages = window.historyManager?.getMessages?.(current) || [];
            if (current !== target.chatId && currentMessages.length === 0) {
                try {
                    window.historyManager?.setCurrentChatId?.(target.chatId);
                } catch (error) {
                    // ignore
                }
                openHistoryChat(target.chatId);
            }
        }
    }

    function openHistoryChat(chatId) {
        let attempts = 0;
        const escaped = String(chatId || '').replace(/["\\]/g, '\\$&');
        const tryOpen = () => {
            const checkbox = document.querySelector(`.history-checkbox[data-id="${escaped}"]`);
            const item = checkbox?.closest?.('.history-item');
            if (item) {
                item.click();
                return;
            }
            attempts += 1;
            if (attempts < 12) window.setTimeout(tryOpen, 500);
        };
        tryOpen();
    }

    /* ------------------------------------------------------------------ */
    /* 研究型 run：提交后台任务并驱动同一个 ChatUI                           */
    /* ------------------------------------------------------------------ */

    /**
     * 与真实运行使用同一次模型路由来判定交付档位。
     *
     * 之前的实现用本地词表 classify() 预判，词表把「最近几次深空探测的新发现」
     * 这类没有研究关键词的问题判成对话档，于是长任务留在页面里执行；用户退出
     * 网页后页面进程被销毁，任务就中断了。真实运行随后由模型判成研究报告档，
     * 但那时已经没有后台任务可接。这里提前做同一次路由，判档口径与运行完全一致。
     */
    async function decideRunContract(runtime, options) {
        if (!runtime || typeof runtime.decideContract !== 'function') return null;
        try {
            return await runtime.decideContract(options.userMessage, {
                mode: options.toolEnabled === false ? 'chat' : 'agent',
                toolEnabled: options.toolEnabled !== false,
                deepThink: options.enableThinking !== false,
                signal: options.signal,
                client: options.client || runtime.client
            });
        } catch (error) {
            return null;
        }
    }

    function buildRoutingHint(contract) {
        if (!contract || !contract.tier) return null;
        return {
            tier: contract.tier,
            tierLabel: contract.tierLabel || '',
            dimensions: Array.isArray(contract.dimensions) ? contract.dimensions.slice(0, 24) : [],
            reason: String(contract.reason || '').slice(0, 240)
        };
    }

    function shouldRunInBackground(contract, options = {}) {
        // 只有启用工具的研究型运行才需要后台进程；关掉工具的对话档留在页面里，
        // 保持原来的低延迟路径。
        if (options.toolEnabled === false) return false;
        return Boolean(contract && contract.tier && contract.tier !== 'chat');
    }

    function buildAgentPayload(options) {
        return {
            messages: Array.isArray(options.messages) ? options.messages : [],
            userMessage: String(options.userMessage || ''),
            enableThinking: options.enableThinking !== false,
            toolEnabled: options.toolEnabled !== false,
            hasAttachments: Boolean(options.hasAttachments),
            contextPack: options.contextPack || null,
            toolContext: options.toolContext || null,
            runConfig: window.PZM_AGENT_RUN_CONFIG || null,
            agentStyle: window.PZM_AGENT_STYLE || null,
            // 提交前的路由调用已经用这个 turn 计过额度，后台进程复用同一个 turn，
            // 否则一次任务会被算成两次（真实用户额度只有每天 2 次）。
            usageTurnId: String(options.usageTurnId || '')
        };
    }

    function runAgentJob(record, options) {
        const chatUI = resolveChatUI(options.ui) || window.chatUI;
        const job = record.view;
        record.live = true;
        record.container = options.container;
        record.attachedChatUI = chatUI;
        return new Promise((resolve, reject) => {
            let settled = false;
            const finish = (error, value) => {
                if (settled) return;
                settled = true;
                record.live = false;
                if (record.monitor) record.monitor.stop();
                if (error) reject(error);
                else resolve(value);
            };
            const monitor = monitorJob(record, {
                signal: options.signal,
                onView: view => {
                    if (Array.isArray(view.events)) {
                        view.events.forEach(event => applyAgentEvent(chatUI, record.container, event));
                    }
                    applyContent(chatUI, record.container, record, view);
                },
                onTerminal: view => {
                    if (view.status === 'completed') {
                        const result = view.result || {};
                        const content = result.content || view.content || '';
                        if (content) {
                            try {
                                chatUI?.updateContent?.(record.container, content);
                            } catch (error) {
                                // ignore
                            }
                        }
                        finish(null, {
                            content,
                            agent_run: result.agent_run || null,
                            agent_tool_calls: result.tool_calls || null,
                            tool_calls: result.tool_calls || null,
                            finish_reason: 'stop'
                        });
                    } else if (view.status === 'cancelled') {
                        finish(new DOMException('Aborted', 'AbortError'));
                    } else {
                        finish(new Error(view.error || '后台任务执行失败'));
                    }
                },
                onError: error => finish(error)
            });
            record.monitor = monitor;
            if (options.signal) {
                const onAbort = () => {
                    cancelJob(job.id);
                    finish(new DOMException('Aborted', 'AbortError'));
                };
                if (options.signal.aborted) onAbort();
                else options.signal.addEventListener('abort', onAbort, { once: true });
            }
        });
    }


    function runEngineeringJob(record, options) {
        const chatUI = resolveChatUI(options.ui) || window.chatUI;
        const job = record.view;
        record.live = true;
        record.container = options.container;
        record.attachedChatUI = chatUI;
        return new Promise((resolve, reject) => {
            let settled = false;
            const finish = (error, value) => {
                if (settled) return;
                settled = true;
                record.live = false;
                if (record.monitor) record.monitor.stop();
                clearEngineeringProcessingIndicator(record.container);
                if (error) reject(error);
                else resolve(value);
            };
            const monitor = monitorJob(record, {
                signal: options.signal,
                onView: view => {
                    updateEngineeringProcessingTicket(record.container, view);
                    persistEngineeringTicketFields(view);
                },
                onTerminal: view => {
                    persistEngineeringTicketFields(view);
                    upsertEngineeringTicketBadge(record.container, view);
                    if (view.status === 'completed') {
                        const result = view.result || {};
                        const content = cleanEngineeringContent(result.content || view.content || '');
                        const files = Array.isArray(result.files) ? result.files : [];
                        try {
                            chatUI?.updateContent?.(record.container, content);
                        } catch (error) {
                            // ignore
                        }
                        renderEngineeringFiles(record.container, files, view.id);
                        finish(null, { content, files, engineering_job_id: view.id });
                        // main.js 会在 run 返回后落盘正文；再补一次 files/job id，保证重进网页仍能下载。
                        window.setTimeout(() => {
                            try {
                                window.historyManager?.updateMessage?.(view.chatId, view.messageId, {
                                    files,
                                    engineering_job_id: view.id,
                                    ...engineeringTicketFields(view)
                                });
                            } catch (error) {
                                // ignore
                            }
                        }, 0);
                    } else if (view.status === 'cancelled') {
                        finish(new DOMException('Aborted', 'AbortError'));
                    } else {
                        finish(new Error(view.error || '工程任务执行失败'));
                    }
                },
                onError: error => finish(error)
            });
            record.monitor = monitor;
            if (options.signal) {
                const onAbort = () => {
                    cancelJob(job.id);
                    finish(new DOMException('Aborted', 'AbortError'));
                };
                if (options.signal.aborted) onAbort();
                else options.signal.addEventListener('abort', onAbort, { once: true });
            }
        });
    }

    function clearEngineeringRecoveryPlaceholder(record, rendered) {
        if (!isEngineeringMode()) return;
        const view = record.view || {};
        try {
            const message = window.historyManager?.getMessage?.(view.chatId, view.messageId);
            if (!message || String(message.content || '') !== RECOVERY_PLACEHOLDER_TEXT) return;
            window.historyManager.updateMessage(view.chatId, view.messageId, {
                status: 'running',
                content: '',
                resume_prompt: undefined,
                error_message: undefined
            });
            if (rendered?.contentDiv) rendered.contentDiv.textContent = '';
            rendered?.element?.querySelectorAll?.('.agent-recovery-actions').forEach(node => node.remove());
        } catch (error) {
            // ignore
        }
    }

    function attachEngineeringJob(record, rendered, chatUI) {
        clearEngineeringRecoveryPlaceholder(record, rendered);
        ensureEngineeringProcessingIndicator(rendered);
        updateEngineeringProcessingTicket(rendered, record.view);
        persistEngineeringTicketFields(record.view);
        const monitor = monitorJob(record, {
            onView: view => {
                updateEngineeringProcessingTicket(rendered, view);
                persistEngineeringTicketFields(view);
            },
            onTerminal: () => {
                loadTerminalAndApply(record, rendered, chatUI);
            },
            onError: error => {
                console.warn('[AgentJobClient] 工程任务轮询失败', error);
                if (error?.name === 'JobUnavailableError' && /任务不存在/.test(error.message)) {
                    clearEngineeringProcessingIndicator(rendered);
                    try {
                        const patch = { status: 'interrupted', error_message: '任务已结束或清理' };
                        const updated = window.historyManager?.updateMessage?.(record.view.chatId, record.view.messageId, patch);
                        const message = updated || window.historyManager?.getMessage?.(record.view.chatId, record.view.messageId);
                        if (message && rendered?.element?.parentElement) {
                            const fresh = ORIGINAL_DISPLAY_MESSAGE.call(chatUI, message);
                            rendered.element.replaceWith(fresh.element);
                        }
                    } catch (replaceError) {
                        // ignore
                    }
                }
            }
        });
        record.monitor = monitor;
    }

    function installAgentRuntimePatch() {
        const Runtime = window.AgentRuntime;
        if (!Runtime || Runtime.__agentJobPatched) return Boolean(Runtime);
        const originalRun = Runtime.prototype.run;
        Runtime.prototype.run = async function patchedRun(options = {}) {
            if (!refreshAvailability() || !STATE.enabled || !isLoggedIn()) {
                return originalRun.call(this, options);
            }
            const chatId = currentChatId();
            const running = runningAssistantMessage(chatId);
            if (!chatId || !running) {
                return originalRun.call(this, options);
            }
            if (isEngineeringMode()) {
                let submitted = false;
                try {
                    ensureEngineeringProcessingIndicator(options.container);
                    const payload = {
                        userMessage: String(options.userMessage || ''),
                        messages: (Array.isArray(options.messages) ? options.messages : [])
                            .slice(-12)
                            .map(item => ({
                                role: item?.role === 'assistant' ? 'assistant' : 'user',
                                content: typeof item?.content === 'string' ? item.content : ''
                            }))
                            .filter(item => item.content.trim()),
                        taskType: engineeringTaskType(options.userMessage),
                        attachmentContext: String(options.toolContext?.attachmentContext || '').slice(0, 20000)
                    };
                    const view = await submitJob('engineering', chatId, running.messageId, payload);
                    submitted = true;
                    try {
                        // 先把 job id 写进这条 assistant 消息，刷新/重进网页才能接回这条任务。
                        window.historyManager?.updateMessage?.(chatId, running.messageId, {
                            engineering_job_id: view.id,
                            status: 'running',
                            ...engineeringTicketFields(view)
                        });
                    } catch (error) {
                        // ignore
                    }
                    updateEngineeringProcessingTicket(options.container, view);
                    const record = getJobRecord(chatId, running.messageId);
                    if (!record) throw new JobUnavailableError('任务登记失败');
                    return await runEngineeringJob(record, {
                        ui: this.ui,
                        container: options.container,
                        signal: options.signal
                    });
                } catch (error) {
                    clearEngineeringProcessingIndicator(options.container);
                    if (!submitted) return originalRun.call(this, options);
                    throw error;
                }
            }
            // 先判档位再决定在哪里执行。chat 档复用这次判定留在页面；研究档交给后台进程，
            // 页面关掉/刷新都不会中断任务。
            const contract = await decideRunContract(this, options);
            const routingHint = buildRoutingHint(contract);
            if (!shouldRunInBackground(contract, options)) {
                if (contract) this.__predecidedContract = contract;
                return originalRun.call(this, options);
            }
            let submitted = false;
            try {
                const payload = buildAgentPayload(options);
                payload.routingHint = routingHint;
                payload.usageTurnId = String(options.usageTurnId || this.client?.usageTurnId || '');
                const view = await submitJob('agent', chatId, running.messageId, payload);
                submitted = true;
                const record = getJobRecord(chatId, running.messageId);
                if (!record) throw new JobUnavailableError('任务登记失败');
                record.uiOverride = this.ui;
                return await runAgentJob(record, {
                    ui: this.ui,
                    container: options.container,
                    signal: options.signal
                });
            } catch (error) {
                // 只在“任务还没提交成功”时回退到前端执行；任务已经在后台跑起来之后的失败
                // 不能再跑第二遍（会重复消耗模型额度）。
                if (!submitted) {
                    if (contract) this.__predecidedContract = contract;
                    return originalRun.call(this, options);
                }
                throw error;
            }
        };
        Runtime.__agentJobPatched = true;
        return true;
    }

    /* ------------------------------------------------------------------ */
    /* 作图 / 视频：沿用原有 generateImage / generateVideo 的返回契约         */
    /* ------------------------------------------------------------------ */

    function mediaProgressOptions(kind, options) {
        const config = kind === 'video'
            ? (window.VideoGenerationClient?.resolveConfig?.() || {})
            : (window.ImageGenerationClient?.resolveConfig?.() || {});
        return config;
    }

    async function runMediaJob(record, kind, options) {
        const job = record.view;
        record.live = true;
        return new Promise((resolve, reject) => {
            let settled = false;
            const finish = (error, value) => {
                if (settled) return;
                settled = true;
                record.live = false;
                if (record.monitor) record.monitor.stop();
                if (error) reject(error);
                else resolve(value);
            };
            const emit = event => {
                try {
                    options.onProgress?.(event);
                } catch (error) {
                    // ignore
                }
            };
            const startedAt = Number(options.startedAt) || Number(record.view.createdAt) || now();
            const monitor = monitorJob(record, {
                signal: options.signal,
                onView: view => {
                    emit({
                        phase: view.phase || (kind === 'video' ? 'processing' : 'generating'),
                        progress: view.progress,
                        elapsedMs: Math.max(0, now() - startedAt),
                        taskId: view.taskId || job.id
                    });
                },
                onTerminal: view => {
                    if (view.status === 'completed') {
                        const result = view.result || {};
                        finish(null, kind === 'video'
                            ? { content: result.content || '已生成视频。', videos: result.videos || [], taskId: result.taskId || view.taskId || job.id }
                            : { content: result.content || '已生成图片。', images: normalizeJobImages(result.images) });
                    } else if (view.status === 'cancelled') {
                        finish(new DOMException('Aborted', 'AbortError'));
                    } else {
                        finish(new Error(view.error || (kind === 'video' ? '视频生成失败' : '图片生成失败')));
                    }
                },
                onError: error => finish(error)
            });
            record.monitor = monitor;
            if (options.signal) {
                const onAbort = () => {
                    cancelJob(job.id);
                    finish(new DOMException('Aborted', 'AbortError'));
                };
                if (options.signal.aborted) onAbort();
                else options.signal.addEventListener('abort', onAbort, { once: true });
            }
        });
    }

    function installMediaPatches() {
        const Client = window.DeepSeekClient;
        if (!Client || Client.__agentJobMediaPatched) return Boolean(Client);
        const originalImage = Client.prototype.generateImage;
        const originalVideo = Client.prototype.generateVideo;

        Client.prototype.generateImage = async function patchedGenerateImage(options = {}) {
            if (!refreshAvailability() || !STATE.enabled) return originalImage.call(this, options);
            const chatId = currentChatId();
            const running = runningAssistantMessage(chatId);
            if (!chatId || !running) return originalImage.call(this, options);
            const config = mediaProgressOptions('image', options);
            const payload = {
                prompt: options.prompt || '',
                referenceImage: options.referenceImage || '',
                model: options.model || config.model || '',
                size: options.size || config.size || '',
                quality: options.quality || config.quality || '',
                n: options.n || config.n || 1
            };
            let submitted = false;
            try {
                const view = await submitJob('image', chatId, running.messageId, payload);
                submitted = true;
                const record = getJobRecord(chatId, running.messageId);
                if (!record) throw new JobUnavailableError('任务登记失败');
                return await runMediaJob(record, 'image', options);
            } catch (error) {
                if (!submitted) return originalImage.call(this, options);
                throw error;
            }
        };

        Client.prototype.generateVideo = async function patchedGenerateVideo(options = {}) {
            if (!refreshAvailability() || !STATE.enabled) return originalVideo.call(this, options);
            const chatId = currentChatId();
            const running = runningAssistantMessage(chatId);
            if (!chatId || !running) return originalVideo.call(this, options);
            const config = mediaProgressOptions('video', options);
            const payload = {
                prompt: options.prompt || '',
                aspectRatio: options.aspectRatio || config.aspectRatio || ''
            };
            let submitted = false;
            try {
                const view = await submitJob('video', chatId, running.messageId, payload);
                submitted = true;
                const record = getJobRecord(chatId, running.messageId);
                if (!record) throw new JobUnavailableError('任务登记失败');
                return await runMediaJob(record, 'video', options);
            } catch (error) {
                if (!submitted) return originalVideo.call(this, options);
                throw error;
            }
        };
        Client.__agentJobMediaPatched = true;
        return true;
    }

    /* ------------------------------------------------------------------ */
    /* 历史渲染钩子：重新进入网页时恢复现场                                 */
    /* ------------------------------------------------------------------ */

    let ORIGINAL_DISPLAY_MESSAGE = null;

    function installHistoryPatch() {
        const ChatUI = window.ChatUI;
        if (!ChatUI || !window.chatUI || ChatUI.__agentJobHistoryPatched) {
            // ChatUI 的实例方法可能直接挂在实例上；都处理一次。
            if (window.chatUI && !window.chatUI.__agentJobHistoryPatched && !ORIGINAL_DISPLAY_MESSAGE) {
                return installHistoryPatchOnInstance(window.chatUI);
            }
            return Boolean(ORIGINAL_DISPLAY_MESSAGE);
        }
        const original = window.chatUI.displayMessageFromHistory;
        ORIGINAL_DISPLAY_MESSAGE = original.bind(window.chatUI);
        window.chatUI.displayMessageFromHistory = function (msg) {
            const rendered = original.call(this, msg);
            try {
                attachToRenderedMessage(this, msg, rendered);
            } catch (error) {
                console.warn('[AgentJobClient] 恢复后台任务失败', error);
            }
            return rendered;
        };
        ChatUI.__agentJobHistoryPatched = true;
        return true;
    }

    function installHistoryPatchOnInstance(instance) {
        const original = instance.displayMessageFromHistory;
        if (typeof original !== 'function') return false;
        ORIGINAL_DISPLAY_MESSAGE = original.bind(instance);
        instance.displayMessageFromHistory = function (msg) {
            const rendered = original.call(this, msg);
            try {
                attachToRenderedMessage(this, msg, rendered);
            } catch (error) {
                console.warn('[AgentJobClient] 恢复后台任务失败', error);
            }
            return rendered;
        };
        instance.__agentJobHistoryPatched = true;
        return true;
    }

    /* ------------------------------------------------------------------ */
    /* 启动                                                                */
    /* ------------------------------------------------------------------ */

    function start() {
        if (STATE.started) return;
        STATE.started = true;
        resumeAllJobs().catch(() => {});
        window.addEventListener('cipher-login-success', () => {
            STATE.activeLoadedAt = 0;
            resumeAllJobs().catch(() => {});
        });
        window.addEventListener('focus', () => {
            if (isLoggedIn()) resumeAllJobs().catch(() => {});
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) resumeAllJobs().catch(() => {});
        });
        // 登录是异步的：前几次可能还没拿到 token，低频重试到拿到为止。
        let attempts = 0;
        const timer = setInterval(() => {
            attempts += 1;
            if (isLoggedIn()) {
                clearInterval(timer);
                resumeAllJobs().catch(() => {});
            } else if (attempts >= 30) {
                clearInterval(timer);
            }
        }, RESUME_RETRY_MS);
        console.log('[AgentJobClient] 后台任务客户端已加载');
    }

    // 补丁必须在 main.js 的初始化之前就位：脚本按 modules.js 顺序在 main.js 之前加载，
    // 这里立刻安装，DOM 是否就绪不影响补丁本身。
    installAgentRuntimePatch();
    installMediaPatches();
    installHistoryPatch();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
        start();
    }

    window.PZMEngineeringFiles = {
        render: renderEngineeringFiles,
        download: downloadEngineeringFile,
        preview: openEngineeringPreview,
        closePreview: closeFilePreview
    };

    window.AgentJobClient = {
        submit: submitJob,
        get: getJob,
        active: fetchActiveJobs,
        history: fetchJobHistory,
        tickets: fetchEngineeringTickets,
        resume: resumeAllJobs,
        resumeMessage,
        cancel: cancelJob,
        isEnabled: () => STATE.enabled,
        getJobForMessage: (chatId, messageId) => getJobRecord(chatId, messageId)?.view || null,
        _state: STATE
    };
})();
