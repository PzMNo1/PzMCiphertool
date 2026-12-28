# 手机端背景图替换为指定渐变天空图 — 验证记录

## 基线 / 变更

- **用户提供原图**：`/srv/wxbot/sa-home/state/superagent/media/2026-12-28/7543113469124652000-0-wx-image-7543113469124652000-0.jpg`（976×2170，SHA-256 `730f1527d9ebfc9447208877867ad891868cfd9a8892f3b21faa28be311f6d43`）。
- **Before（线上部署前基线）**：
  - 资源版本：`CIPHERTOOL_ASSET_VERSION = '20261228-02'`、`0_zhuyeyangshi.css?v=20261228-01`、`workflow/1_workflow.css?v=20261226-06`。
  - `index.html` SHA-256 `3499d6b29f7acbe2e7ebb58eb01bf1e7064ffe8c5219375dc2b935f7c9ca2f0e`
  - `0_zhuyeyangshi.css` SHA-256 `80e3b8dd03ca5fc9b36153a68eeafa418b256dd47c65f4ade9433712915fcbdf`
  - `workflow/1_workflow.css` SHA-256 `c93280b223ea604be9efdf9ee2b11b7caeaae081aef3d1b953a60b6f63e9fea1`
  - 手机背景：`background/mmmbackground-mobile.jpg`（900×1600，SHA-256 `e523096910203eee4300286aaec0c2b5b06692a2f636d61fcc568a65749f325f`）、`mmmbackground-mobile.webp`（SHA-256 `582dd4a92b00fb4e010aa41f73630e5a2676cb30c18f7c68b5458a9256bf8417`）。
- **After（本次部署）**：
  - 资源版本：`CIPHERTOOL_ASSET_VERSION = '20261228-03'`、`0_zhuyeyangshi.css?v=20261228-03`、`workflow/1_workflow.css?v=20261228-03`。
  - `index.html` SHA-256 `5fa8f97e9d9deb7f903b0016233f4977e870c9d25c1f403125aa12516cc34352`
  - `0_zhuyeyangshi.css` SHA-256 `8b661b3c0de057c0189a309e043e8db6c81234e4ffa2ea945363a404b5372739`
  - `workflow/1_workflow.css` SHA-256 `ef88fad745ec08418ea7f1303d88eb93cfb70af6706a27faae2aef0bb87f8cb7`
  - 手机背景：`background/mmmbackground-mobile.jpg`（976×2170，SHA-256 `a0d9acc4440316a79b398a32d5e66c8f3b067058404459c9adeb2d791cf72189`，78,658 字节）、`mmmbackground-mobile.webp`（976×2170，SHA-256 `303c41145442081d91afbccfd233ff53b5372cd3ff5abce15df904e188ee0e84`，14,490 字节）。
- 线上部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/mobile-bg-gradient-20261228-084600/`（`index.html`、`0_zhuyeyangshi.css`、`workflow/1_workflow.css`、旧 `mmmbackground-mobile.jpg/webp`）。

## 图片处理

- 用户原图为竖屏手机截图（976×2170），左侧上部（x≈15–22、y≈304–471）带有一条约 8×168px 的浅色滚动条/指示条痕迹。
- 仅清理该痕迹：将 x=10–30、y=296–478 区域按左右相邻列做线性插值还原纵向渐变；其余区域保持原图。原图尺寸不变，未放大或裁切。
- 输出 JPEG（quality 94、4:4:4、optimize）与 WebP（quality 90、method 6）两种格式，保持与站点既有 `mmmbackground-mobile.jpg` / `.webp` 文件名一致。

## 实现

- `frontendciphertool/background/mmmbackground-mobile.jpg` / `.webp`：替换为上述渐变天空图。
- `frontendciphertool/0_zhuyeyangshi.css`：手机端（`@media (max-width: 768px)`）固定视口背景层 `body::before` 的图片地址更新为 `url("./background/mmmbackground-mobile.webp?v=20261228-03")`，`position: fixed`、`z-index: -2`、`cover / center / no-repeat` 等其余属性保持不变。
- `frontendciphertool/workflow/1_workflow.css`：手机端 `#workflow-content { --wf-bg-photo: url("../background/mmmbackground-mobile.webp?v=20261228-03"); }`，Workflow 原有网格与渐变遮罩层保持不变。
- `frontendciphertool/index.html`：`CIPHERTOOL_ASSET_VERSION` 与 `0_zhuyeyangshi.css`（preload + stylesheet）、`workflow/1_workflow.css` 查询版本统一升至 `20261228-03`，确保 CSS 与图片立即刷新。
- 未修改 `background/background-effects.js`、`.bg-fx-mask` 遮罩、桌面端 `mmmbackground.webp` 及任何布局/文案/按钮样式。

