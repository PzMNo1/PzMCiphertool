# Workflow 手机端算法库按钮样式与收起修复验证记录

- 基线：线上部署前 `workflow/1_workflow.css`（`index.html` 引用 `1_workflow.css?v=20261216-08`）。
- 本次部署资源版本：`workflow/1_workflow.css?v=20261216-16`（仅 CSS 与 `index.html` 查询版本更新）。
- 修改文件：
  - `frontendciphertool/workflow/1_workflow.css`：
    - 手机端 `.wf-toolbar-toggle` 层级提升至 `z-index: 46`（高于抽屉 `40` 和遮罩 `36`），打开抽屉后仍可点击同一按钮收起；抽屉顶部留出 64px 空间避免遮挡搜索框。
    - 按钮样式改为绿色发光透明风格：2px `#2ecc71` 边框、半透明背景、绿色外发光与内发光、浅绿文字与绿色圆点，悬停/按下时加亮。
  - `frontendciphertool/index.html`：`workflow/1_workflow.css` 版本更新为 `20261216-16`。
- 线上部署：已更新 `https://www.paomian233.com` 对应站点文件。本 PR 仅作变更记录，无需审阅合并。

## 修复内容

- 打开算法库抽屉时，「算法库」按钮保持在抽屉上层，点击可收起侧边栏；抽屉列表/搜索框不再覆盖该按钮的点击区域。
- 按钮由蓝色边框/深色不透明背景改为绿色发光透明样式（边框 `#2ecc71`、背景透明玻璃模糊、外发光 + 内发光）。

## Before / After

对比图：`before-after-workflow-library-toggle.jpg`（含按钮样式 Before/After 及抽屉打开状态图）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390×844 手机触屏上下文执行：

- 按钮样式计算值：边框 `2px solid rgb(46,204,113)`、背景 `rgba(4,20,12,0.32)`、`z-index: 46`、外发光/内发光均为绿色、文字 `rgb(234,255,242)`。
- 触摸顶部「算法库」按钮一次：抽屉打开（`#wf-toolbar.open` 为 true，点击落点为 `wf-toolbar-toggle`）；再次触摸同一位置：抽屉关闭（open=false）。
- 点击画布遮罩仍可关闭抽屉，Workflow 卡片触摸拖动保持正常，无 JS 异常。
- 线上已确认 `index.html` 引用 `workflow/1_workflow.css?v=20261216-16`。
