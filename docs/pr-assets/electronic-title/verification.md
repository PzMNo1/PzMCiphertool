# 电子实验室手机端标题对齐与缩小验证记录

- 基线：线上此前 `electronic/electionic_lab.css?v=20261216-27`：手机端标题已恢复但字号较大、居中显示在 M 气泡下方一行。
- 本次线上资源版本：`electronic/electionic_lab.css?v=20261216-28`。
- 修改文件：
  - `electronic/electionic_lab.css`：`@media (max-width: 900px)` 中 header 改为水平布局，顶部预留 12px 安全区，左侧为 M 气泡留出 96px 空间；标题字号缩小为 `clamp(0.62rem, 3vw, 0.9rem)`，行高 48px，使其与 M 气泡垂直居中（中心 y=36）且不进入气泡区域；内容区顶部只在标题后留 0.35rem，仿真器紧接其下（iframe top≈67px）。
  - `index.html`：`electionic_lab.css` 版本更新为 `20261216-28`。
  - 线上旧文件备份：`live-backup-20261216-electronic-title-v2/`。
- 交互说明：手机端标题「ELECTRONIC LABORATORY」上移到与左上角 M 侧边栏气泡同一高度并缩小，不会被 M 气泡遮挡。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题，电子实验室「电路模拟」。

- Before：标题隐藏，顶部为空白区域。
- After：标题与 M 气泡持平（中心 y=36）、字号约 11.7px，文本范围 x=157..319，M 气泡 x=20..84，无重叠；iframe 顶部 67px。

对比图：`before-after-electronic-title.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390/360/320 宽度手机触屏上下文执行：

- 390×844：标题文本 `ELECTRONIC LABORATORY`，字号 11.7px，标题文本框 x=157..319 / y=27..44，中心 y=36；M 气泡框 [20,12,84,60]，中心 y=36；重叠判定 false；iframe 顶部 67px；无横向溢出（docW=390）。
- 360 与 320 宽度同样中心对齐（y=36）、无重叠、无横向溢出、无 JS 异常。
- 公网已确认加载 `electronic/electionic_lab.css?v=20261216-28`。
