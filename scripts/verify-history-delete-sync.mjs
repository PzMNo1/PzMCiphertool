/**
 * 历史删除/远端同步回归验证。
 *
 * 覆盖“删除聊天后又被远端历史合并回来”的几条真实路径：
 * 1. 删除时正好有一个早于删除发出的 GET /history 在途；
 * 2. 删除推送失败/页面被关掉后，重新进入页面触发远端同步；
 * 3. 删除后立即推送（不等 1.2s 防抖）；
 * 4. 删除后迟到的运行回调不能重建会话；
 * 5. 显式导入/保存同名会话时解除删除标记；
 * 6. 删除当前会话后的当前会话切换行为保持不变；
 * 7. 推送串行化，旧的整包推送不能覆盖删除后的新推送；
 * 8. 切号后排队中的旧账号推送不能发出，flush 重试与防抖推送同样不能发出；
 * 9. 非法 chatId 不产生删除标记；
 * 10. 删除标记长期有效，只在超过总量上限时丢弃最早记录；
 * 11. 删除空会话后重进同步仍会补推修正；
 * 12. 远端为空时首轮上传也不能带上已删除会话。
 *
 * 运行：node scripts/verify-history-delete-sync.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(
    new URL('../frontendciphertool/model/HistoryManager.js', import.meta.url),
    'utf8'
);

const ACCOUNT = '13800138000';
const SCOPE = `u:${ACCOUNT}`;
const STORAGE_KEY = `chatHistory::${SCOPE}`;
const CURRENT_KEY = `currentChatId::${SCOPE}`;
const DELETED_KEY = `deletedChatIds::${SCOPE}`;

const clone = value => JSON.parse(JSON.stringify(value));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function createStorage(seed = {}) {
    const map = new Map(Object.entries(seed));
    return {
        getItem: key => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => { map.set(key, String(value)); },
        removeItem: key => { map.delete(key); },
        clear: () => map.clear()
    };
}

function makeChat(id, timestamp = Date.now()) {
    return {
        id,
        title: `会话 ${id}`,
        timestamp,
        messages: [{
            id: `${id}_m1`,
            message_id: `${id}_m1`,
            role: 'user',
            content: `内容 ${id}`,
            status: 'completed',
            created_at: timestamp,
            updated_at: timestamp
        }]
    };
}

function jsonResponse(data) {
    return {
        ok: true,
        status: 200,
        json: async () => data
    };
}

/**
 * 后端模拟：GET /history 返回快照，POST /history 整包覆盖并递增版本。
 * hooks.beforeHistoryGet / hooks.beforePost 可返回 Promise 用来制造“请求在途”的竞态。
 */
function createBackend(initialHistory, hooks = {}) {
    const backend = {
        history: clone(initialHistory),
        version: 1,
        posts: [],
        failPost: false
    };
    backend.fetch = async (url, init = {}) => {
        const target = String(url);
        const method = String(init.method || 'GET').toUpperCase();
        if (target.endsWith('/version')) {
            return jsonResponse({ success: true, data: `v${backend.version}` });
        }
        if (target.endsWith('/history/me') && method === 'GET') {
            const snapshot = clone(backend.history);
            if (hooks.beforeHistoryGet) await hooks.beforeHistoryGet(backend, snapshot);
            return jsonResponse({ success: true, data: clone(snapshot) });
        }
        if (target.endsWith('/history/me') && method === 'POST') {
            const body = JSON.parse(init.body);
            if (hooks.beforePost) await hooks.beforePost(backend, body.history);
            if (backend.failPost) throw new Error('network down');
            backend.posts.push(clone(body.history));
            backend.history = clone(body.history);
            backend.version += 1;
            return jsonResponse({ success: true, data: `v${backend.version}` });
        }
        throw new Error(`unexpected fetch: ${method} ${target}`);
    };
    return backend;
}

function loadHistoryManager(storage, fetchImpl) {
    const window = {
        CIPHERTOOL_API_BASE: 'https://history.test',
        CipherAuth: {
            getUser: () => ({ token: 'test-token', phone: ACCOUNT }),
            getAuthHeaders: () => ({ Authorization: 'Bearer test-token' })
        }
    };
    const context = vm.createContext({
        window,
        localStorage: storage,
        fetch: fetchImpl,
        console,
        setTimeout,
        clearTimeout
    });
    vm.runInContext(source, context, { filename: 'HistoryManager.js' });
    const manager = window.historyManager;
    // 测试切号场景需要能替换当前登录账号。
    manager.__testWindow = window;
    return manager;
}

function makeEmptyChat(id, timestamp) {
    const chat = makeChat(id, timestamp);
    chat.messages = [];
    return chat;
}

