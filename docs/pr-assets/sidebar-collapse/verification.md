# Workflow 手机端侧边栏点击后收起修复验证记录

- 基线：线上部署前 `0_sidebar_funtion.js` / `0_zhuyeyangshi.css`（资源版本 `20261216-12`）。
- 本次部署资源版本：`20261216-14`（`index.html` 的 `modules.js` 与 `0_zhuyeyangshi.css` 查询版本、`modules.js` 的 `loadVersion` 同步更新）。
- 修改文件：
  - `frontendciphertool/0_sidebar_funtion.js`：在触屏 `pointerdown` 捕获阶段检测点击侧边栏外部时添加 `sidebar-suppressed` 类；点击侧边栏内部/置顶时移除该类。
  - `frontendciphertool/0_zhuyeyangshi.css`：新增 `.sidebar.sidebar-suppressed:not(.sidebar-pinned)` 收起态样式（与线上收起态 64×48 胶囊一致），并禁用收起态菜单/搜索框/置顶按钮的指针事件。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本更新至 `20261216-14`。
- 线上部署：已直接更新 `https://www.paomian233.com` 对应站点文件（`0_sidebar_funtion.js?v=20261216-14`、`0_zhuyeyangshi.css?v=20261216-14` 生效）。本 PR 仅作变更记录，无需审阅合并。

## 原因

Workflow 手机端触摸拖动需要调用 `touchstart` 的 `preventDefault()` 来阻止页面滚动，这同时会抑制浏览器补发的鼠标事件；全局侧边栏此前依赖 `:hover` 粘滞状态，点击画布后无法清除 hover，导致侧边栏保持展开无法收起。现改为显式在画布等外部区域按下时添加收起态类，不依赖 hover 清除。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题；侧边栏展开状态下点击画布空白处一次。

- Before：侧边栏仍保持展开（宽度 220px）。
- After：侧边栏收起为 64×48 胶囊（`sidebar sidebar-suppressed`）。

对比图：`before-after-sidebar-collapse.jpg`（左 Before / 右 After）。

## 验证

- Playwright 手机触屏上下文：悬停展开侧边栏宽度 220px；触摸画布后侧边栏宽度变为 64×48 并带 `sidebar-suppressed`；再次触摸侧边栏后恢复展开；置顶（`sidebar-pinned`）状态下触摸外部不会被收起。
- Workflow 触摸拖动卡片仍正常（`40,150 → 80,200`），无 JS 异常。
- 桌面端鼠标右键/拖动/悬停行为不受影响（仅非 mouse 的 `pointerType` 且未置顶时添加收起态）。
- 公网确认：`https://www.paomian233.com` 已加载 `0_sidebar_funtion.js?v=20261216-14` 与 `0_zhuyeyangshi.css?v=20261216-14`。
