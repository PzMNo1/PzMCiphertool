# 手机端背景换成调淡后的渐变天空图 — 验证记录

## 基线 / 变更

- **用户提供原图**：`/srv/wxbot/sa-home/state/superagent/media/2026-12-28/7543336188309383000-0-wx-image-7543336188309383000-0.jpg`（940×2172，SHA-256 `c6cfb5e6e599a911c232dd590d4bd5d85919a52519a3d1302254955b252fec7d`）。为上一版渐变天空图（976×2170）调淡后的版本：画面右上天空仍为深蓝灰，底部橙霞降低饱和度并提亮为粉灰，整体更淡；原图无滚动条或其他截图痕迹，未做裁剪或修饰。
- **Before（线上部署前基线）**：
  - 资源版本：`CIPHERTOOL_ASSET_VERSION = '20261228-07'`、`0_zhuyeyangshi.css?v=20261228-03`、`workflow/1_workflow.css?v=20261228-03`。
  - `index.html` SHA-256 `3a9ac8b750c07e84f72e7dae7e5721feb3e85143057bff05e5213cfc2d66030a`
  - `0_zhuyeyangshi.css` SHA-256 `8b661b3c0de057c0189a309e043e8db6c81234e4ffa2ea945363a404b5372739`
  - `workflow/1_workflow.css` SHA-256 `ef88fad745ec08418ea7f1303d88eb93cfb70af6706a27faae2aef0bb87f8cb7`
  - 手机背景：`background/mmmbackground-mobile.jpg`（976×2170，SHA-256 `a0d9acc4440316a79b398a32d5e66c8f3b067058404459c9adeb2d791cf72189`，78,658 字节）、`mmmbackground-mobile.webp`（976×2170，SHA-256 `303c41145442081d91afbccfd233ff53b5372cd3ff5abce15df904e188ee0e84`，14,490 字节）。
- **After（本次部署）**：
  - 资源版本：`CIPHERTOOL_ASSET_VERSION = '20261228-08'`、`0_zhuyeyangshi.css?v=20261228-08`、`workflow/1_workflow.css?v=20261228-08`、`modules.js?v=20261228-08`。
  - `index.html` SHA-256 `8decca4cd0281bc8472ccd5713d155b960fedb5f9dac1da268447f97c279b0d6`
  - `0_zhuyeyangshi.css` SHA-256 `8be05416ab0c9009b80f4252a7fa4be2635646d4178c7085f132e1d819b78c32`
  - `workflow/1_workflow.css` SHA-256 `43e2ac94ac6cc98247bffbe95c03f25435ff74254dd545571aa952d8119b4655`
  - 手机背景：`background/mmmbackground-mobile.jpg`（940×2172，SHA-256 `ca9bb4814b593bb59d5d3bef8be57b5f3c41f3ad15905b3c043e03e756fba76f`，82,657 字节）、`mmmbackground-mobile.webp`（940×2172，SHA-256 `6d00bc831ee7faebc818efc8133944409c004aaa24ddf3ed8434210286a031d6`，15,726 字节）。
- 线上部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/lighter-bg-20261228-232932/`（`index.html`、`0_zhuyeyangshi.css`、`workflow/1_workflow.css`、旧 `mmmbackground-mobile.jpg/webp`）。

## 图片处理

- 用户原图（940×2172，JPEG 175,757 字节）本身为平滑渐变，无滚动条、水印或其他需要清理的痕迹；保持原生分辨率，未放大或裁切。
- 输出 JPEG（quality 94、4:4:4、optimize）与 WebP（quality 90、method 6）两种格式，沿用站点既有 `mmmbackground-mobile.jpg` / `.webp` 文件名。
- 编码保真度（与解码后的用户原图逐像素比较）：JPEG 平均绝对误差 0.051、最大 4；WebP 平均绝对误差 0.602、最大 6（8 位通道值）。

## 实现

- `frontendciphertool/background/mmmbackground-mobile.jpg` / `.webp`：替换为调淡后的渐变天空图（940×2172）。
- `frontendciphertool/0_zhuyeyangshi.css`：手机端（`@media (max-width: 768px)`）固定视口背景层 `body::before` 的图片地址更新为 `url("./background/mmmbackground-mobile.webp?v=20261228-08")`，`position: fixed`、`z-index: -2`、`cover / center / no-repeat` 等其余属性保持不变。
- `frontendciphertool/workflow/1_workflow.css`：手机端 `#workflow-content { --wf-bg-photo: url("../background/mmmbackground-mobile.webp?v=20261228-08"); }`，Workflow 原有网格与渐变遮罩层保持不变。
- `frontendciphertool/index.html`：`CIPHERTOOL_ASSET_VERSION` 与 `0_zhuyeyangshi.css`（preload + stylesheet）、`modules.js`（preload）、`workflow/1_workflow.css` 查询版本统一升至 `20261228-08`，确保 CSS 与图片立即刷新。
- 文本文件行尾与 `main` 保持一致：`index.html` 使用 CRLF，`0_zhuyeyangshi.css` 与 `workflow/1_workflow.css` 使用 LF（线上原 `0_zhuyeyangshi.css` 为 CRLF，本次编辑规范为 LF，无功能/视觉差异）。
- 未修改 `background/background-effects.js`、`.bg-fx-mask` 遮罩、桌面端 `mmmbackground.webp` 及任何布局/文案/按钮样式。

