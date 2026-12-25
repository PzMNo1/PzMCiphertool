/**
 * HistoryManager - 聊天历史管理模块
 * 负责聊天历史的增删改查、localStorage 缓存和后端账号同步
 */

class HistoryManager {
    constructor() {
        this.LEGACY_STORAGE_KEY = 'chatHistory';
        this.LEGACY_CURRENT_CHAT_KEY = 'currentChatId';
        this.ENGINEERING_MODE_KEY = 'pzm_agent_engineering_mode_v1';
        this.MAX_REASONING_CHARS = 8000;
        this.MAX_TOOL_ARGUMENT_CHARS = 800;
        this.MAX_AGENT_EVENTS = 400;
        this.TIGHT_AGENT_EVENTS = 240;
        this.MINIMAL_AGENT_EVENTS = 120;
        this.MAX_AGENT_EVIDENCE = 64;
        this.MAX_AGENT_TOOL_RESULTS = 36;
        this.MAX_STORED_CONTENT_CHARS = 260000;
        this.MAX_STORED_IMAGE_URL_CHARS = 4200000;
        // 用户上传图片的气泡预览：只存压缩后的轻量 data URL，原图 blob URL 不进历史。
        this.MAX_STORED_ATTACHMENT_PREVIEW_CHARS = 420000;
        this.backendSyncTimer = null;
        this.backendSyncPromise = null;
        this.backendSyncScope = '';
        this.syncedAccount = '';
        this.localWriteRevision = 0;
        this.backendPushPromise = Promise.resolve();
        // 删除是永久意图：会话 id 不会复用，标记保留到用户显式重新导入同名会话为止。
        // 只设总量上限，避免极端情况下无限增长；超出时丢弃最早的标记。
        this.MAX_DELETED_CHAT_IDS = 10000;
        this.BACKEND_SYNC_DELAY_MS = 1200;
    }

    getAccountScope() {
        try {
            const user = window.CipherAuth?.getUser?.() || null;
            const account = String(user?.phone || user?.username || user?.email || '').trim();
            return account ? `u:${account}` : 'guest';
        } catch (error) {
            return 'guest';
        }
    }

    isEngineeringMode() {
        try {
            return localStorage.getItem(this.ENGINEERING_MODE_KEY) === '1';
        } catch (error) {
            return false;
        }
    }

    setEngineeringMode(enabled) {
        try {
            localStorage.setItem(this.ENGINEERING_MODE_KEY, enabled ? '1' : '0');
        } catch (error) {
            // Local storage may be unavailable; keep the previous mode.
        }
        return this.isEngineeringMode();
    }

    getModeStorageKey(engineering) {
        const scope = this.getAccountScope();
        return engineering ? `chatHistory::${scope}::engineering` : `chatHistory::${scope}`;
    }

    getModeCurrentChatKey(engineering) {
        const scope = this.getAccountScope();
        return engineering ? `currentChatId::${scope}::engineering` : `currentChatId::${scope}`;
    }

    get STORAGE_KEY() {
        return this.getModeStorageKey(this.isEngineeringMode());
    }

    get CURRENT_CHAT_KEY() {
        return this.getModeCurrentChatKey(this.isEngineeringMode());
    }

    get REMOTE_VERSION_KEY() {
        return `chatHistoryRemoteVersion::${this.getAccountScope()}`;
    }

    get PENDING_WRITE_KEY() {
        return `chatHistoryPendingWrite::${this.getAccountScope()}`;
    }

    markLocalWritePending() {
        this.localWriteRevision += 1;
        try {
            localStorage.setItem(this.PENDING_WRITE_KEY, '1');
        } catch (error) {
            // 仅影响同步判断，写不进去就退回每次全量校验。
        }
    }

    clearLocalWritePending() {
        try {
            localStorage.removeItem(this.PENDING_WRITE_KEY);
        } catch (error) {
            // Ignore storage failures.
        }
    }

    hasPendingLocalWrites() {
        try {
            return localStorage.getItem(this.PENDING_WRITE_KEY) === '1';
        } catch (error) {
            return true;
        }
    }

    readCachedRemoteVersion() {
        try {
            return localStorage.getItem(this.REMOTE_VERSION_KEY);
        } catch (error) {
            return null;
        }
    }

    cacheRemoteVersion(version) {
        if (version === null || version === undefined) return;
        const value = String(version).trim();
        if (!value) return;
        try {
            localStorage.setItem(this.REMOTE_VERSION_KEY, value);
        } catch (error) {
            // 版本只是加速标记，写入失败时下次重新校验即可。
        }
    }

