# Workflow 卡片手机端拖动修复验证记录

- 基线：线上部署前 `workflow/workflow.js`、`workflow/1_workflow.css`（`modules.js` 资源版本 `20261216-07`）。
- 本次部署资源版本：`20261216-08`（`index.html` 的 `modules.js` 与 `workflow/1_workflow.css` 查询版本、`modules.js` 的 `loadVersion` 同步更新）。
- 修改文件：
  - `frontendciphertool/workflow/workflow.js`：新增触摸事件支持卡片节点拖动、缩放、端口连线与画布平移；复用原有坐标换算与连线逻辑。
  - `frontendciphertool/workflow/1_workflow.css`：移动端修复算法库抽屉在触摸后因 `:hover` 粘滞导致关闭后仍停留在屏幕内的问题。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本更新至 `20261216-08`。
- 线上部署：已更新 `https://www.paomian233.com` 对应站点文件（`modules.js?v=20261216-08`、`workflow/workflow.js?v=20261216-08`、`workflow/1_workflow.css?v=20261216-08` 返回新内容）。本 PR 仅作变更记录，无需审阅合并。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题；同一操作：从卡片标题栏按下并向右拖动 90px、向下拖动 160px 后松手。

- Before：卡片仍在原位 `40,150`。
- After：卡片移动到 `130,310`。

对比图：`before-after-workflow-mobile-drag.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell，移动触屏上下文，CDP 触摸事件）在本地与线上执行：

- 触摸拖动卡片：从标题栏拖动后节点坐标从 `40,150` 移动到 `130,310`，松手后 `dragging` 状态清除、节点选中；输入框区域触摸不会触发卡片移动。
- 触摸画布平移：在空白区域拖动后节点层 transform 从 `translate(0px, 0px)` 变为 `translate(-120px, -90px)`。
- 触摸卡片缩放：拖动右下缩放手柄后节点尺寸从 `190×220` 变为 `220×245`，松手后 `resizing` 状态清除。
- 触摸端口连线：从输出端口拖到另一卡片输入端口后生成 1 条连线、2 个端口标记为已连接，临时连线清空。
- 算法库抽屉：移动端点选算法项后抽屉自动收起且不因触摸粘滞 hover 停留在屏幕内。
- 桌面回归：1440×900 鼠标拖动节点正常（`280,150` → `370,210`），原有鼠标事件逻辑保持不变。
- 线上确认：`https://www.paomian233.com` 加载 `modules.js?v=20261216-08`、`workflow.js?v=20261216-08`、`1_workflow.css?v=20261216-08`；公网页面执行同一触摸拖动后卡片移动到 `130,310`，无 JS 异常。
