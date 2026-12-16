# Workflow 手机端算法库按钮样式调整验证记录

- 基线：线上部署前 `workflow/1_workflow.css`（`index.html` 引用 `1_workflow.css?v=20261216-08`）。
- 本次部署资源版本：`workflow/1_workflow.css?v=20261216-17`（仅 CSS 与 `index.html` 查询版本更新）。
- 修改文件：
  - `frontendciphertool/workflow/1_workflow.css`：完全参考 Agent 输入区绿色按钮（`#agent-plugin-btn` / `.cyber-button`）：`2px solid #2ecc71` 边框、`border-radius: 6px`、透明背景（`transparent`，无背景模糊遮罩）、`0 0 8px rgba(46,204,113,.5)` 外发光与 `inset 0 0 4px rgba(46,204,113,.5)` 内发光、`#ecf0f1` 文字、`0.64rem` 字号、`600` 字重、`1px` 字距、`0 10px` 内边距；移除原来的圆点装饰。
  - `frontendciphertool/index.html`：`workflow/1_workflow.css` 版本更新为 `20261216-17`。
- 交互逻辑：未改动 `z-index`（保持 32）、抽屉顶部内边距（保持 16px）及任何 JS 事件逻辑；仅样式调整。
- 线上部署：已更新 `https://www.paomian233.com` 对应站点文件。本 PR 仅作变更记录，无需审阅合并。

## Before / After

对比图：`before-after-workflow-library-toggle.jpg`（左 Before 蓝框深色背景 / 右 After 绿色发光透明）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390×844 手机触屏上下文执行：

- 按钮样式计算值：边框 `2px solid rgb(46,204,113)`、`border-radius: 6px`、背景 `rgba(0,0,0,0)`、`backdrop-filter: none`、外发光/内发光 `0 0 8px / inset 0 0 4px` 均为 `rgba(46,204,113,.5)`、文字 `rgb(236,240,241)`、字号 `10.24px`、字重 `600`、`z-index: 32`，与参考按钮 `#agent-plugin-btn` 一致。
- 抽屉顶部内边距仍为 16px，原有打开/关闭交互逻辑未改动，无 JS 异常。
- 线上已确认 `index.html` 引用 `workflow/1_workflow.css?v=20261216-19`。
