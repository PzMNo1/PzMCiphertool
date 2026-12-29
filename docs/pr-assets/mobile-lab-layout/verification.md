# 电子实验室手机端：切换按钮、ZiroEDA 选项与面板布局 · 验证记录（20261229-12）

## 场景与基线

- 页面：本地静态服务 `frontendciphertool/`（与线上同源结构）。After 为工作区改动版（资源版本 `20261229-12`）；Before 为同一仓库基线提交 `1051358`（ZiroEDA 替换分支当前版本，线上 `20261229-10`/`-11` 的电子实验室资源与该基线一致，仅 `?v` 查询串不同）。
- 操作路径：打开首页 → 侧边栏「电子实验室」→ 点击 ZiroEDA 子模块 → 等待 PCB 加载完成。
- 环境：全新浏览器上下文、zh-CN、禁用 Service Worker；手机 390×844 @2x（`is_mobile + has_touch`）；桌面 1440×900；横屏 844×390；补充 412×915、360×640。
- 脚本：`scripts/test_mobile.py`、`test_desktop.py`、`test_sizes.py`、`capture_menu.py`（工单目录）；原始采集数据见同目录 `*-capture.json`。

## 截图对比（同一场景、同一视口与主题）

- [before-after-mobile.png](./before-after-mobile.png)（390×844 @2x 整页对比）
- [before-after-mobile-detail.png](./before-after-mobile-detail.png)（右侧面板区域对比）
- 原始截图：`before-mobile-390x844.png` / `after-mobile-390x844.png`
- 菜单下拉放大证据：`after-mobile-menu.png`（触摸展开「文件」菜单，菜单项高 64px、字号 28px）
- 桌面未受影响：`before-after-desktop.png`（1440×900，Before/After 指标一致）
- 采集数据：`before-capture.json` / `after-capture.json`、`before-desktop-capture.json` / `after-desktop-capture.json`

## 本轮用户反馈对应的改动

1. **切换按钮上移**：`electionic_lab.css` 手机端（`<=900px`）的 `electronic-submodule-nav` 由右下角（`bottom: 88px`）改为右侧中部（`top: 56%; transform: translateY(-50%)`），落在右侧面板图层列表与「选择筛选器」之间的空白区；横屏矮视口（`max-height: 480px`）仍停顶部留白区并重置 `transform`。
2. **筛选选项放大**：`pzma-overrides.css` 新增手机端规则（`@media (max-width: 1024px) and (min-height: 720px)`）：选择筛选器行高 60px、字号 26px、勾选框 32px（原 22px / 14.67px / 16px，均为 1024px 虚拟像素）；右侧面板加宽到 380px，并在底部预留 132px 给站内 58px Agent 悬浮球，避免遮住「规则域 / 其他项目 / 点」。
3. **面板整体放大**：同一媒体查询下菜单栏 64px 高 / 30px 字号、下拉项 64px / 28px、菜单快捷键 22px、侧边工具栏按钮 44px（原 30px）、横向工具条图标 26px（原 24px，按钮尺寸不变以保留右侧 Order PCB 入口）、图层行 30.34px 高 / 21px 字号（原 19.98px / 13.33px）、右侧面板宽 380px（原 255px）、面板标题 22px、标签页 24px、预设下拉 20px/44px、状态栏 42px 高 / 20px 字号（原 23px / 14.67px）、信息条 18px；顶部工具条组合框保持 16px 紧凑尺寸，网格尺寸控件仍可见。
4. **横屏矮视口兜底**：`max-width: 1024px and max-height: 719px` 仅保留原菜单/下拉项放大（56px/24px 与 56px/22px），其余面板不放大，避免右侧面板在横屏矮视口中被挤出可视区。
5. **资源版本**：`20261229-10` → `20261229-12`（`index.html`、`modules.js`、`electronic_lab.js`、`ZiroEDA/index.html`、`demo/ecc83/index.html`、`demo/ecc83/pcb/index.html`）；同步更新 `electronic/Agents.md` 与 `ZiroEDA/PZMA-README.md`。

## 验证结果

### 手机 390×844 @2x（After 20261229-12）

| 指标 | Before（基线 1051358） | After |
| --- | --- | --- |
| 子模块按钮 rect（页 CSS px） | `[296,674,86,82]`（右下角） | `[296,431.6,86,82]`（右侧中部） |
| 按钮与选择筛选器面板重叠 | 319.7 px² | 0 |
| 按钮与最后一行图层重叠 | 0 | 0 |
| Agent 悬浮球与选择筛选器面板重叠 | 3364 px² | 0 |
| 选择筛选器面板 rect（页 CSS px） | `[292.9,752.3,97.1,68.9]` | `[245.3,575.0,144.7,181.1]` |
| 筛选选项行高 / 字号（虚拟 px） | 22 / 14.67 | 60 / 26 |
| 筛选勾选框（虚拟 px） | 16 | 32 |
| 筛选器内容滚动高度 / 可视高度 | 164 / 164 | 430 / 430（13 项全部可见） |
| 菜单栏高度 / 字号（虚拟 px） | 56 / 24 | 64 / 30 |
| 下拉项高度 / 字号（虚拟 px） | 56 / 22 | 64 / 28 |
| 图层行高 / 字号（虚拟 px） | 19.98 / 13.33 | 30.34 / 21 |
| 侧边工具栏按钮（虚拟 px） | 30 | 44 |
| 右侧面板宽度（虚拟 px） | 255 | 380 |
| 状态栏高度 / 字号（虚拟 px） | 23 / 14.67 | 42 / 20 |
| 页面横向溢出 | 0 | 0 |

