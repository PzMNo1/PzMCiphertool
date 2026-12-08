# 工程模式交付文件修复：验证记录

## 场景

线上真实工程任务 `job_0360a58b77f4483096fd`：

- 会话 `eng_chat_1796732823863`，消息 `assistant_mxeobzne_930b10`
- 用户提问：帮我做一个团队项目排期与预算的 Excel 表格，带公式和汇总
- 交付文件：`团队项目排期与预算_星云官网2.0.xlsx`（38,583 字节，任务目录 `deliverables/` 中仍存在）
- 线上已存历史里这条 assistant 消息只有正文，没有 `files` / `engineering_job_id`，所以重新进入网页后没有「交付文件」下载入口。

## Before / After

同一场景、同一 430×932 CSS / DPR 2 手机视口、深色主题、工程模式：

- **Before**：线上 `20261208-17` 代码（本 PR 部署前的 `HistoryManager.js` / `AgentJobClient.js`，由 Playwright `route` 返回部署前备份，其余走真实线上）。消息正文显示「交付文件：团队项目排期与预算_星云官网2.0.xlsx」，但下方没有任何文件列表或下载按钮。
  ![before](before-no-deliverable.png)
- **After**：本 PR 部署版本 `20261208-20`（`3eb152a` + `921bece` + `4691fc0`）。同一条原本没有 `files` 的已存消息，按 `chatId + messageId` 从 `/api/agent-jobs/history` 找回任务，补写 `files` / `engineering_job_id` 并重绘；出现「交付文件 / 团队项目排期与预算_星云官网2.0.xlsx / 37.7 KB / 下载」。
  ![after](after-deliverable-restored.png)

说明：无法登录报障用户账号，两张截图是 Playwright 打开同一套线上 App UI，回放该用户真实已存消息，并只替换 `/api/agent-jobs` 的 active / history / 单任务 / ack 响应；其余 App 代码与样式均为线上真实版本。After 截图同时验证了「旧消息修复」路径和最终面板渲染；新消息的落盘由下面的存储验证覆盖。

## 存储验证

用真实消息做 `HistoryManager` 单测（Node + localStorage stub）：

- `addMessage` 后取回：字段包含 `files`（`[{name, size}]`）和 `engineering_job_id`。
- `updateMessage`（AgentJobClient 终态补丁路径）后取回：`files` / `engineering_job_id` 均保留。
- `localStorage` JSON 序列化再解析：字段仍在。
- 普通助手消息不带这两个字段；`files: undefined` 的补丁不会写入字段。

## 验证命令

```sh
node --check frontendciphertool/model/HistoryManager.js
node --check frontendciphertool/model/AgentJobClient.js
node docs/pr-assets/fix-engineering-files/history_files_test.js   # addMessage/updateMessage/JSON 往返断言，输出 ALL OK
```

## 部署

- 线上资产版本 `20261208-17` → `20261208-20`（`index.html`、`modules.js`）。
- 部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/fix-engineering-files-20261208-225523`（HistoryManager）与 `...-20261208-225706`（AgentJobClient）。

## 限制

- 下载按钮本身需要登录态；本次未用报障用户账号实际点击，但任务目录中的 xlsx 文件仍在，下载接口未改动。
- `/api/agent-jobs/history` 只返回最近 100 个任务；更久远、任务目录已清理的工程消息无法自动补回文件。
