# 手机端背景完整展示修复验证记录

## 基线 / 变更

- Before：线上 `https://www.paomian233.com` 基线（包含已在线上生效、尚未合并的 PR #81 背景图替换，`377a4aa`），`index.html` 引用：
  - `0_zhuyeyangshi.css?v=20261226-05`（SHA-256 `6d07a0c0c9b5548eafd9f39567b8b1ab60494242f3cabbe974849c0413584507`）
  - `workflow/1_workflow.css?v=20261216-19`（SHA-256 `2cb6e759a9401adebac18b4b8a42d5beff24d71af171a8c197124eaed4d58014`）
- After：本分支 + 已部署线上，CSS 版本升级为 `20261226-06`（`index.html`、`0_zhuyeyangshi.css`、`workflow/1_workflow.css` 与 index 内 `CIPHERTOOL_ASSET_VERSION` 同步为 `20261226-06`）：
  - `index.html` SHA-256 `f6d6a8c1acf8b48c52742a7da8195584f2ba88ffe72c39cac58d6b060c279bf6`
  - `0_zhuyeyangshi.css` SHA-256 `27520c5b0610d03f7b085fce1727173439f307a52ce03c9c34f75fe0dd1937c8`
  - `workflow/1_workflow.css` SHA-256 `c93280b223ea604be9efdf9ee2b11b7caeaae081aef3d1b953a60b6f63e9fea1`
- 线上部署前备份：`.deploy-backups/mobile-bg-cover-20261226-054102/`（`index.html`、`0_zhuyeyangshi.css`、`workflow/1_workflow.css`）。

## 根因与实现

- 根因：手机端（`max-width: 768px`）把背景图直接设在 `body` 上且 `background-attachment: scroll`、`background-size: cover`。`background-size: cover` 相对 `body` 的完整高度计算，因此 `body` 高度超过一屏的模块（加密实验室几乎所有分区、联系我们、登录态 API 中转站）背景图被整体拉伸放大，只在视口露出中间一小块；而 Agent、插件实验室、加密实验室空间类的 `body` 高度恰好等于视口，所以背景看起来是完整的。Workflow 另有自己的 `.wf-container` 背景，手机端仍引用桌面旧图 `mmmbackground.webp`。
- 修复：
  - `0_zhuyeyangshi.css`：手机端 `body` 不再使用 `background-image`，改为 `body::before` 固定视口层（`position: fixed; top/left: 0; width/height: 100%; z-index: -2; pointer-events: none; background: #000 url(./background/mmmbackground-mobile.webp) center center / cover no-repeat`）。这样背景始终按视口尺寸渲染，滚动时保持固定，位于既有 `.bg-fx-mask`（`z-index: -1`）和所有内容下方；桌面端样式完全不变。
  - `workflow/1_workflow.css`：把 `.wf-container` 的背景图抽成 `--wf-bg-photo`，`@media (max-width: 768px)` 下切换为 `../background/mmmbackground-mobile.webp`；原有渐变遮罩层、布局和桌面端背景均不变。该文件同时与当前线上版本（`v=20261216-19`）对齐，包含线上已有但尚未合并进 `main` 的移动端 Workflow 样式。
  - `index.html`：更新资源版本号 `20261226-06`，使 CSS 变更立即生效。

## 验证（真实线上页面，Playwright Chromium headless）

同一场景参数：全新浏览器上下文、`390×844` DPR 2、`is_mobile/has_touch`、`zh-CN`、`service_workers=block`，固定 `Math.random` 序列 `20261226`，同一脚本与等待时间，等待侧边栏收起后回到页面顶部截图；Before 在部署前抓取，After 在部署后抓取。

### 手机端 390×844（受影响页面）

