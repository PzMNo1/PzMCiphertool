# 逻辑区谜题求解器手机端适配验证记录

- 基线：线上部署前逻辑区原实现（`logic/logicdiv/0_logic_ui.js` 旧版、`logic/logicbatch.js` `20261021-3`）。
- 本次部署资源版本：`20261216-07`（`index.html` 的 `modules.js`、`modules.js` 的 `loadVersion`、`logic/logicbatch.js` 的谜题脚本版本同步更新）。
- 修改文件：
  - `frontendciphertool/logic/logicdiv/0_logic_ui.js`：移动端工作区单列布局、面板宽度自适应、标题换行、说明折叠、网格按可用宽度自动缩放（CSS zoom）、触摸长按模拟右键 `contextmenu`。
  - `frontendciphertool/logic/logicbatch.js`：插入/显示工作区及初始化网格后触发适配刷新；资源版本号更新。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本号更新，确保线上获取新脚本。
- 线上部署：已更新 `https://www.paomian233.com` 对应站点文件（`modules.js?v=20261216-07`、`logic/logicbatch.js?v=20261216-07`、`logic/logicdiv/0_logic_ui.js?v=20261216-07` 均返回新内容）。本 PR 仅作变更记录，无需审阅合并。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题。

- 手机端 Battleship 顶部：`before-after-mobile-battleship-top.jpg`（左 Before / 右 After）。
- 手机端 Battleship 网格：`before-after-mobile-battleship-grid.jpg`（左 Before / 右 After）。
- 手机端 Nonogram 网格：`before-after-mobile-nonogram-grid.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell，移动触屏上下文）在本地执行：

- 覆盖全部 61 个逻辑谜题（`window.logicPuzzleLoader.puzzles`）：
  - 默认尺寸：工作区、面板及网格均无横向溢出（`scrollWidth <= clientWidth`，`documentElement.scrollWidth = 390`）。
  - 将尺寸输入调到最大值并点击生成/重置后：全部 61 个谜题网格自动缩放到面板内，仍无横向溢出；最大网格最小缩放比约 `0.305`（15×15 Gokigen），默认尺寸与最大尺寸均无 JS 异常。
- 交互抽检：Battleship / Akari / Nonogram / Slitherlink / Yin Yang 均可点击“简单示例”并“求解谜题”，统计与解导航正常；Battleship 网格点击与触屏长按右键清除功能正常，长按后移动会取消长按。
- 说明折叠：手机端默认收起，点击标题可展开/收起，展开后仍无横向溢出；键盘 Enter/Space 可切换。
- 响应式：320×568、390×844、844×390（横屏）均无横向溢出；从桌面切回手机后缩放自动重算。
- 桌面端 1440×900：全部谜题保持原有两栏布局（`flex-direction: row`），未触发缩放（`zoom: 1`），`neon-title` 保持 `nowrap`，说明文字默认展开，无视觉改动。
- 线上校验：`https://www.paomian233.com/index.html` 返回 `modules.js?v=20261216-07`；对应 `logicbatch.js` 与 `0_logic_ui.js` 返回 200 且包含新逻辑；线上页面打开 Battleship 后工作区无横向溢出、网格完整显示。
