# 工程模式移除顶部重复「新建工单」标识 — 验证记录

## 用户可见变化
- 工程模式会话运行中时，助手消息顶部不再显示单独的圆角工单标识（`新建工单「…」` / `延续工单「…」`）。
- 处理中行内仍保留一条工单标识：白色发光指示灯 +「正在处理中，您可以随时退出且不影响当前任务」，下一行显示 `新建工单「…」` / `延续工单「…」`。
- 消息结束后不再有顶部标识；处理中指示与行内工单标识随任务结束清除。

## 改动文件
- `frontendciphertool/model/ChatUI.js`：历史消息渲染时不再创建 `.agent-engineering-ticket-badge` 顶部标识。
- `frontendciphertool/model/AgentJobClient.js`：删除 `upsertEngineeringTicketBadge` 及其在状态更新/终态时的调用；`engineeringTicketLabel` 与 `updateEngineeringProcessingTicket` 保留，用于处理中指示内的工单标识；工单字段仍随消息持久化，状态面板工单视图不受影响。
- `frontendciphertool/model/engineering-mode.css`：删除已无引用的 `.agent-engineering-ticket-badge` 样式，保留 `.agent-engineering-processing-ticket`。
- `frontendciphertool/index.html`：`CIPHERTOOL_ASSET_VERSION` 由 `20261228-01` 升为 `20261228-02`，`engineering-mode.css` 查询版本同步升为 `20261228-02`，确保浏览器刷新后加载新资源。
- `docs/pr-assets/remove-dup-ticket-badge/`：Before/After 对比图与本记录。

## Before / After 实测
同一场景：真实线上静态页面（`http://127.0.0.1:8081/index.html#damoxing`，即服务器 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`），seed 同一个运行中的工程会话（工单「深色科技风个人作品集响应式网页」，决策 `new`，`engineering_job_id=job_dup_e2e`），本地 mock `/api/agent-jobs/*` 返回 running 视图；同一深色主题。

- 视口：手机 430×932 @2x；桌面 1280×800 @2x。
- **Before（线上基线）**：`CIPHERTOOL_ASSET_VERSION=20261228-01`，`engineering-mode.css?v=20261221-01`。DOM 中同时存在 `.agent-engineering-ticket-badge` ×1 与 `.agent-engineering-processing-ticket` ×1，助手消息文本为：
  ```
  新建工单「深色科技风个人作品集响应式网页」
  正在处理中，您可以随时退出且不影响当前任务
  新建工单「深色科技风个人作品集响应式网页」
  ```
- **After（部署后线上）**：`CIPHERTOOL_ASSET_VERSION=20261228-02`，`engineering-mode.css?v=20261228-02`。DOM 中 `.agent-engineering-ticket-badge` ×0，`.agent-engineering-processing-ticket` ×1，助手消息文本为：
  ```
  正在处理中，您可以随时退出且不影响当前任务
  新建工单「深色科技风个人作品集响应式网页」
  ```
- 消息区域高度：手机 162px → 96px，桌面 164px → 98px（2x 截图）。

## 其他检查
- `node --check frontendciphertool/model/ChatUI.js`、`node --check frontendciphertool/model/AgentJobClient.js` 通过。
- 生产全量检索：除 `AgentJobClient.js` 的 `engineeringTicketLabel` 外，不再有 `agent-engineering-ticket-badge` 创建/引用。
- 两侧截图均无新增 `pageerror`；仅有改动前就存在的无关控制台报错（`electronic/war/circuitjs.html` 的 Service Worker 注册失败）。
- 旧文件已备份到服务器 `/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/remove-dup-ticket-badge-20261228/`。

## 线上部署
- 已直接更新线上 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool` 的 `model/ChatUI.js`、`model/AgentJobClient.js`、`model/engineering-mode.css`、`index.html`，并确认 `http://127.0.0.1:8081/index.html` 返回 `20261228-02`。
- 主分支此前没有工程模式前端代码；本分支中受影响文件为当前线上完整实现 + 本次改动（与既有工程模式 PR 的提交方式一致）。
