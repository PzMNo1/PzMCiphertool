# Agent 模块模型输出气泡透明化 — 验证记录

## 结论

- Agent 模块（`frontendciphertool/model/`，不是悬浮球 agentmaster）中所有 `assistant-message` 外层绿色气泡已改为全透明、无边框、无阴影、无内边距。
- 用户消息 `.user-message`（蓝色气泡）样式与改动前逐项一致，未受影响。
- 流式输出、完成后、历史恢复、未登录提示四类助手消息均已验证为透明无边框。
- 改动仅涉及外层消息容器 `.assistant-message`；消息内部的运行状态条、运行面板、思维链面板、工具卡片等组件保留各自原有样式。

## 基线与变更

| 项 | Before | After |
| --- | --- | --- |
| 线上 `index.html` 引用的 Agent 样式 | `./model/2_damoxing.css?v=20261226-05` | `./model/2_damoxing.css?v=20261227-01` |
| 全局资源版本 `CIPHERTOOL_ASSET_VERSION` | `20261226-09` | `20261226-09`（仅 CSS 变更，单独刷新 CSS 版本） |
| `.assistant-message` 背景 | `rgba(46, 204, 113, 0.1)` | `transparent`（计算值 `rgba(0, 0, 0, 0)`） |
| `.assistant-message` 边框 | `1px solid rgba(255, 255, 255, 0.05)` | `none` |
| `.assistant-message` 阴影 / 圆角 / 内边距 | `0 2px 8px rgba(0, 0, 0, 0.1)` / `2px 12px 12px` / `12px 16px`（手机 `10px 12px`） | `none` / `0` / `0` |
| `.user-message` | 蓝色气泡 | 不变 |

代码改动：

- `frontendciphertool/model/2_damoxing.css`：把 `.assistant-message` 基础样式块改为优先级更高的 `.message.assistant-message`，覆盖 `.message` 的背景、边框、阴影、圆角和内边距；同时保留手机端 `@media` 中 `.message` 内边距不会重新作用到助手消息。
- `frontendciphertool/index.html`：Agent 样式引用版本 `20261117-02` → `20261227-01`。

## 真实线上采集场景

- 站点：`https://www.paomian233.com/index.html#damoxing`（真实线上页面与资源）。
- 登录态：仅向 `localStorage` 预置测试账号 token；`/api/*` 使用固定 mock 响应，不请求真实后端、不暴露任何真实账号或聊天内容。
- 会话：用页面真实 `ChatUI` 渲染方法生成同一段两轮会话（第一轮为流式完成后消息，第二轮为历史记录恢复消息），用户与助手消息各两条。
- 视口 / 主题：
  - 桌面：`1280×800`，DPR 1，深色主题。
  - 手机：`390×844`，DPR 2，`isMobile + hasTouch`，深色主题。
- 随机数：使用固定种子，保证背景与界面完全一致。
- 采集时间：Before 在部署前抓取；After 在部署后抓取。

原始截图：`before-desktop.png`、`after-desktop.png`、`before-mobile.png`、`after-mobile.png`。
原始 DOM / 计算样式记录：`before-*.json`、`after-*.json`。
合并验证记录：`verify-live.json`。

## 结果

- Before：两条助手消息均为绿色半透明圆角气泡 + 白色细边框 + 阴影 + 内边距。
- After：两条助手消息容器计算样式均为 `background-color: rgba(0, 0, 0, 0)`、`border: 0px none`、`box-shadow: none`、`padding: 0px`；正文直接显示在聊天区背景上。
- 用户消息：桌面与手机下所有用户气泡的 `background-color`、`border`、`border-radius`、`box-shadow`、`padding`、`color`、`max-width` 与 Before 完全一致。
- 连续会话中第二条助手消息（`displayMessageFromHistory` 路径）同样透明无边框。
- 流式状态（`is-streaming`）、完成后状态、未登录提示 `.agent-login-required`、手机端均透明无边框；登录按钮仍可见可点。
- 页面无 `pageerror`；线上 `curl` 已确认 `2_damoxing.css?v=20261227-01` 包含新规则，`index.html` 引用新版本。
- 内部组件未改动：`.agent-run-status`、`.agent-run-panel`、`.agent-thought-panel` 的计算样式与改动前一致。

## 限制

- 线上 `main` 落后于实际部署版本；本次分支仅包含 `2_damoxing.css` 与 `index.html` 中该 CSS 版本引用两处变更，部署时直接更新线上文件并保留线上其他未合并改动。后续若用旧副本覆盖部署，可能回退线上其他内容。