交互（After，真实 touch 事件）：

- 选择筛选器「文本」：触摸标签后 checkbox `true → false`，再次触摸恢复 `true`（Before 同样操作因被 Agent 悬浮球遮挡，`true → true` 未切换）。
- 顶部菜单「偏好设置」：触摸展开下拉，4 个菜单项均高 64px、字号 28px；`elementFromPoint` 命中菜单项容器。
- 子模块切换：触摸「电路模拟」/「ZiroEDA」后 active 面板与 `aria-pressed` 正确切换。
- ZiroEDA 加载：`#ziroeda-loading` 遮罩正常收起；无 pageerror；`iframe` 地址为 `.../demo/ecc83/pcb/?v=20261229-12`。
- 说明：本地分支基于旧 main，缺少其他 PR 的 `pwa.js`、`model/*` 等脚本，控制台出现与电子实验室无关的 404；Before/After 相同，线上主分支已包含这些文件。

### 其他窗口尺寸

- 412×915 @2x：按钮 rect `[318,471,86,82]`，与最后一行图层/筛选器重叠均为 0；筛选器面板 `[259.1,630.9,152.9,191.5]`。
- 844×390（横屏）：Before/After 指标一致（菜单栏 56px、右侧面板 255×208、筛选器面板高 181、状态栏 23px），按钮均位于顶部 `[670,10,166,44]`。
- 360×640：按钮 rect `[266,317,86,82]`，右侧可用空白区不足，会覆盖底部几行图层右侧（最后一行重叠 903 px²）并压到选择筛选器面板顶部约 7px；筛选选项仍可见。390×844 与 412×915 等常见尺寸无重叠。
- 1440×900（桌面）：Before/After 指标完全一致（菜单栏 30px/14.67px、右侧面板 255px、筛选器 22px 行 / 16px 勾选框 / 14.67px 字号、图层行 20px/13.33px、工具条按钮 30px），无横向溢出。

## 自动检查

- `node --check frontendciphertool/modules.js`、`node --check frontendciphertool/electronic/electronic_lab.js` 通过；`pzma-overrides.css` 花括号配对 104/104。
- 版本 `20261229-12`：`window.CIPHERTOOL_ASSET_VERSION === "20261229-12"`，`modules.js` / `electionic_lab.css` / `ZiroEDA` 入口及 `pzma-overrides.css` 均以 `?v=20261229-12` 加载并返回 200。

## 限制与说明

- 手机端仍是「1024px 虚拟桌面宽度整体缩放」方案，不是原生触控 UI；本次把缩放后的主要面板与选项放大到原来的约 1.5–2.7 倍（筛选选项行高约 2.7 倍、勾选框 2 倍）。
- 选择筛选器仍为两列网格布局；在 1024px 虚拟宽度下 13 项全部可见，无内部滚动。
- 360×640 等超小屏、或浏览器工具栏占用较多高度导致可用空白不足的极端尺寸，按钮可能与图层列表底部/筛选器顶部局部重叠；横屏矮视口采用原始面板尺寸以避免布局挤爆。
- 未改动 `war/`、`ZiroEDA/assets/` 哈希产物与 agentmaster 样式；ZiroEDA 画布预览保持原样。
- 截图使用 zh-CN 语言环境；其他语言标签更长时按 380px 右栏宽度换行/截断，未做额外验证。

## 线上部署与复测（2026-12-29 14:23，资源版本 20261229-12）

- 按用户要求跳过 GitHub 合并，直接部署到线上 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`；备份位于 `/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/mobile-lab-layout-20261229-142310`（10 个文件）。
- 部署文件：`index.html`、`modules.js`、`electronic/electronic_lab.js`、`electronic/electionic_lab.css`、`electronic/Agents.md`、`electronic/ZiroEDA/{pzma-overrides.css,PZMA-README.md,index.html}`、`electronic/ZiroEDA/demo/ecc83/index.html`、`electronic/ZiroEDA/demo/ecc83/pcb/index.html`；只替换这些文件，保留线上其他较新的主分支文件。
- 线上校验（`https://www.paomian233.com/index.html`，390×844 @2x，全新上下文）：`CIPHERTOOL_ASSET_VERSION === "20261229-12"`；`index.html`、`modules.js?v=20261229-12`、`electronic_lab.js?v=20261229-12`、`electionic_lab.css?v=20261229-12`、`pzma-overrides.css?v=20261229-12`、`pzma-prelude.js?v=20261229-12`、`ZiroEDA/demo/ecc83/pcb/?v=20261229-12` 均返回 200。
- 线上布局指标与本地 After 一致：按钮 `[296,431.6,86,82]`；与最后一行图层、筛选器面板重叠均为 0；Agent 悬浮球与筛选器面板重叠 0；筛选器面板 `[245.3,575.0,144.7,181.1]`、内容滚动/可视 430/430；菜单栏 64px/30px；下拉项 64px/28px；页面横向溢出 0。
- 线上触摸交互：筛选器「文本」`true → false → true`；触摸展开「偏好设置」下拉 4 项（64px/28px）；「电路模拟」/「ZiroEDA」切换正常；`iframe` 加载 `.../demo/ecc83/pcb?v=20261229-12`；仅存在既有的 Service Worker 注册提示（禁用 SW 时）与库索引 `index.json` 中止请求，无 pageerror。
- 线上 After 截图：`after-mobile-live-390x844.png`；采集数据：`after-live-capture.json`。