function seedStorage(history, currentChatId) {
    const storage = createStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify(history));
    if (currentChatId) storage.setItem(CURRENT_KEY, currentChatId);
    return storage;
}

const tests = [];
function test(name, fn) {
    tests.push({ name, fn });
}

test('在途的旧 GET /history 不能把刚删除的会话合并回来', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    let releaseHistory;
    const historyGate = new Promise(resolve => { releaseHistory = resolve; });
    let markHistoryRequested;
    const historyRequested = new Promise(resolve => { markHistoryRequested = resolve; });
    const backend = createBackend(initial, {
        beforeHistoryGet: async () => {
            markHistoryRequested();
            await historyGate;
        }
    });
    backend.version = 5;
    const storage = seedStorage(initial, 'chat_a');
    const manager = loadHistoryManager(storage, backend.fetch);
    manager.lastRemoteVersion = 'v4';

    const syncPromise = manager.syncFromBackend({ checkVersion: true });
    await historyRequested;
    // 删除发生时，远端 GET 仍握有删除前的快照。
    manager.deleteChats(['chat_a']);
    assert.equal(manager.getChatHistory().chat_a, undefined, '删除后本地不应再有该会话');
    releaseHistory();
    await syncPromise;

    const local = manager.getChatHistory();
    assert.equal(local.chat_a, undefined, '旧快照返回后不得复活已删除会话');
    assert.ok(local.chat_b, '其它会话应保留');
});

test('删除推送失败后重新进入页面：删除标记阻止远端恢复', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    const backend = createBackend(initial);
    backend.failPost = true;
    const storage = seedStorage(initial, 'chat_a');
    const firstManager = loadHistoryManager(storage, backend.fetch);

    firstManager.deleteChats(['chat_a']);
    await sleep(20);
    assert.equal(backend.posts.length, 0, '推送应处于失败状态');
    const tombstones = JSON.parse(storage.getItem(DELETED_KEY));
    assert.ok(tombstones && tombstones.chat_a, '删除失败时也必须留下删除标记');

    // 模拟退出网页后重新进入：内存状态清空，localStorage 保留删除标记，远端仍是旧历史。
    backend.failPost = false;
    const secondManager = loadHistoryManager(storage, backend.fetch);
    const result = await secondManager.syncFromBackend({ checkVersion: true });
    assert.ok(result, '同步应返回结果');
    const local = secondManager.getChatHistory();
    assert.equal(local.chat_a, undefined, '重新进入后不得从远端恢复已删除会话');
    assert.ok(local.chat_b, '其它会话应保留');

    // 同步发现远端仍带旧会话，应把修正后的历史推回后端。
    await secondManager.flushBackendSync();
    assert.equal(backend.history.chat_a, undefined, '后端历史也应清掉已删除会话');
});

test('删除后立即推送，不等 1.2s 防抖', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    const backend = createBackend(initial);
    const storage = seedStorage(initial, 'chat_a');
    const manager = loadHistoryManager(storage, backend.fetch);

    manager.deleteChats(['chat_a']);
    await sleep(30);
    assert.equal(backend.history.chat_a, undefined, '删除应在防抖窗口内就推送到后端');
    assert.equal(backend.posts.length, 1, '应立即推送一次');
    assert.equal(backend.posts[0].chat_a, undefined, '立即推送的内容不应包含已删除会话');
});

test('删除后迟到的运行回调不能重建会话', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    const backend = createBackend(initial);
    const storage = seedStorage(initial, 'chat_b');
    const manager = loadHistoryManager(storage, backend.fetch);

    manager.deleteChats(['chat_a']);
    const persisted = manager.addMessage('chat_a', {
        role: 'assistant',
        content: '迟到的运行结果',
        status: 'completed'
    });
    assert.equal(persisted, false, '已删除会话的迟到消息应被拒绝');
    assert.equal(manager.getChatHistory().chat_a, undefined, '不得因迟到消息重建会话');
    assert.equal(manager.getMessages('chat_a').length, 0, '已删除会话不应有消息');
});

test('显式导入同名会话时解除删除标记', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    const backend = createBackend(initial);
    const storage = seedStorage(initial, 'chat_b');
    const manager = loadHistoryManager(storage, backend.fetch);

    manager.deleteChats(['chat_a']);
    manager.importChats([{ id: 'chat_a', title: '重新导入', messages: [], timestamp: 3000 }]);
    assert.ok(manager.getChatHistory().chat_a, '显式导入应允许同名会话存在');
    assert.equal(manager.isChatDeleted('chat_a'), false, '导入后应解除删除标记');
    const merged = manager.mergeHistory({}, { chat_a: makeChat('chat_a', 4000) });
    assert.ok(merged.chat_a, '解除删除标记后仍可和远端同 id 会话合并');
});