## 验证（真实线上页面 Playwright Chromium headless）

采集参数：全新浏览器上下文、`service_workers=block`、`locale=zh-CN`、固定 `Math.random` 序列（种子 `20261226`）、相同等待时间与页面操作（`#damoxing` → 菜单点击目标模块 → 侧边栏收起 → 回到顶部截图）。Before 在部署前抓取，After 在部署后抓取。

### 截图对比（同一场景 / 视口 / 主题 / 页面状态）

| 场景 | 视口 / DPR | 结果 |
| --- | --- | --- |
| Agent 首页 | 390×844 / 2 | 背景由原渐变天空图变为调淡后的渐变天空图；页面文案、卡片、按钮、遮罩不变 |
| Agent 首页（大屏手机） | 430×932 / 2 | 同上，`cover` 显示完整渐变 |
| Workflow | 390×844 / 2 | `.wf-container` 首个照片层切到新背景，网格与渐变遮罩不变 |
| 加密实验室 · 经典区（长页面） | 390×844 / 2 | `body` 高度 11457px，`body::before` 仍固定为 390×844，滚动 `scrollY=2000` 后仍为 fixed、尺寸 390×844 |
| Agent 桌面端 | 1440×900 / 1 | Before/After 截图 SHA-256 完全一致（`9a4d94f9751dccf6…`），仍使用 `mmmbackground.webp` |
| Workflow 桌面端 | 1440×900 / 1 | Before/After 截图 SHA-256 完全一致（`6ed63852bad4f1d8…`），仍使用 `mmmbackground.webp` |

- 手机端截图 Before/After 的差异全部来自背景图片：`body` 背景为 `none`、`.bg-fx-mask` 计算样式（`position: fixed`、`z-index: -1`、两条渐变及视口尺寸）逐字段一致、`body`/模块高度一致（390×844 Agent 844px、430×932 Agent 932px、Workflow 844px、加密实验室经典区 11457px）。
- 所有采集运行 `pageerror` 为 0；唯一控制台错误来自与本改动无关的既有 `circuitjs.html` Service Worker 注册报错（Before/After 相同）。
- 所有背景与 CSS 请求返回 200：手机端请求 `mmmbackground-mobile.webp?v=20261228-08`，桌面端请求 `mmmbackground.webp`；CSS 请求 `0_zhuyeyangshi.css?v=20261228-08`、`workflow/1_workflow.css?v=20261228-08`。

### 断点矩阵（最终部署后实测，`evidence/matrix/matrix.json`）

| 宽度 | `body::before` | `body` 桌面背景 | 手机背景请求 | Workflow `--wf-bg-photo` |
| ---: | --- | --- | --- | --- |
| 360 / 390 / 430 / 768 | fixed、宽=视口、高=844、z-index -2、手机图 `?v=20261228-08` | none | `mmmbackground-mobile.webp?v=20261228-08`（200） | `../background/mmmbackground-mobile.webp?v=20261228-08` |
| 769 / 1024 / 1440 | none / static | `mmmbackground.webp`（cover、fixed） | `mmmbackground.webp`（200） | `../background/mmmbackground.webp` |

- 手机断点（≤768px）滚动至 `scrollY=2000` 后 `body::before` 仍为 `fixed`、尺寸等于视口；桌面断点（≥769px）无移动背景层。
- 全矩阵 21 次页面加载所有请求状态 200，无页面 `pageerror`。

## 证据图片

- `before-after-agent-mobile.jpg`：Agent 390×844 Before/After
- `before-after-agent-mobile-large.jpg`：Agent 430×932 Before/After
- `before-after-workflow-mobile.jpg`：Workflow 390×844 Before/After
- `before-after-cipher-classic-mobile.jpg`：加密实验室经典区长页面 390×844 Before/After
- `before-after-agent-desktop-unchanged.jpg`：Agent 桌面端 1440×900（保持不变，逐字节一致）
- `before-after-workflow-desktop-unchanged.jpg`：Workflow 桌面端 1440×900（保持不变，逐字节一致）

## 说明 / 限制

- 本次只替换手机端（≤768px）页面背景图，桌面端（>768px）背景、遮罩、布局、文案、按钮均未改动。
- 用户原图宽度为 940px，低于 `background/Agents.md` 中通用桌面背景图“宽度 ≥ 1920px”的说明；因为该图仅用于手机端（站点现有手机背景此前保持 900×1600 / 976×2170 原生分辨率），未做放大，避免失真；`cover / center` 自适应各手机视口。
- 图片 URL 增加 `?v=20261228-08` 以绕过浏览器对同名图片的旧缓存；CSS/JS 查询版本同步升至 `20261228-08`。
- 本分支的 `index.html`、`0_zhuyeyangshi.css`、`workflow/1_workflow.css` 采用当前线上版本，因此与 `main` 的 diff 包含线上已有但尚未合并进 `main` 的改动（含 #90 上一版手机背景）；本工单实际改动见上方“实现”。
- 本环境未配置自动合并 CLI，PR 需人工审查后合并；线上已直接部署，刷新页面即可看到。