| 模块 / 状态 | body 高度 | Before | After |
| --- | ---: | --- | --- |
| 加密实验室 · 经典区 | 11457px | 背景被拉伸放大，只见中间一小块 | `body::before` 固定 `390×844`，完整展示手机背景图 |
| 加密实验室 · 现代区 | 7778px | 同上 | 完整展示 |
| 加密实验室 · 分析区 | 3228px | 同上 | 完整展示 |
| 加密实验室 · 逻辑区 | 2293px | 同上 | 完整展示 |
| 加密实验室 · 词汇区 | 1602px | 同上 | 完整展示 |
| 联系我们 · 关于作者 | 1430px | 同上 | 完整展示 |
| API 中转站 · 仪表盘（登录态 mock 数据） | 2209px | 同上 | 完整展示 |
| Workflow | 844px | `.wf-container` 使用桌面旧图 `mmmbackground.webp`，在手机上被裁切 | `.wf-container` 在 ≤768px 使用 `mmmbackground-mobile.webp`，遮罩渐变不变 |
| Agent（参考） | 844px | 完整展示 | 视觉一致（平均像素差 <0.4/255，最大 ≤3，仅合成层细微差异） |
| 插件实验室（参考） | 844px | 完整展示 | 视觉一致（平均像素差 <0.6/255，最大 ≤3） |
| 加密实验室 · 空间类（参考） | 844px | 完整展示 | 视觉一致（平均像素差 <1/255，最大 ≤26） |

- 所有运行 `pageerror` 为 0。
- 受影响页面 After 计算样式：`body` 的 `background-image: none`；`body::before` `content: ""`、`position: fixed`、`width: 390px`、`height: 844px`、`z-index: -2`、`pointer-events: none`、`background-image: url(.../mmmbackground-mobile.webp)`、`background-size: cover`、`background-position: 50% 50%`、`background-repeat: no-repeat`。
- `.bg-fx-mask` 未改动：仍为 `position: fixed`、`z-index: -1`、覆盖整个视口（390×844），两条渐变背景与 Before 一致；`background-effects.js` 文件与版本未改。

### 断点、滚动与遮罩矩阵（部署后实测）

- 手机断点：360 / 390 / 430 / 768px 时 `body::before` 均为 `fixed`、尺寸等于视口宽×844、`z-index: -2`、手机背景图；360 / 390 / 430 / 768px 时 Workflow `.wf-container` 使用手机背景图。
- 桌面断点：769 / 1024 / 1440px 时 `body::before` 为 `none`，`body` 仍为桌面背景 `mmmbackground.webp`（`background-attachment: fixed`、`background-size: cover`）；Workflow `.wf-container` 仍为桌面背景 `mmmbackground.webp`。
- 滚动：加密实验室经典区滚动至 `scrollY=2000` 后，`body::before` 仍固定在视口（`fixed`，尺寸等于视口），`body` 高度 11457px 不变。
- 遮罩：所有宽度下 `.bg-fx-mask` 仍存在、`position: fixed`、`z-index: -1`、覆盖视口。

### 桌面端 1440×900（保持不变）

- 加密实验室经典区、联系我们、Workflow、API 中转站四页 Before/After 截图逐像素一致（diff 全 0）；`body` 计算背景仍为 `mmmbackground.webp`，`body::before` 为 `none`，Workflow 仍为 `mmmbackground.webp`。

## 证据图片

- `before-after-cipher-classic.jpg`：加密实验室经典区（受影响，Before/After）
- `before-after-cipher-other-tabs.jpg`：现代区 / 分析区 / 逻辑区 / 词汇区（受影响，Before/After）
- `before-after-contact.jpg`：联系我们 · 关于作者（受影响，Before/After）
- `before-after-workflow.jpg`：Workflow（受影响，Before/After）
- `before-after-api-relay.jpg`：API 中转站仪表盘（登录态 mock 数据，Before/After）
- `before-after-references.jpg`：Agent / 插件实验室 / 加密实验室空间类（参考，视觉一致）
- `before-after-desktop-unchanged.jpg`：桌面端 1440×900（保持不变，逐像素一致）

## 说明 / 限制

- 手机判定沿用站点现有断点 `max-width: 768px`；桌面端背景、遮罩、布局、文案、按钮等均未改动。
- API 中转站登录态截图使用本地 mock 接口返回的演示数据（虚构账号 `138****8000` 与演示数值，不含真实账号或隐私数据），用于在未持有测试账号的情况下复现真实登录态的页面高度；实际登录后的高度会随数据变化，但固定视口背景层与页面高度无关，始终完整展示。
- Workflow 的 `.wf-container` 仍保留原有渐变遮罩层，因此背景上叠有原设计的暗色渐变，但图片本身已改为手机端背景并覆盖视口。