test('删除当前会话后仍切到剩余最新会话', async () => {
    const initial = {
        chat_a: makeChat('chat_a', 1000),
        chat_b: makeChat('chat_b', 2000),
        chat_c: makeChat('chat_c', 3000)
    };
    const backend = createBackend(initial);
    const storage = seedStorage(initial, 'chat_c');
    const manager = loadHistoryManager(storage, backend.fetch);

    const currentDeleted = manager.deleteChats(['chat_c']);
    assert.equal(currentDeleted, true);
    assert.equal(manager.getCurrentChatId(), 'chat_b', '应切到剩余会话里最新的一条');
    assert.equal(manager.getChatHistory().chat_c, undefined);
});

test('整包推送串行化：旧快照不能覆盖删除后的新推送', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    let releaseFirstPost;
    const firstPostGate = new Promise(resolve => { releaseFirstPost = resolve; });
    let postCount = 0;
    const backend = createBackend(initial, {
        beforePost: async () => {
            postCount += 1;
            if (postCount === 1) await firstPostGate;
        }
    });
    const storage = seedStorage(initial, 'chat_a');
    const manager = loadHistoryManager(storage, backend.fetch);

    // 模拟删除前已经发出的整包推送还在途中。
    const stalePush = manager.pushHistoryToBackend(clone(initial));
    manager.deleteChats(['chat_a']);
    await sleep(10);
    assert.equal(postCount, 1, '删除后的推送应排在旧推送之后');
    releaseFirstPost();
    await stalePush;
    await sleep(20);
    assert.equal(backend.posts[0].chat_a !== undefined, true, '旧推送先到，仍带旧会话');
    assert.equal(backend.posts[backend.posts.length - 1].chat_a, undefined, '最后一次推送必须是删除后的状态');
    assert.equal(backend.history.chat_a, undefined, '旧快照后到也不能覆盖删除结果');
});

test('切号后删除的 flush 重试不能把旧账号快照推给新账号', async () => {
    const initialA = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    let releaseFirstPost;
    const firstPostGate = new Promise(resolve => { releaseFirstPost = resolve; });
    let postCount = 0;
    const backend = createBackend(initialA, {
        beforePost: async () => {
            postCount += 1;
            if (postCount === 1) await firstPostGate;
        }
    });
    const storage = seedStorage(initialA, 'chat_a');
    const manager = loadHistoryManager(storage, backend.fetch);
    manager.BACKEND_SYNC_DELAY_MS = 20;

    const inFlight = manager.pushHistoryToBackend(clone(initialA));
    manager.deleteChats(['chat_a']); // flush 排队，失败时会走重试
    await sleep(10);
    manager.__testWindow.CipherAuth.getUser = () => ({ token: 'token-b', phone: '13900139000' });
    manager.__testWindow.CipherAuth.getAuthHeaders = () => ({ Authorization: 'Bearer token-b' });
    releaseFirstPost();
    await inFlight;
    await sleep(80);

    assert.equal(postCount, 1, '切号后不得用新账号 token 重试旧账号快照');
    assert.ok(backend.history.chat_a, '后端不应被旧账号的删除快照覆盖');
});

test('切号后已排队的防抖推送也不能发出', async () => {
    const initialA = { chat_a: makeChat('chat_a', 1000) };
    const backend = createBackend(initialA);
    const storage = seedStorage(initialA, 'chat_a');
    const manager = loadHistoryManager(storage, backend.fetch);
    manager.BACKEND_SYNC_DELAY_MS = 20;
    manager.persistHistory(clone(initialA));
    manager.__testWindow.CipherAuth.getUser = () => ({ token: 'token-b', phone: '13900139000' });
    manager.__testWindow.CipherAuth.getAuthHeaders = () => ({ Authorization: 'Bearer token-b' });
    await sleep(60);

    assert.equal(backend.posts.length, 0, '切号后旧账号的防抖推送应被丢弃');
});

test('非法的 chatId 不应写入删除标记', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000) };
    const backend = createBackend(initial);
    const storage = seedStorage(initial, 'chat_a');
    const manager = loadHistoryManager(storage, backend.fetch);

    assert.equal(manager.deleteChats([undefined, null, '', '   ']), false);
    assert.equal(storage.getItem(DELETED_KEY), null, '空 id 不应产生 undefined 标记');
    assert.ok(manager.getChatHistory().chat_a, '非法删除不应影响真实会话');
});

