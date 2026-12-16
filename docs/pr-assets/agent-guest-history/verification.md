# Agent 未登录示例会话历史恢复验证记录

- 基线：上一版（资源版本 `20261216-20`）误删示例会话后，未登录时历史侧栏为空。
- 本次线上资源版本：`modules.js?v=20261216-21`（`index.html`、`modules.js` 的 `loadVersion` 同步更新，使 `model/main.js?v=20261216-21` 生效）。
- 修改文件：
  - 线上 `frontendciphertool/model/main.js`：恢复 `GUEST_TEMPLATE_CHATS` 三条示例会话与 `seedGuestHistoryTemplates()`，未登录时补齐示例会话；`refreshAgentForCurrentAccount()` 未登录分支不再删除访客本地历史，改为保留真实访客历史并补齐示例会话，渲染历史列表后停留在欢迎面板。
  - 仓库 `frontendciphertool/model/main.js`：未登录分支同样补齐示例会话并保留真实访客历史。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本更新为 `20261216-21`。
  - 线上旧文件备份：`live-backup-20261216-guest-samples/`。
- 交互说明：未登录时默认展示原有三条示例会话（最近半年电竞酒店的闭店与并购动态 / 今年诺贝尔化学奖的获奖工作 / 画一张基于 STM32 的时空穿梭机），本浏览器已有的真实访客历史也会保留并与示例会话一起显示。

## Before / After

同一场景：未登录、打开 Agent 历史侧边栏（390×844 CSS / DPR 2，深色主题）。

- Before：上一版误删后，历史侧栏为空。
- After：恢复显示 3 条示例会话。

对比图：`before-after-agent-guest-history.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390×844 手机触屏上下文执行：

- 全新未登录上下文：历史侧栏显示 3 条示例会话标题，`chatHistory::guest` 写入 3 条示例会话，无 JS 异常。
- 预置真实访客会话后加载：历史侧栏显示真实访客会话 + 3 条示例会话，`chatHistory::guest` 同时保留真实会话与示例会话。
- 已确认线上加载 `modules.js?v=20261216-21` 与 `model/main.js?v=20261216-21`。
