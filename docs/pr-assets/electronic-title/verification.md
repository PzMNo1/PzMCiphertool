# 电子实验室手机端标题居中放大与光晕修复验证记录

- 基线：上一版 `electronic/electionic_lab.css?v=20261216-28` 标题偏右、字号约 11.7px，且 `overflow:hidden` 裁切了文字光晕/阴影，四边出现明显方块边缘。
- 本次线上资源版本：`electronic/electionic_lab.css?v=20261216-29`。
- 修改文件：
  - `electronic/electionic_lab.css`：
    - `@media (max-width: 900px)` 中 header 改为真正居中（左右各 10px 内边距，不再为 M 气泡额外挤占左侧），标题文本中心与视口中心一致。
    - 标题字号放大为 `clamp(0.62rem, 3.6vw, 0.95rem)`（390 宽约 14px，360 宽约 13px），另设 ≤350px 宽度的小屏字号 `clamp(0.58rem, 3.3vw, 0.78rem)`；保持行高 48px，使标题垂直中心与 M 气泡中心（y=36）一致。
    - 标题改为 `overflow: visible; text-overflow: clip`，不再裁切 text-shadow 光晕，去掉四边方块状裁切边缘。
  - `index.html`：`electionic_lab.css` 版本更新为 `20261216-29`。
  - 线上旧文件备份：`live-backup-20261216-electronic-title-v3/`。
- 交互说明：标题居中显示、字号增大，与左上角 M 气泡同高但不相交；光晕完整柔和。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题，电子实验室「电路模拟」。

- Before：标题隐藏、顶部空白。
- After：标题居中（文本中心 x=195）、与 M 气泡同高（y=36）、字号约 14px，无裁切边缘。

对比图：`before-after-electronic-title.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390/360/320 宽度手机触屏上下文执行：

- 390×844：标题文本范围 x=99..291、中心 x=195（视口中心）；y=26..46、中心 y=36（M 气泡中心）；字号 14.04px；M 气泡 [20,12,84,60]；重叠判定 false；`overflow: visible`；iframe 顶部 67px。
- 360×844：标题中心 x=180（视口中心），中心 y=36，字号 12.96px，无重叠。
- 320×844：标题中心 x=160（视口中心），中心 y=36，字号 10.56px，无重叠。
- 三种宽度均无横向溢出、无 JS 异常；公网已确认加载 `electronic/electionic_lab.css?v=20261216-29`。
