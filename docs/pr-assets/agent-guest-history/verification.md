# Agent 未登录访客历史记录修复验证记录

- 基线：线上部署前 `model/main.js`（资源版本 `modules.js?v=20261216-14`）。
- 本次线上资源版本：`modules.js?v=20261216-20`（`index.html`、`modules.js` 的 `loadVersion` 同步更新，使 `model/main.js?v=20261216-20` 生效）。
- 修改文件：
  - 线上 `frontendciphertool/model/main.js`（该文件线上版本包含较新功能，按最小改动在线修补）：
    - 移除 `GUEST_TEMPLATE_CHATS` 三条示例会话定义与 `seedGuestHistoryTemplates()` 预置逻辑；新增 `cleanupGuestTemplateChats()` 仅清理旧版自动写入的三条示例会话 ID，真实访客历史原样保留。
    - `refreshAgentForCurrentAccount()` 未登录分支不再删除 `chatHistory::guest` 等访客本地存储，改为读取真实访客历史并渲染历史列表、停留在欢迎面板。
    - 移除初始化处重复的示例会话预置调用。
  - 仓库 `frontendciphertool/model/main.js`：未登录分支同样改为保留并展示真实访客历史（仓库主线未包含示例会话预置代码）。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本更新为 `20261216-20`。
  - 线上旧文件备份：`live-backup-20261216-guest-history/`。
- 交互说明：未登录时真实会话继续保存在当前浏览器的 `chatHistory::guest` 中，刷新/切换模块仍保留；旧版假示例会话会被清理，不再自动生成。

## Before / After

同一场景：未登录、浏览器本地预置 1 条真实访客会话（以及旧版 3 条示例会话），打开 Agent 历史侧边栏。

- Before：真实历史被清空并替换为 3 条示例会话。
- After：仅显示保留的真实访客会话「我的真实访客会话」，旧示例会话已清理。

对比图：`before-after-agent-guest-history.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390×844 手机触屏上下文执行：

- 预置真实访客会话 + 3 条旧示例会话后加载：历史列表仅显示 `我的真实访客会话`（1 条），`chatHistory::guest` 中仅保留 `chat_real_guest_1`，页面无「示例会话」文案，无 JS 异常。
- 刷新页面后历史仍显示 `我的真实访客会话`，本地存储保留。
- 全新未登录上下文（无本地历史）：历史列表为空，不再自动生成任何示例会话。
- 已确认线上加载 `modules.js?v=20261216-20` 与 `model/main.js?v=20261216-20`。
