# 电子实验室手机端标题恢复验证记录

- 基线：线上此前 `electronic/electionic_lab.css?v=20261030-31` 在 `@media (max-width: 900px)` 中将 `.electronic-module-header .neon-title` 设为 `display:none`，并把 header 高度压为 0，手机端顶部只剩 72px 空白。
- 本次线上资源版本：`electronic/electionic_lab.css?v=20261216-27`。
- 修改文件：
  - `electronic/electionic_lab.css`：`@media (max-width: 900px)` 中移除标题隐藏并恢复显示：header 改为纵向居中布局、顶部预留安全区 + 60px 避开左上角品牌胶囊，标题使用响应式字号（clamp 1.05rem–1.5rem）并居中显示；内容区 `padding-top` 从 72px 改为 0，仿真器紧接标题下方。
  - `index.html`：`electionic_lab.css` 版本更新为 `20261216-27`。
  - 线上旧文件备份：`live-backup-20261216-electronic-title/`。
- 交互说明：手机端现在重新显示「ELECTRONIC LABORATORY」标题；子模块切换按钮仍在右下角，标题不会与左上角品牌胶囊重叠。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题，电子实验室「电路模拟」。

- Before：标题隐藏，顶部为空白区域。
- After：标题「ELECTRONIC LABORATORY」显示在顶部，仿真器紧接标题（iframe 顶部约 92px）。

对比图：`before-after-electronic-title.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390×844 手机触屏上下文执行：

- 标题计算样式 `display: block`，文本 `ELECTRONIC LABORATORY`，字号 18.72px，位置 `x=10..380, y=60..83`，不与左上角品牌胶囊（bottom=60）重叠。
- header 高度约 83px，iframe 顶部 92px，紧接标题；无横向溢出（docW=390）；无 JS 异常。
- 公网已确认加载 `electronic/electionic_lab.css?v=20261216-27`。