    hasLocalHistoryCache() {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            if (!raw) return false;
            const trimmed = raw.trim();
            // 历史只会通过 JSON.stringify 写入，空历史固定是 "{}"；避免为此解析整份大历史。
            return trimmed.length > 2 && trimmed !== '{}';
        } catch (error) {
            return false;
        }
    }

    readHistoryByMode(engineering) {
        let history = localStorage.getItem(this.getModeStorageKey(engineering));
        if (history && !engineering) {
            try {
                localStorage.removeItem(this.LEGACY_STORAGE_KEY);
            } catch (error) {
                // Ignore stale legacy cleanup failures.
            }
        }
        if (!history && !engineering && this.getAccountScope() !== 'guest') {
            const legacy = localStorage.getItem(this.LEGACY_STORAGE_KEY);
            if (legacy) {
                history = this.migrateLegacyHistory(legacy) || legacy;
            }
        }
        if (!history) return {};
        try {
            const parsed = JSON.parse(history) || {};
            // 防御旧标签页/旧缓存把已删除会话重新写回本地：内存视图同样过滤删除标记。
            const deleted = this.readDeletedChatIds();
            Object.keys(deleted).forEach(chatId => {
                if (parsed[chatId]) delete parsed[chatId];
            });
            return parsed;
        } catch (error) {
            console.warn('Failed to parse chat history; starting with an empty history.', error);
            return {};
        }
    }

    getChatHistory() {
        return this.readHistoryByMode(this.isEngineeringMode());
    }

    get DELETED_CHAT_IDS_KEY() {
        return `deletedChatIds::${this.getAccountScope()}`;
    }

    /**
     * 读取本账号的“已删除会话”标记。
     *
     * 后端历史是一整包 JSON，没有按会话删除的能力；如果删除只写本地、推送前用户关掉页面，
     * 下次 syncFromBackend 里的 mergeHistory 会把远端旧会话重新并回本地，表现就是聊天删了又回来。
     * 这里把删除过的 chatId 记在本地下，mergeHistory 永远不再从远端恢复这些会话。
     * 局限：标记只在本浏览器；同一账号换设备时，另一台没有标记的设备仍可能把旧副本推回来，
     * 彻底解决需要后端支持按会话墓碑/删除接口。
     */
    readDeletedChatIds() {
        let deleted = {};
        try {
            const raw = localStorage.getItem(this.DELETED_CHAT_IDS_KEY);
            deleted = raw ? JSON.parse(raw) : {};
        } catch (error) {
            // 损坏的标记直接清掉，否则会静默失去全部删除保护；本地删除结果仍在历史里。
            try {
                localStorage.removeItem(this.DELETED_CHAT_IDS_KEY);
            } catch (removeError) {
                // Ignore storage failures.
            }
            return {};
        }
        if (!deleted || typeof deleted !== 'object' || Array.isArray(deleted)) {
            try {
                localStorage.removeItem(this.DELETED_CHAT_IDS_KEY);
            } catch (removeError) {
                // Ignore storage failures.
            }
            return {};
        }
        const ids = Object.keys(deleted);
        let changed = false;
        if (ids.length > this.MAX_DELETED_CHAT_IDS) {
            ids.sort((a, b) => (Number(deleted[a]) || 0) - (Number(deleted[b]) || 0));
            ids.slice(0, ids.length - this.MAX_DELETED_CHAT_IDS).forEach(chatId => {
                delete deleted[chatId];
                changed = true;
            });
        }
        if (changed) this.writeDeletedChatIds(deleted);
        return deleted;
    }

    writeDeletedChatIds(deleted) {
        try {
            if (!deleted || !Object.keys(deleted).length) {
                localStorage.removeItem(this.DELETED_CHAT_IDS_KEY);
                return;
            }
            localStorage.setItem(this.DELETED_CHAT_IDS_KEY, JSON.stringify(deleted));
        } catch (error) {
            // 标记写不进去时仍以本地删除为准；下次同步最多退回旧行为。
        }
    }

    normalizeChatIds(chatIds) {
        return (Array.isArray(chatIds) ? chatIds : [])
            .filter(id => id !== null && id !== undefined && String(id).trim())
            .map(id => String(id).trim());
    }

    markChatsDeleted(chatIds, deletedAt = Date.now()) {
        const ids = this.normalizeChatIds(chatIds);
        if (!ids.length) return;
        const deleted = this.readDeletedChatIds();
        ids.forEach(chatId => {
            if (!deleted[chatId]) deleted[chatId] = deletedAt;
        });
        this.writeDeletedChatIds(deleted);
    }

    clearChatDeletion(chatIds) {
        const ids = this.normalizeChatIds(chatIds);
        if (!ids.length) return;
        const deleted = this.readDeletedChatIds();
        let changed = false;
        ids.forEach(chatId => {
            if (Object.prototype.hasOwnProperty.call(deleted, chatId)) {
                delete deleted[chatId];
                changed = true;
            }
        });
        if (changed) this.writeDeletedChatIds(deleted);
    }

    isChatDeleted(chatId) {
        const key = String(chatId || '');
        if (!key) return false;
        return Object.prototype.hasOwnProperty.call(this.readDeletedChatIds(), key);
    }

    combineHistories(normal, engineering) {
        const combined = {};
        Object.entries(normal || {}).forEach(([chatId, chat]) => {
            if (!chat || typeof chat !== 'object') return;
            const { engineeringMode, ...rest } = chat;
            combined[chatId] = rest;
        });
        Object.entries(engineering || {}).forEach(([chatId, chat]) => {
            if (!chat || typeof chat !== 'object') return;
            combined[chatId] = { ...chat, engineeringMode: true };
        });
        return combined;
    }

    splitCombinedHistory(combined) {
        const normal = {};
        const engineering = {};
        Object.entries(combined || {}).forEach(([chatId, chat]) => {
            if (!chat || typeof chat !== 'object') return;
            if (chat.engineeringMode === true) {
                const copy = { ...chat };
                delete copy.engineeringMode;
                engineering[chatId] = copy;
            } else {
                normal[chatId] = chat;
            }
        });
        return { normal, engineering };
    }

    buildCombinedHistory() {
        return this.combineHistories(this.readHistoryByMode(false), this.readHistoryByMode(true));
    }

    migrateLegacyHistory(legacy) {
        const storageKey = this.getModeStorageKey(false);
        const currentKey = this.getModeCurrentChatKey(false);
        try {
            // 旧版共享历史的键只迁移一次，先删旧键再写新键，避免双份数据撑爆 localStorage。
            localStorage.removeItem(this.LEGACY_STORAGE_KEY);
            localStorage.setItem(storageKey, legacy);
        } catch (error) {
            try {
                if (!localStorage.getItem(this.LEGACY_STORAGE_KEY)) {
                    localStorage.setItem(this.LEGACY_STORAGE_KEY, legacy);
                }
            } catch (restoreError) {
                // Ignore restore failures; the legacy history is still available in memory.
            }
            console.warn('Failed to migrate legacy chat history.', error);
            return null;
        }

        try {
            const legacyCurrent = localStorage.getItem(this.LEGACY_CURRENT_CHAT_KEY);
            if (legacyCurrent && !localStorage.getItem(currentKey)) {
                localStorage.setItem(currentKey, legacyCurrent);
            }
            localStorage.removeItem(this.LEGACY_CURRENT_CHAT_KEY);
        } catch (error) {
            console.warn('Failed to migrate legacy chat pointer.', error);
        }
        return localStorage.getItem(storageKey);
    }

    resolveBackendHistoryUrl() {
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
        return `${base}/api/chat/history/me`;
    }

    getBackendAuthHeaders() {
        try {
            return window.CipherAuth?.getAuthHeaders?.() || {};
        } catch (error) {
            return {};
        }
    }

    resolveBackendHistoryVersionUrl() {
        return `${this.resolveBackendHistoryUrl()}/version`;
    }

    async fetchBackendHistoryVersion() {
        if (!window.CipherAuth?.getUser?.()?.token) return null;
        try {
            const response = await fetch(this.resolveBackendHistoryVersionUrl(), {
                headers: this.getBackendAuthHeaders()
            });
            if (!response.ok) return null;
            const result = await response.json();
            return result?.success ? String(result.data || '') : null;
        } catch (error) {
            return null;
        }
    }

    async syncFromBackend(options = {}) {
        const force = Boolean(options.force);
        const checkVersion = Boolean(options.checkVersion);
        const user = window.CipherAuth?.getUser?.() || null;
        if (!user?.token) return { remoteChanged: false, reason: 'anonymous' };
        const account = String(user.phone || user.username || user.email || '').trim();
        const scope = this.getAccountScope();
        const isStale = () => this.getAccountScope() !== scope;
        if (account && this.syncedAccount && this.syncedAccount !== account) {
            this.syncedAccount = '';
        }
        if (!force && !checkVersion && account && this.syncedAccount === account) {
            return { remoteChanged: false, reason: 'synced' };
        }
        if (this.backendSyncPromise) {
            const pending = this.backendSyncPromise;
            if (this.backendSyncScope === scope) return pending;
            // 账号已切换：等旧请求收尾（它不会写当前账号的数据），再按新账号同步。
            await pending.catch(() => {});
            if (this.backendSyncPromise && this.backendSyncScope === scope) {
                return this.backendSyncPromise;
            }
        }
        this.backendSyncScope = scope;
        const promise = (async () => {
            try {
                let checkedVersion = null;
                if (checkVersion && !force) {
                    const version = await this.fetchBackendHistoryVersion();
                    if (isStale()) return { remoteChanged: false, reason: 'account-changed' };
                    if (version !== null
                        && version === this.readCachedRemoteVersion()
                        && this.hasLocalHistoryCache()
                        && !this.hasPendingLocalWrites()) {
                        if (account) this.syncedAccount = account;
                        return { remoteChanged: false, reason: 'unchanged' };
                    }
                    checkedVersion = version;
                }
                const response = await fetch(this.resolveBackendHistoryUrl(), {
                    headers: this.getBackendAuthHeaders()
                });
                if (!response.ok) return { remoteChanged: false, reason: 'http' };
                const result = await response.json();
                if (!result?.success) return { remoteChanged: false, reason: 'result' };
                if (isStale()) return { remoteChanged: false, reason: 'account-changed' };
                if (account) this.syncedAccount = account;
                const remote = result.data;
                const currentEngineering = this.isEngineeringMode();
                const localNormal = this.readHistoryByMode(false);
                const localEngineering = this.readHistoryByMode(true);
                if (remote && typeof remote === 'object' && Object.keys(remote).length > 0) {
                    const remoteSplit = this.splitCombinedHistory(remote);
                    const mergedNormal = this.mergeHistory(localNormal, remoteSplit.normal);
                    const mergedEngineering = this.mergeHistory(localEngineering, remoteSplit.engineering);
                    if (!this.storeHistoryLocallyForMode(false, mergedNormal)
                        || !this.storeHistoryLocallyForMode(true, mergedEngineering)) {
                        return { remoteChanged: false, reason: 'storage' };
                    }
                    const currentBefore = currentEngineering
                        ? this.summarizeHistory(localEngineering)
                        : this.summarizeHistory(localNormal);
                    const currentAfter = currentEngineering
                        ? this.summarizeHistory(mergedEngineering)
                        : this.summarizeHistory(mergedNormal);
                    const mergedCombined = this.combineHistories(mergedNormal, mergedEngineering);
                    if (checkedVersion !== null) this.cacheRemoteVersion(checkedVersion);
                    // 只比消息数/最新时间会漏掉“空会话”删除：键集合不同也必须把修正后的历史推回去。
                    if (this.summarizeHistory(mergedCombined) !== this.summarizeHistory(remote)
                        || Object.keys(mergedCombined).length !== Object.keys(remote).length) {
                        this.scheduleBackendSync();
                    }
                    localStorage.removeItem(this.LEGACY_STORAGE_KEY);
                    if (checkedVersion === null) {
                        const version = await this.fetchBackendHistoryVersion();
                        if (isStale()) return { remoteChanged: false, reason: 'account-changed' };
                        this.cacheRemoteVersion(version);
                    }
                    return { remoteChanged: currentAfter !== currentBefore, hasRemote: true };
                }
                if (isStale()) return { remoteChanged: false, reason: 'account-changed' };
                const local = this.buildCombinedHistory();
                let pushed = false;
                if (Object.keys(local).length) {
                    try {
                        pushed = await this.pushCombinedHistoryToBackend();
                    } catch (error) {
                        // Keep local history when the initial upload fails.
                    }
                }
                if (isStale()) return { remoteChanged: false, reason: 'account-changed' };
                if (!pushed && checkedVersion !== null) this.cacheRemoteVersion(checkedVersion);
                if (!pushed && checkedVersion === null && !this.readCachedRemoteVersion()) {
                    const version = await this.fetchBackendHistoryVersion();
                    if (isStale()) return { remoteChanged: false, reason: 'account-changed' };
                    this.cacheRemoteVersion(version);
                }
                return { remoteChanged: false, hasRemote: false };
            } catch (error) {
                return { remoteChanged: false, reason: 'error' };
            }
        })();
        this.backendSyncPromise = promise;
        promise.finally(() => {
            if (this.backendSyncPromise === promise) {
                this.backendSyncPromise = null;
                this.backendSyncScope = '';
            }
        });
        return promise;
    }

    pushCombinedHistoryToBackend(unsavedCurrentHistory = null, options = {}) {
        if (!window.CipherAuth?.getUser?.()?.token) return Promise.resolve(false);
        const scope = this.getAccountScope();
        // 串行化整包推送：删除后的推送必须排在删除前的旧推送之后，避免旧快照后到覆盖删除结果。
        // 排队期间切号：丢弃旧账号的载荷，绝不能用新账号的 token 推旧账号历史。
        const request = () => {
            if (this.getAccountScope() !== scope) return false;
            return this.sendCombinedHistoryToBackend(unsavedCurrentHistory, options);
        };
        const queued = this.backendPushPromise.then(request, request);
        this.backendPushPromise = queued.then(() => undefined, () => undefined);
        return queued;
    }

    async sendCombinedHistoryToBackend(unsavedCurrentHistory = null, options = {}) {
        if (!window.CipherAuth?.getUser?.()?.token) return false;
        const scope = this.getAccountScope();
        const revision = this.localWriteRevision;
        let payload;
        if (unsavedCurrentHistory && typeof unsavedCurrentHistory === 'object') {
            const engineering = this.isEngineeringMode();
            payload = this.combineHistories(
                engineering ? this.readHistoryByMode(false) : unsavedCurrentHistory,
                engineering ? unsavedCurrentHistory : this.readHistoryByMode(true)
            );
        } else {
            payload = this.buildCombinedHistory();
        }
        if (this.getAccountScope() !== scope) return false;
        try {
            const send = keepalive => fetch(this.resolveBackendHistoryUrl(), {
                method: 'POST',
                headers: {
                    ...this.getBackendAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ history: payload }),
                keepalive: Boolean(keepalive)
            });
            let response;
            try {
                response = await send(options.keepalive);
            } catch (error) {
                // keepalive 请求体上限约 64KB；超限时退回普通请求，别把这次推送直接丢掉。
                if (!options.keepalive) throw error;
                response = await send(false);
            }
            if (!response.ok) return false;
            // 请求期间退出登录/切号：结果属于旧账号，不能写进当前账号的版本和待推送状态。
            if (this.getAccountScope() !== scope) return false;
            const result = await response.json().catch(() => null);
            if (result?.data) this.cacheRemoteVersion(result.data);
            if (revision === this.localWriteRevision) this.clearLocalWritePending();
            return true;
        } catch (error) {
            return false;
        }
    }

    async pushHistoryToBackend(history, options = {}) {
        // 账号历史是一个整包；这里始终推送普通 + 工程两套，避免互相覆盖。
        return this.pushCombinedHistoryToBackend(
            history && typeof history === 'object' ? history : null,
            options
        );
    }

    scheduleBackendSync(history) {
        if (!window.CipherAuth?.getUser?.()?.token) return;
        const scope = this.getAccountScope();
        if (this.backendSyncTimer) {
            clearTimeout(this.backendSyncTimer);
        }
        this.backendSyncTimer = setTimeout(() => {
            this.backendSyncTimer = null;
            // 延迟期间退出登录或切号：不要用新账号的 token 推旧账号的历史。
            if (this.getAccountScope() !== scope) return;
            this.pushCombinedHistoryToBackend(
                history && typeof history === 'object' ? history : null
            );
        }, this.BACKEND_SYNC_DELAY_MS);
    }

    hasPendingBackendSync() {
        return Boolean(this.backendSyncTimer);
    }

    /**
     * 立即推送当前历史（不等防抖），并取消已排队的延迟推送。
     * 删除会话后调用它，避免用户紧接着退出网页时删除结果还没发到后端。
     */
    flushBackendSync(options = {}) {
        if (!window.CipherAuth?.getUser?.()?.token) return Promise.resolve(false);
        const scope = this.getAccountScope();
        if (this.backendSyncTimer) {
            clearTimeout(this.backendSyncTimer);
            this.backendSyncTimer = null;
        }
        const unsaved = options.unsavedCurrentHistory && typeof options.unsavedCurrentHistory === 'object'
            ? options.unsavedCurrentHistory
            : null;
        return this.pushCombinedHistoryToBackend(unsaved, options).then(saved => {
            // 排队期间切号时 pushCombinedHistoryToBackend 会以 false 丢弃旧账号载荷；
            // 这时不能把旧账号快照排成重试，否则会用新账号 token 推旧历史。
            if (!saved && options.retryOnFailure !== false && this.getAccountScope() === scope) {
                this.scheduleBackendSync(unsaved);
            }
            return saved;
        });
    }

    saveChatHistory(chatId, title, messages = []) {

        const history = this.getChatHistory();
        // 显式保存/重建同名会话（如导入）时解除删除标记，之后才允许从远端恢复。
        this.clearChatDeletion([chatId]);
        history[chatId] = {
            id: chatId,
            title: title || `对话 ${Object.keys(history).length + 1}`,
            messages: Array.isArray(messages)
                ? messages.map(message => this.prepareMessageForStorage(message))
                : [],
            timestamp: Date.now()
        };
        return this.persistHistory(history);
    }


    getCurrentChatId() {
        return localStorage.getItem(this.CURRENT_CHAT_KEY);
    }

    setCurrentChatId(chatId) {
        localStorage.setItem(this.CURRENT_CHAT_KEY, chatId);
    }

    clearCurrentChatId() {
        try {
            localStorage.removeItem(this.CURRENT_CHAT_KEY);
        } catch (error) {
            // Ignore unavailable storage.
        }
    }

    createNewChat() {
        const chatId = (this.isEngineeringMode() ? 'eng_chat_' : 'chat_') + Date.now();
        this.setCurrentChatId(chatId);
        return chatId;
    }

    createMessageId(role = 'message') {
        const prefix = String(role || 'message').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'message';
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 8)}`;
    }

    getMessages(chatId) {
        const history = this.getChatHistory();
        return history[chatId]?.messages || [];
    }

    addMessage(chatId, message) {
        const history = this.getChatHistory();
        // 会话已删除后，迟到的运行回调不允许把它重新建出来（删除优先）。
        if (!history[chatId] && this.isChatDeleted(chatId)) return false;
        const storedMessage = this.prepareMessageForStorage(message);

        if (!history[chatId]) {
            // 如果聊天不存在，创建新的
            const titleText = this.getMessageTitleText(message);
            const title = message.role === 'user'
                ? (titleText.length > 20 ? titleText.substring(0, 20) + '...' : titleText)
                : '新对话';
            history[chatId] = {
                id: chatId,
                title: title,
                messages: [],
                timestamp: Date.now()
            };
        }

        history[chatId].messages.push(storedMessage);
        const messageIndex = history[chatId].messages.length - 1;
        if (storedMessage.agent_run?.runId) {
            storedMessage.agent_run_id = storedMessage.agent_run.runId;

        }
        history[chatId].timestamp = Date.now();

        // 如果是第一条用户消息，更新标题
        if (storedMessage.role === 'user') {
            const userMessages = history[chatId].messages.filter(m => m.role === 'user');
            if (userMessages.length === 1) {
                const titleText = this.getMessageTitleText(storedMessage);
                history[chatId].title = titleText.length > 20
                    ? titleText.substring(0, 20) + '...'
                    : titleText;
            }
        }

        return this.persistHistory(history);
    }

    getMessage(chatId, messageId) {
        const messages = this.getMessages(chatId);
        const key = String(messageId || '');
        return messages.find(message => String(message?.message_id || message?.id || '') === key) || null;
    }

    updateMessage(chatId, messageId, patch = {}) {
        if (!chatId || !messageId) return null;
        const history = this.getChatHistory();
        const chat = history[chatId];
        if (!chat || !Array.isArray(chat.messages)) return null;

        const key = String(messageId);
        const index = chat.messages.findIndex(message => String(message?.message_id || message?.id || '') === key);
        if (index < 0) return null;

        const existing = chat.messages[index] || {};
        const merged = {
            ...existing,
            ...(patch || {}),
            id: existing.id || patch.id || key,
            message_id: existing.message_id || patch.message_id || key,
            role: patch.role || existing.role || 'assistant',
            created_at: existing.created_at || patch.created_at || Date.now(),
            updated_at: Date.now()
        };
        const storedMessage = this.prepareMessageForStorage(merged);
        chat.messages[index] = storedMessage;
        if (storedMessage.agent_run?.runId) {
            storedMessage.agent_run_id = storedMessage.agent_run.runId;
        }
        chat.timestamp = Date.now();
        this.persistHistory(history);
        return storedMessage;
    }

    getChatMode(chatId) {
        if (!chatId) return undefined;
        const chat = this.getChatHistory()[chatId];
        if (!chat || typeof chat !== 'object') return undefined;
        if (chat.mode === 'image' || chat.mode === 'video' || chat.mode === '') return chat.mode;
        return undefined;
    }

    setChatMode(chatId, mode) {
        if (!chatId) return false;
        const normalized = mode === 'image' || mode === 'video' ? mode : '';
        const history = this.getChatHistory();
        const chat = history[chatId];
        if (!chat || typeof chat !== 'object') return false;
        if (chat.mode === normalized) return true;
        chat.mode = normalized;
        return this.persistHistory(history);
    }

    deleteChats(chatIds) {
        const ids = this.normalizeChatIds(chatIds);
        const history = this.getChatHistory();
        const currentChatId = this.getCurrentChatId();
        let currentChatDeleted = false;

        ids.forEach(chatId => {
            if (chatId === currentChatId) {
                currentChatDeleted = true;
            }
            delete history[chatId];
        });

        // 先记删除标记：即使随后推送失败，mergeHistory 也不会把远端旧会话并回来。
        this.markChatsDeleted(ids);
        const saved = this.persistHistory(history);

        if (currentChatDeleted) {
            // 切换到最新的聊天
            const remainingIds = Object.keys(history).sort((a, b) =>
                history[b].timestamp - history[a].timestamp
            );
            if (remainingIds.length > 0) {
                this.setCurrentChatId(remainingIds[0]);
            } else {
                localStorage.removeItem(this.CURRENT_CHAT_KEY);
            }
        }

        // 删除必须立即落库，不能只依赖 1.2s 防抖：用户习惯删完就退出网页。
        if (ids.length > 0) {
            this.flushBackendSync({ unsavedCurrentHistory: saved ? null : history });
        }

        return currentChatDeleted;
    }

    searchHistory(query) {
        if (!query.trim()) {
            return this.getChatHistory();
        }

        const history = this.getChatHistory();
        const filtered = {};
        const lowerQuery = query.toLowerCase();

        Object.entries(history).forEach(([id, chat]) => {
            // 搜索标题
            if (chat.title.toLowerCase().includes(lowerQuery)) {
                filtered[id] = chat;
                return;
            }
            // 搜索消息内容
            for (const msg of chat.messages) {
                const contentText = this.getMessageTitleText(msg).toLowerCase();
                if (contentText && contentText.includes(lowerQuery)) {
                    filtered[id] = chat;
                    break;
                }
            }
        });

        return filtered;
    }

    getSortedHistory(history = null) {
        const data = history || this.getChatHistory();
        return Object.values(data).sort((a, b) => b.timestamp - a.timestamp);
    }

    findEmptyChat() {
        const history = this.getChatHistory();
        return Object.keys(history).find(id => {
            const chat = history[id];
            return !chat.messages || chat.messages.length === 0;
        }) || null;
    }

    importChats(chats = []) {
        const history = this.getChatHistory();
        const importedIds = [];

        chats.forEach((chat, index) => {
            const baseId = String(chat.id || '').trim();
            let chatId = baseId && !history[baseId] ? baseId : `imported_${Date.now()}_${index}`;
            while (history[chatId]) {
                chatId = `imported_${Date.now()}_${index}_${Math.random().toString(16).slice(2, 8)}`;
            }

            const messages = Array.isArray(chat.messages)
                ? chat.messages.map(message => this.prepareMessageForStorage(message))
                : [];
            history[chatId] = {
                id: chatId,
                title: chat.title || `导入会话 ${Object.keys(history).length + 1}`,
                messages,
                timestamp: Number(chat.timestamp) || Date.now(),
                imported_at: Date.now(),
                imported_from: baseId || null
            };

            importedIds.push(chatId);
        });

        this.persistHistory(history);
        if (importedIds.length > 0) {
            this.clearChatDeletion(importedIds);
            this.setCurrentChatId(importedIds[0]);
        }
        return importedIds;
    }

    persistHistory(history) {
        this.markLocalWritePending();
        const payload = history && typeof history === 'object' ? history : {};
        let saved = this.tryPersistHistory(payload);
        if (!saved) {
            const compacted = this.buildQuotaSafeHistory(payload, true);
            if (compacted) saved = this.tryPersistHistory(compacted);
        }
        if (!saved) {
            const stripped = this.buildQuotaSafeHistory(payload, false);
            if (stripped) saved = this.tryPersistHistory(stripped);
        }
        if (!saved) {
            console.warn('Chat history was not persisted to local storage: quota exceeded.');
        }
        this.scheduleBackendSync(saved ? null : payload);
        return saved;
    }

    storeHistoryLocally(history) {
        return this.storeHistoryLocallyForMode(this.isEngineeringMode(), history);
    }

    storeHistoryLocallyForMode(engineering, history) {
        if (this.tryPersistHistoryForMode(engineering, history)) return true;
        const compacted = this.buildQuotaSafeHistory(history, true);
        if (compacted && this.tryPersistHistoryForMode(engineering, compacted)) return true;
        const stripped = this.buildQuotaSafeHistory(history, false);
        if (stripped && this.tryPersistHistoryForMode(engineering, stripped)) return true;
        return false;
    }

    mergeHistory(local, remote) {
        const left = local && typeof local === 'object' ? local : {};
        const right = remote && typeof remote === 'object' ? remote : {};
        const deletedChats = this.readDeletedChatIds();
        const merged = {};
        new Set([...Object.keys(left), ...Object.keys(right)]).forEach(chatId => {
            const a = left[chatId];
            const b = right[chatId];
            if (!a && !b) return;
            if (!a) {
                // 本地已删除的会话不能被远端旧快照复活。
                if (deletedChats[chatId]) return;
                merged[chatId] = b;
                return;
            }
            if (!b) {
                merged[chatId] = a;
                return;
            }
            const base = (Number(a.timestamp) || 0) >= (Number(b.timestamp) || 0) ? a : b;
            const byKey = new Map();
            [...(a.messages || []), ...(b.messages || [])].forEach(message => {
                const key = message?.message_id || message?.id
                    || `${message?.role || 'message'}:${message?.created_at || ''}:${message?.content || ''}`;
                const existing = byKey.get(key);
                if (!existing) {
                    byKey.set(key, message);
                    return;
                }
                byKey.set(key, this.pickMoreCompleteMessage(existing, message));
            });
            merged[chatId] = {
                ...base,
                messages: Array.from(byKey.values()).sort((x, y) =>
                    (Number(x.created_at) || 0) - (Number(y.created_at) || 0)),
                timestamp: Math.max(Number(a.timestamp) || 0, Number(b.timestamp) || 0)
            };
        });
        return merged;
    }

    /**
     * 合并同一 message_id 的两份历史时，优先保留「真的跑完/有结果」的那份。
     *
     * 之前只比较 running 和 updated_at：本地 durable checkpoint 把一条消息
     * 标成 recoverable 占位文后，updated_at 是刚刚，于是它会盖掉远端更早但
     * 已经 completed、带视频/图片的同一消息；随后整包推回后端，视频就永久
     * 丢了。这里按「状态 + 结果完整度」排序，最后才比时间，占位文不能再赢。
     */
    pickMoreCompleteMessage(a, b) {
        const scoreOf = message => {
            const status = message?.status;
            let score = 0;
            if (status === 'completed') score += 40;
            else if (status === 'error' || status === 'interrupted') score += 30;
            else if (status === 'recoverable') score += 20;
            else if (status === 'running' || status === 'aborting') score += 10;
            const images = Array.isArray(message?.images)
                ? message.images.filter(image => image?.url).length : 0;
            const videos = Array.isArray(message?.videos) ? message.videos.length : 0;
            const files = Array.isArray(message?.files) ? message.files.length : 0;
            if (images) score += 8;
            if (videos) score += 8;
            if (files) score += 4;
            if (String(message?.content || '').trim()) score += 4;
            return score;
        };
        const aScore = scoreOf(a);
        const bScore = scoreOf(b);
        if (aScore !== bScore) return bScore > aScore ? b : a;
        const aTs = Number(a?.updated_at || a?.created_at) || 0;
        const bTs = Number(b?.updated_at || b?.created_at) || 0;
        if (bTs !== aTs) return bTs > aTs ? b : a;
        const aImages = Array.isArray(a?.images) ? a.images.length : 0;
        const bImages = Array.isArray(b?.images) ? b.images.length : 0;
        if (bImages !== aImages) return bImages > aImages ? b : a;
        const aVideos = Array.isArray(a?.videos) ? a.videos.length : 0;
        const bVideos = Array.isArray(b?.videos) ? b.videos.length : 0;
        if (bVideos !== aVideos) return bVideos > aVideos ? b : a;
        const aChars = String(a?.content || '').length;
        const bChars = String(b?.content || '').length;
        return bChars > aChars ? b : a;
    }

    summarizeHistory(history) {
        let messages = 0;
        let latest = 0;
        Object.values(history || {}).forEach(chat => {
            latest = Math.max(latest, Number(chat?.timestamp) || 0);
            (chat?.messages || []).forEach(message => {
                messages += 1;
                latest = Math.max(latest, Number(message?.updated_at || message?.created_at) || 0);
            });
        });
        return `${messages}:${latest}`;
    }

    tryPersistHistory(payload) {
        return this.tryPersistHistoryForMode(this.isEngineeringMode(), payload);
    }

    tryPersistHistoryForMode(engineering, payload) {
        try {
            localStorage.setItem(this.getModeStorageKey(engineering), JSON.stringify(payload));
            return true;
        } catch (error) {
            return false;
        }
    }

    buildQuotaSafeHistory(history, keepLatest = true) {
        let copy;
        try {
            copy = JSON.parse(JSON.stringify(history || {}));
        } catch (error) {
            return null;
        }
        const currentChatId = this.getCurrentChatId();
        const refs = [];
        Object.entries(copy).forEach(([chatId, chat]) => {
            const chatTs = Number(chat?.timestamp) || 0;
            (chat?.messages || []).forEach(message => {
                const ts = Number(message?.updated_at || message?.created_at) || chatTs;
                (message?.images || []).forEach(image => {
                    const url = String(image?.url || '');
                    if (url.startsWith('data:')) {
                        refs.push({ target: image, field: 'url', url, ts, chatId });
                    }
                });
                (message?.attachments || []).forEach(attachment => {
                    const url = String(attachment?.previewUrl || '');
                    if (url.startsWith('data:')) {
                        refs.push({ target: attachment, field: 'previewUrl', url, ts, chatId });
                    }
                });
            });
        });
        if (!refs.length) return null;
        refs.sort((a, b) => {
            const aCurrent = a.chatId === currentChatId ? 1 : 0;
            const bCurrent = b.chatId === currentChatId ? 1 : 0;
            if (aCurrent !== bCurrent) return bCurrent - aCurrent;
            return b.ts - a.ts;
        });
        refs.forEach((entry, index) => {
            if (keepLatest && index === 0) return;
            if (entry.field === 'previewUrl') {
                delete entry.target.previewUrl;
            } else {
                entry.target.url = `[data image omitted, ${entry.url.length} chars]`;
            }
        });
        return copy;
    }

    prepareMessageForStorage(message, level = 'normal') {
        const source = message && typeof message === 'object' ? message : {};
        const messageId = source.message_id || source.id || this.createMessageId(source.role || 'assistant');
        const stored = {
            id: messageId,
            message_id: messageId,
            role: source.role || 'assistant',
            content: this.compactMessageContent(source.content, level),
            status: source.status || 'completed',
            created_at: source.created_at || Date.now(),
            updated_at: source.updated_at || source.created_at || Date.now()
        };

        if (source.owner_id || source.user_id || source.account_id) {
            stored.owner_id = source.owner_id || source.user_id || source.account_id;
        }
        if (source.run_id) stored.run_id = source.run_id;
        if (source.error_message || source.error) {
            stored.error_message = this.truncateText(source.error_message || source.error || '', 1200);
        }
        if (source.agent_run_id) stored.agent_run_id = source.agent_run_id;
        if (source.durable_run_id) stored.durable_run_id = source.durable_run_id;
        if (source.resume_prompt) stored.resume_prompt = this.truncateText(source.resume_prompt, 2200);
        if (source.reasoning_content || source.reasoning) {
            const max = level === 'normal' ? this.MAX_REASONING_CHARS : level === 'tight' ? 2400 : 0;
            if (max > 0) {
                stored.reasoning_content = this.truncateText(source.reasoning_content || source.reasoning || '', max);
            }
        }
        if (Array.isArray(source.attachments) && source.attachments.length) {
            stored.attachments = source.attachments.map(item => this.compactAttachment(item, level)).filter(Boolean);
        }
        if (Array.isArray(source.images) && source.images.length) {
            stored.images = source.images.map(image => this.compactStoredImage(image, level)).filter(Boolean);
        }
        if (source.image_prompt) {
            stored.image_prompt = this.truncateText(source.image_prompt, 6000);
        }
        if (Array.isArray(source.videos) && source.videos.length) {
            stored.videos = source.videos.map(video => this.compactStoredVideo(video, level)).filter(Boolean);
        }
        if (source.video_prompt) {
            stored.video_prompt = this.truncateText(source.video_prompt, 6000);
        }
        // 工程任务交付文件与后台任务 id：不落盘的话，重新进入网页/切回会话后
        // 历史里只剩正文，交付文件列表和下载入口会消失（任务结果还在服务端）。
        if (Array.isArray(source.files) && source.files.length) {
            stored.files = source.files
                .map(file => ({
                    name: this.truncateText(file?.name || '', 260),
                    size: Number(file?.size) || 0
                }))
                .filter(file => file.name);
            if (!stored.files.length) delete stored.files;
        }
        if (source.engineering_job_id) {
            stored.engineering_job_id = this.truncateText(String(source.engineering_job_id), 120);
        }
        // 工程模式 super-agent 工单信息：主控评估决策（新建/延续/忽略）与所属工单，重进网页仍能显示。
        if (source.engineering_ticket_id) {
            stored.engineering_ticket_id = this.truncateText(String(source.engineering_ticket_id), 120);
        }
        if (source.engineering_ticket_title) {
            stored.engineering_ticket_title = this.truncateText(String(source.engineering_ticket_title), 120);
        }
        if (source.engineering_decision) {
            stored.engineering_decision = this.truncateText(String(source.engineering_decision), 24);
        }
        if (source.agent_run) {
            stored.agent_run = this.compactAgentRunForStorage(source.agent_run, level);
            if (stored.agent_run?.runId) stored.agent_run_id = stored.agent_run.runId;
        }
        if (!source.agent_run && Array.isArray(source.tool_calls) && source.tool_calls.length) {
            stored.tool_calls = this.compactToolCallsForStorage(source.tool_calls, level);
        }
        return stored;
    }

    compactMessageContent(content, level = 'normal') {
        const max = level === 'minimal' ? 60000 : level === 'tight' ? 120000 : this.MAX_STORED_CONTENT_CHARS;
        if (Array.isArray(content)) {
            return content.map(part => {
                if (part?.type === 'text') {
                    return { type: 'text', text: this.truncateText(part.text || '', max) };
                }
                if (part?.type === 'image_url') {
                    const url = String(part.image_url?.url || '');
                    return {
                        type: 'image_url',
                        image_url: {
                            url: this.compactImageUrlForStorage(url, level),
                            detail: part.image_url?.detail || 'auto'
                        }
                    };
                }
                return this.compactJsonValue(part, 2, 400, 8);
            });
        }
        return this.truncateText(content == null ? '' : String(content), max);
    }

    compactAttachment(item, level = 'normal') {
        if (!item || typeof item !== 'object') return null;
        const stored = {
            name: this.truncateText(item.name || '', 180),
            path: this.truncateText(item.path || '', 500),
            size: Number(item.size) || 0,
            type: this.truncateText(item.type || '', 120),
            kind: this.truncateText(item.kind || '', 40)
        };
        const previewUrl = String(item.previewUrl || '');
        if (level !== 'minimal'
            && this.MAX_STORED_ATTACHMENT_PREVIEW_CHARS > 0
            && /^data:image\/[a-z0-9.+-]+;base64,/i.test(previewUrl)
            && previewUrl.length <= this.MAX_STORED_ATTACHMENT_PREVIEW_CHARS) {
            stored.previewUrl = previewUrl;
        }
        return stored;
    }

    compactStoredImage(image, level = 'normal') {
        if (!image || typeof image !== 'object') return null;
        const url = String(image.url || '');
        if (!url) return null;
        return {
            url: this.compactImageUrlForStorage(url, level),
            mimeType: image.mimeType || 'image',
            revisedPrompt: this.truncateText(image.revisedPrompt || '', 600)
        };
    }

    compactImageUrlForStorage(url, level = 'normal') {
        const value = String(url || '');
        if (!value.startsWith('data:')) {
            return this.truncateText(value, 1200);
        }

        const max = level === 'normal'
            ? this.MAX_STORED_IMAGE_URL_CHARS
            : level === 'tight'
                ? 1200000
                : 0;
        if (max > 0 && value.length <= max) {
            return value;
        }
        return `[data image omitted, ${value.length} chars]`;
    }

    compactStoredVideo(video, level = 'normal') {
        if (!video || typeof video !== 'object') return null;
        const url = String(video.url || '');
        if (!url) return null;
        return {
            url: this.truncateText(url, 4000),
            mimeType: this.truncateText(video.mimeType || 'video/mp4', 120),
            durationSeconds: Number.isFinite(Number(video.durationSeconds)) ? Number(video.durationSeconds) : null,
            aspectRatio: this.truncateText(video.aspectRatio || '', 20)
        };
    }

    compactToolCallsForStorage(toolCalls, level = 'normal') {
        const limit = level === 'normal' ? 50 : level === 'tight' ? 24 : 0;
        if (limit <= 0) return [];
        return (Array.isArray(toolCalls) ? toolCalls : []).slice(0, limit).map(toolCall => {
            const fn = toolCall?.function || {};
            return {
                id: toolCall?.id || '',
                type: toolCall?.type || 'function',
                function: {
                    name: fn.name || '',
                    arguments: this.truncateText(
                        typeof fn.arguments === 'string' ? fn.arguments : JSON.stringify(fn.arguments || {}),
                        level === 'normal' ? this.MAX_TOOL_ARGUMENT_CHARS : 320
                    )
                }
            };
        }).filter(toolCall => toolCall.function.name);
    }

    compactAgentRunForStorage(run, level = 'normal') {
        if (!run || typeof run !== 'object') return null;
        const eventLimit = level === 'normal'
            ? this.MAX_AGENT_EVENTS
            : level === 'tight'
                ? this.TIGHT_AGENT_EVENTS
                : this.MINIMAL_AGENT_EVENTS;
        const evidenceLimit = level === 'normal' ? this.MAX_AGENT_EVIDENCE : level === 'tight' ? 44 : 20;
        const toolResultLimit = level === 'normal' ? this.MAX_AGENT_TOOL_RESULTS : level === 'tight' ? 16 : 0;
        return {
            contract_version: run.contract_version || 'agent-contract-v1',
            runId: run.runId || '',
            mode: run.mode || '',
            researchProfile: run.researchProfile || '',
            newsBriefScope: run.newsBriefScope || null,
            selectedTools: Array.isArray(run.selectedTools) ? run.selectedTools.slice(0, 24) : [],
            agentEarthTargetCalls: run.agentEarthTargetCalls || 0,
            maxIterations: run.maxIterations ?? '',
            stages: this.compactAgentStages(run.stages),
            traces: this.compactAgentTraces(run.traces, level === 'normal' ? 28 : 10),
            context_pack_summary: this.compactJsonValue(run.context_pack_summary || null, 2, 240, 12),
            tool_contracts: this.compactToolContracts(run.tool_contracts),
            events: this.compactAgentEvents(run.events, eventLimit, level),
            thought_trace: this.compactThoughtTrace(run.thought_trace, level),
            metrics: run.metrics || null,
            warnings: Array.isArray(run.warnings) ? run.warnings.slice(0, 12).map(warning => this.truncateText(warning, 240)) : [],
            tool_results: this.compactAgentToolResults(run.tool_results, toolResultLimit, level),
            evidence_ledger: this.compactEvidenceLedger(run.evidence_ledger, evidenceLimit, level),
            citation_verification: this.compactCitationVerification(run.citation_verification, level),
            collaboration: this.compactCollaboration(run.collaboration, level),
            performance: run.performance || null,
            context_usage: run.context_usage || null,
            artifacts: []
        };
    }

    compactThoughtTrace(trace, level = 'normal') {
        const limit = level === 'normal' ? 200 : level === 'tight' ? 120 : 60;
        const maxText = level === 'normal' ? 1200 : 700;
        return (Array.isArray(trace) ? trace : []).slice(-limit).map(item => ({
            stage: this.truncateText(item?.stage || 'act', 24),
            key: this.truncateText(item?.key || '', 80),
            text: this.truncateText(item?.text || '', maxText),
            at: Number(item?.at) || 0
        }));
    }

    compactCollaboration(collaboration, level = 'normal') {
        if (!collaboration || typeof collaboration !== 'object') return null;
        const maxString = level === 'normal' ? 220 : 140;
        return {
            enabled: Boolean(collaboration.enabled),
            strategy: this.truncateText(collaboration.strategy || '', 120),
            status: collaboration.status || '',
            started_at: collaboration.started_at || '',
            completed_at: collaboration.completed_at || '',
            display: this.compactCollaborationDisplay(collaboration.display, level),
            collaborators: (Array.isArray(collaboration.collaborators) ? collaboration.collaborators : []).slice(0, 8).map(agent => ({
                id: agent?.id || agent?.key || '',
                label: this.truncateText(agent?.label || '', 80),
                mission: this.truncateText(agent?.mission || '', maxString),
                toolFocus: Array.isArray(agent?.toolFocus) ? agent.toolFocus.slice(0, 10) : [],
                // 并行专家面板的逐专家状态：历史恢复时要靠这些字段重建专家行，
                // 否则回看聊天记录时 COLLABORATION 面板会退化成只有名字的空壳。
                ok: Boolean(agent?.ok),
                status: this.truncateText(agent?.status || '', 24),
                duration_ms: Number(agent?.duration_ms ?? agent?.durationMs) || 0,
                tool_calls: Number(agent?.tool_calls ?? agent?.activity?.toolCalls) || 0,
                iterations: Number(agent?.iterations ?? agent?.activity?.iterations) || 0,
                findings_chars: Number(agent?.findings_chars ?? agent?.activity?.findingsChars) || 0,
                tools_used: this.compactStringList(
                    (agent?.tools_used?.length ? agent.tools_used : agent?.activity?.toolsUsed), 6, 40),
                queries: this.compactStringList(
                    (agent?.queries?.length ? agent.queries : agent?.activity?.queries), 3, 90, true),
                last_action: this.truncateText(agent?.last_action || agent?.activity?.lastAction || '', 140)
            })),
            handoffs: (Array.isArray(collaboration.handoffs) ? collaboration.handoffs : []).slice(0, 12).map(handoff => ({
                from: handoff?.from || '',
                to: handoff?.to || '',
                reason: this.truncateText(handoff?.reason || '', maxString)
            })),
            quality_gates: (Array.isArray(collaboration.quality_gates) ? collaboration.quality_gates : [])
                .slice(0, 8)
                .map(gate => this.truncateText(gate, maxString))
        };
    }

    compactStringList(value, limit, maxChars, fromEnd = false) {
        const list = Array.isArray(value) ? value.filter(Boolean) : [];
        const picked = fromEnd ? list.slice(-limit) : list.slice(0, limit);
        return picked.map(item => this.truncateText(item, maxChars));
    }

    compactCollaborationDisplay(display, level = 'normal') {
        if (!display || typeof display !== 'object') return null;
        const maxString = level === 'normal' ? 160 : 100;
        return {
            modeLabel: this.truncateText(display.modeLabel || '', 80),
            summary: this.truncateText(display.summary || '', maxString),
            lanes: (Array.isArray(display.lanes) ? display.lanes : []).slice(0, 3).map(lane => ({
                id: lane?.id || '',
                label: this.truncateText(lane?.label || '', 40),
                mission: this.truncateText(lane?.mission || '', maxString),
                sourceAgents: Array.isArray(lane?.sourceAgents) ? lane.sourceAgents.slice(0, 6) : []
            }))
        };
    }

    compactAgentStages(stages) {
        return (Array.isArray(stages) ? stages : []).slice(0, 12).map(stage => ({
            id: stage?.id || '',
            label: stage?.label || '',
            state: stage?.state || '',
            note: this.truncateText(stage?.note || '', 120)
        }));
    }

    compactAgentTraces(traces, limit) {
        return (Array.isArray(traces) ? traces : []).slice(-limit).map(trace => ({
            stage: trace?.stage || '',
            message: this.truncateText(trace?.message || '', 220)
        }));
    }

    compactToolContracts(contracts) {
        return (Array.isArray(contracts) ? contracts : []).slice(0, 32).map(contract => ({
            name: contract?.name || '',
            package: contract?.package || '',
            risk: contract?.risk || '',
            sideEffect: contract?.sideEffect || '',
            requiresApproval: Boolean(contract?.requiresApproval),
            owner: contract?.owner || '',
            projectAccess: contract?.projectAccess || '',
            networkAccess: contract?.networkAccess || ''
        }));
    }

    compactAgentEvents(events, limit, level = 'normal') {
        const list = (Array.isArray(events) ? events : [])
            .filter(event => event?.type !== 'model.delta');
        const eventCount = list.length;
        const maxString = level === 'normal'
            ? (eventCount > 1000 ? 180 : 320)
            : level === 'tight'
                ? 140
                : 90;
        const maxArray = level === 'normal'
            ? (eventCount > 1000 ? 8 : 14)
            : level === 'tight'
                ? 6
                : 4;
        // 头部 + 尾部保留：plan/route/start 与早期迭代永不因截断而丢失。
        const headKeep = Math.min(24, Math.max(0, limit));
        const kept = list.length > limit
            ? [...list.slice(0, headKeep), ...list.slice(-(Math.max(1, limit - headKeep)))]
            : list;
        return kept.map(event => ({
                id: event?.id || '',
                contract_version: event?.contract_version || 'agent-contract-v1',
                runId: event?.runId || '',
                seq: event?.seq || 0,
                type: event?.type || '',
                ts: event?.ts || '',
                stage: event?.stage || '',
                visibility: event?.visibility || 'history',
                payload: this.compactJsonValue(event?.payload || {}, 2, maxString, maxArray)
            }));
    }

    compactAgentToolResults(toolResults, limit, level = 'normal') {
        const maxString = level === 'normal' ? 320 : 180;
        if (limit <= 0) return [];
        return (Array.isArray(toolResults) ? toolResults : []).slice(-limit).map(result => ({
            id: result?.id || '',
            name: result?.name || '',
            status: result?.status || '',
            started_at: result?.started_at || '',
            finished_at: result?.finished_at || '',
            result_chars: result?.result_chars || 0,
            risk: result?.risk || '',
            approval_required: Boolean(result?.approval_required),
            arguments_preview: this.truncateText(result?.arguments_preview || '', maxString),
            result_preview: this.truncateText(result?.result_preview || '', maxString)
        }));
    }

    compactEvidenceLedger(evidenceLedger, limit, level = 'normal') {
        const maxSnippet = level === 'normal' ? 260 : 160;
        const trustRank = { primary: 5, high: 4, medium: 3, low: 2, unknown: 1 };
        return (Array.isArray(evidenceLedger) ? evidenceLedger : [])
            .filter(item => item && (item.title || item.url || item.source_id))
            .slice()
            .sort((a, b) => {
                const usedDelta = Number(Boolean(b.usedInFinalAnswer)) - Number(Boolean(a.usedInFinalAnswer));
                if (usedDelta) return usedDelta;
                return (trustRank[b.trustLevel] || 0) - (trustRank[a.trustLevel] || 0);
            })
            .slice(0, limit)
            .map(item => ({
                id: item.id || '',
                kind: item.kind || '',
                tool: item.tool || '',
                source_id: item.source_id ?? item.sourceId ?? '',
                title: this.truncateText(item.title || '', 220),
                url: this.truncateText(item.url || '', 700),
                observed_at: item.observed_at || item.retrievedAt || '',
                query: this.truncateText(item.query || '', 180),
                search_source: item.search_source || '',
                community: item.community || '',
                trustLevel: item.trustLevel || '',
                trustReason: this.truncateText(item.trustReason || '', 180),
                usedInFinalAnswer: Boolean(item.usedInFinalAnswer),
                claimIds: Array.isArray(item.claimIds) ? item.claimIds.slice(0, 8) : [],
                snippet: this.truncateText(item.snippet || '', maxSnippet),
                content_preview: this.truncateText(item.content_preview || '', maxSnippet),
                error: this.truncateText(item.error || '', 180)
            }));
    }

    compactCitationVerification(verification, level = 'normal') {
        if (!verification || typeof verification !== 'object') return null;
        const limit = level === 'normal' ? 28 : 12;
        return {
            matched: Array.isArray(verification.matched) ? verification.matched.slice(0, limit).map(item => ({
                marker: item.marker,
                evidence_ids: Array.isArray(item.evidence_ids) ? item.evidence_ids.slice(0, 8) : [],
                source_line: this.truncateText(item.source_line || '', 260),
                strongestTrustLevel: item.strongestTrustLevel || ''
            })) : [],
            unmatched: Array.isArray(verification.unmatched) ? verification.unmatched.slice(0, limit).map(item => ({
                marker: item.marker,
                source_line: this.truncateText(item.source_line || '', 260)
            })) : [],
            weak: Array.isArray(verification.weak) ? verification.weak.slice(0, limit).map(item => ({
                marker: item.marker,
                evidence_ids: Array.isArray(item.evidence_ids) ? item.evidence_ids.slice(0, 8) : [],
                reason: this.truncateText(item.reason || '', 220)
            })) : [],
            citedEvidenceCount: verification.citedEvidenceCount || 0,
            uncitedEvidenceCount: verification.uncitedEvidenceCount || 0
        };
    }

    compactJsonValue(value, depth = 2, maxString = 240, maxArray = 16) {
        if (value == null) return value;
        if (typeof value === 'string') return this.truncateText(value, maxString);
        if (typeof value === 'number' || typeof value === 'boolean') return value;
        if (depth <= 0) return this.truncateText(JSON.stringify(value), maxString);
        if (Array.isArray(value)) {
            return value.slice(0, maxArray).map(item => this.compactJsonValue(item, depth - 1, maxString, maxArray));
        }
        if (typeof value === 'object') {
            const compacted = {};
            Object.entries(value).slice(0, 24).forEach(([key, item]) => {
                compacted[key] = this.compactJsonValue(item, depth - 1, maxString, maxArray);
            });
            return compacted;
        }
        return String(value);
    }

    truncateText(value, max) {
        const text = String(value ?? '');
        if (!max || max <= 0) return '';
        return text.length <= max ? text : `${text.slice(0, max)}...`;
    }

    getMessageTitleText(message) {
        const content = message?.content;
        if (Array.isArray(content)) {
            const textPart = content.find(part => part?.type === 'text');
            return String(textPart?.text || '[multi-part message]');
        }
        return String(content || '');
    }

    formatDate(timestamp) {
        const date = new Date(timestamp);
        return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
    }

    clearReasoningContent(chatId) {
        const history = this.getChatHistory();
        if (history[chatId]) {
            history[chatId].messages = history[chatId].messages.map(msg => {
                if (msg.reasoning_content) {
                    return { ...msg, reasoning_content: null };
                }
                return msg;
            });
            this.persistHistory(history);
        }
    }

    getMessagesForAPI(chatId) {
        const messages = this.getMessages(chatId)
            .filter(msg => msg.role === 'user' || msg.role === 'assistant')
            .filter(msg => !(msg.role === 'assistant' && msg.status === 'running'));
        // 上下文窗口（字符截断版过渡）：最近几条全文，更早消息截断，避免多轮后输入无界膨胀。
        const keepRecent = 6;
        const truncateChars = 1500;
        return messages.map((msg, index) => {
            const content = String(msg.content || '');
            const isRecent = index >= messages.length - keepRecent;
            return {
                role: msg.role,
                content: isRecent || content.length <= truncateChars
                    ? content
                    : `${content.slice(0, truncateChars)}\n[earlier message truncated]`
            };
        });
    }
}

// 导出单例
window.historyManager = new HistoryManager();