test('删除标记长期有效，不因时间过期复活', async () => {
    const initial = { chat_a: makeChat('chat_a', 1000) };
    const storage = seedStorage({}, '');
    storage.setItem(DELETED_KEY, JSON.stringify({
        chat_a: Date.now() - 400 * 24 * 60 * 60 * 1000
    }));
    const backend = createBackend(initial);
    const manager = loadHistoryManager(storage, backend.fetch);

    const merged = manager.mergeHistory({}, initial);
    assert.equal(merged.chat_a, undefined, '删除是永久意图，时间过去也不能复活');
    assert.equal(manager.isChatDeleted('chat_a'), true);
});

test('删除标记超过总量上限时只丢弃最早的记录', async () => {
    const storage = seedStorage({}, '');
    const manager = loadHistoryManager(storage, createBackend({}).fetch);
    manager.MAX_DELETED_CHAT_IDS = 2;
    manager.markChatsDeleted(['chat_old'], 1);
    manager.markChatsDeleted(['chat_mid'], 2);
    manager.markChatsDeleted(['chat_new'], 3);

    const deleted = manager.readDeletedChatIds();
    assert.deepEqual(Object.keys(deleted).sort(), ['chat_mid', 'chat_new']);
});

test('删除空会话后，重进同步也会把修正推回后端', async () => {
    const initial = {
        chat_empty: makeEmptyChat('chat_empty', 1000),
        chat_b: makeChat('chat_b', 5000)
    };
    const backend = createBackend(initial);
    backend.failPost = true;
    const storage = seedStorage(initial, 'chat_empty');
    const firstManager = loadHistoryManager(storage, backend.fetch);
    firstManager.BACKEND_SYNC_DELAY_MS = 60000;
    firstManager.deleteChats(['chat_empty']);
    await sleep(20);
    assert.ok(JSON.parse(storage.getItem(DELETED_KEY)).chat_empty, '删除失败也要留下标记');
    assert.ok(backend.history.chat_empty, '推送失败后远端仍保留空会话');

    backend.failPost = false;
    const secondManager = loadHistoryManager(storage, backend.fetch);
    await secondManager.syncFromBackend({ checkVersion: true });
    assert.equal(secondManager.getChatHistory().chat_empty, undefined, '重新进入后本地不得复活空会话');
    assert.equal(secondManager.hasPendingBackendSync(), true, '空会话删除也要补一次修正推送');
    await secondManager.flushBackendSync();
    assert.equal(backend.history.chat_empty, undefined, '后端空会话也应被清掉');
});

test('切号后排队中的旧账号推送不能发出去', async () => {
    const initialA = { chat_a: makeChat('chat_a', 1000), chat_b: makeChat('chat_b', 2000) };
    let releaseFirstPost;
    const firstPostGate = new Promise(resolve => { releaseFirstPost = resolve; });
    let postCount = 0;
    const backend = createBackend(initialA, {
        beforePost: async () => {
            postCount += 1;
            if (postCount === 1) await firstPostGate;
        }
    });
    const storage = seedStorage(initialA, 'chat_a');
    const manager = loadHistoryManager(storage, backend.fetch);
    manager.BACKEND_SYNC_DELAY_MS = 60000;

    const inFlight = manager.pushHistoryToBackend(clone(initialA));
    manager.deleteChats(['chat_a']);
    await sleep(10);
    manager.__testWindow.CipherAuth.getUser = () => ({ token: 'token-b', phone: '13900139000' });
    manager.__testWindow.CipherAuth.getAuthHeaders = () => ({ Authorization: 'Bearer token-b' });
    releaseFirstPost();
    await inFlight;
    await sleep(30);

    assert.equal(postCount, 1, '切号后旧账号的排队推送应被丢弃');
    assert.ok(backend.history.chat_a, '后端只应保留切号前那次推送的结果');
});

test('远端为空时首轮上传也不能带上已删除会话', async () => {
    const storage = seedStorage({
        chat_a: makeChat('chat_a', 1000),
        chat_b: makeChat('chat_b', 2000)
    }, 'chat_b');
    storage.setItem(DELETED_KEY, JSON.stringify({ chat_a: Date.now() }));
    const backend = createBackend({});
    const manager = loadHistoryManager(storage, backend.fetch);

    await manager.syncFromBackend({ checkVersion: true });
    await manager.flushBackendSync();
    assert.equal(backend.history.chat_a, undefined, '首轮上传不能复活已删除会话');
    assert.ok(backend.history.chat_b, '其它会话应正常上传');
});

let failed = 0;
for (const { name, fn } of tests) {
    try {
        await fn();
        console.log(`ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.error(`FAIL ${name}`);
        console.error(error);
    }
}

if (failed > 0) {
    console.error(`\n${failed}/${tests.length} failed`);
    process.exit(1);
}
console.log(`\n${tests.length}/${tests.length} passed`);
process.exit(0);
