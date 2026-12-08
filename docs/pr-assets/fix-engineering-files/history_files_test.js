// 验证 HistoryManager.prepareMessageForStorage 会保留工程交付文件与任务 id。
// 运行：node docs/pr-assets/fix-engineering-files/history_files_test.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const store = new Map();
const localStorage = {
    getItem: key => (store.has(String(key)) ? store.get(String(key)) : null),
    setItem: (key, value) => store.set(String(key), String(value)),
    removeItem: key => store.delete(String(key)),
};
const sandbox = {
    window: {},
    document: {},
    localStorage,
    console,
    setTimeout,
    clearTimeout,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    Math,
};
sandbox.window.localStorage = localStorage;
sandbox.window.CipherAuth = { getUser: () => ({ phone: '13326799792' }) };
vm.createContext(sandbox);
const file = path.resolve(__dirname, '../../../frontendciphertool/model/HistoryManager.js');
vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

const hm = sandbox.window.historyManager;
const chatId = 'eng_chat_test';
const jobId = 'job_0360a58b77f4483096fd';
const fileName = '团队项目排期与预算_星云官网2.0.xlsx';

hm.addMessage(chatId, { role: 'user', content: '帮我做一个 Excel', message_id: 'u1' });
hm.addMessage(chatId, {
    role: 'assistant',
    message_id: 'a1',
    content: '已生成交付文件',
    files: [{ name: fileName, size: 38583 }],
    engineering_job_id: jobId,
});
const stored = hm.getMessage(chatId, 'a1');
assert(Array.isArray(stored.files) && stored.files[0].name === fileName && stored.files[0].size === 38583,
    'addMessage 必须保留 files');
assert(stored.engineering_job_id === jobId, 'addMessage 必须保留 engineering_job_id');

hm.updateMessage(chatId, 'a1', {
    files: [{ name: 'x.pptx', size: 10 }],
    engineering_job_id: 'job_x',
});
const updated = hm.getMessage(chatId, 'a1');
assert(updated.files[0].name === 'x.pptx' && updated.engineering_job_id === 'job_x',
    'updateMessage 终态补丁路径必须保留 files/job id');

hm.addMessage(chatId, { role: 'assistant', message_id: 'a2', content: 'hi' });
const plain = hm.getMessage(chatId, 'a2');
assert(!('files' in plain) && !('engineering_job_id' in plain), '普通消息不应带 files/job id');
hm.updateMessage(chatId, 'a2', { files: undefined, engineering_job_id: undefined });
const plain2 = hm.getMessage(chatId, 'a2');
assert(!('files' in plain2) && !('engineering_job_id' in plain2), 'undefined 补丁不应写字段');

const roundTrip = JSON.parse(localStorage.getItem(hm.STORAGE_KEY));
const persisted = roundTrip[chatId].messages.find(item => item.message_id === 'a1');
assert(persisted.files[0].name === 'x.pptx' && persisted.engineering_job_id === 'job_x',
    'localStorage JSON 往返后必须保留 files/job id');

console.log('ALL OK');