## 验证（真实线上页面 Playwright Chromium headless）

采集参数：全新浏览器上下文、`service_workers=block`、`locale=zh-CN`、固定 `Math.random` 序列（种子 `20261226`）、相同等待时间与页面操作（`#damoxing` → 菜单点击目标模块 → 侧边栏收起 → 回到顶部截图）。Before 在部署前抓取，After 在部署后抓取。

### 截图对比（同一场景 / 视口 / 主题 / 页面状态）

| 场景 | 视口 / DPR | 结果 |
| --- | --- | --- |
| Agent 首页 | 390×844 / 2 | 背景由未来城市图变为用户指定渐变天空图；页面文案、卡片、按钮、遮罩不变 |
| Agent 首页（大屏手机） | 430×932 / 2 | 同上，`cover` 显示完整渐变 |
| Workflow | 390×844 / 2 | `.wf-container` 首个照片层切到新背景，网格与渐变遮罩不变 |
| 加密实验室 · 经典区（长页面） | 390×844 / 2 | `body` 高度 11457px，`body::before` 仍固定为 390×844，滚动 `scrollY=2000` 后仍为 fixed、尺寸 390×844 |
| Agent 桌面端 | 1440×900 / 1 | Before/After 截图 SHA-256 完全一致（`0b718992ae4b2f85…`），仍使用 `mmmbackground.webp` |
| Workflow 桌面端 | 1440×900 / 1 | Before/After 截图 SHA-256 完全一致（`6ed63852bad4f1d8…`），仍使用 `mmmbackground.webp` |

- 所有采集运行 `pageerror` 为 0；唯一控制台错误来自与本改动无关的既有 `circuitjs.html` Service Worker 注册报错（Before/After 相同）。
- 所有背景与 CSS 请求返回 200：手机端请求 `mmmbackground-mobile.webp?v=20261228-03`，桌面端请求 `mmmbackground.webp`；CSS 请求 `0_zhuyeyangshi.css?v=20261228-03`、`workflow/1_workflow.css?v=20261228-03`。
- `.bg-fx-mask` 计算样式（`position: fixed`、`z-index: -1`、两条渐变及视口尺寸）Before/After 逐字段一致。
- 页面 `body` / 模块高度 Before/After 完全一致（390×844 Agent 844px、430×932 Agent 932px、Workflow 844px、加密实验室经典区 11457px、桌面 900px）。

### 断点矩阵（部署后实测，`evidence/matrix/matrix.json`）

| 宽度 | `body::before` | `body` 桌面背景 | 手机背景请求 | Workflow `--wf-bg-photo` |
| ---: | --- | --- | --- | --- |
| 360 / 390 / 430 / 768 | fixed、宽=视口、高=844、z-index -2、手机图 `?v=20261228-03` | none | `mmmbackground-mobile.webp?v=20261228-03`（200） | `../background/mmmbackground-mobile.webp?v=20261228-03` |
| 769 / 1024 / 1440 | none / static | `mmmbackground.webp`（cover、fixed） | `mmmbackground.webp`（200） | `../background/mmmbackground.webp` |

- 手机断点（≤768px）滚动至 `scrollY=2000` 后 `body::before` 仍为 `fixed`、尺寸等于视口；桌面断点（≥769px）无移动背景层。
- 全矩阵所有请求状态 200，无页面 `pageerror`。

## 证据图片

- `before-after-agent-mobile.jpg`：Agent 390×844 Before/After
- `before-after-agent-mobile-large.jpg`：Agent 430×932 Before/After
- `before-after-workflow-mobile.jpg`：Workflow 390×844 Before/After
- `before-after-cipher-classic-mobile.jpg`：加密实验室经典区长页面 390×844 Before/After
- `before-after-agent-desktop-unchanged.jpg`：Agent 桌面端 1440×900（保持不变，逐字节一致）
- `before-after-workflow-desktop-unchanged.jpg`：Workflow 桌面端 1440×900（保持不变，逐字节一致）

## 说明 / 限制

- 本次只替换手机端（≤768px）页面背景，与上一轮“手机端背景”替换的范围一致；桌面端（>768px）背景、遮罩、布局、文案、按钮均未改动。
- 用户原图宽度为 976px，低于 `background/Agents.md` 中通用桌面背景图“宽度 ≥ 1920px”的说明；因为该图仅用于手机端（站点现有手机背景此前也保持 900×1600 原生分辨率），未做放大，避免失真；`cover / center` 自适应各手机视口。
- 已清理原图左侧的截图滚动条痕迹；若需要完全保留原图痕迹，可告知恢复。
- 图片 URL 增加 `?v=20261228-03` 以绕过浏览器对同名图片的旧缓存。
- 本环境未配置自动合并 CLI，PR 需人工审查后合并；线上已直接部署，刷新页面即可看到。
