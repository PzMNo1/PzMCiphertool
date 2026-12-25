# 手机端背景图替换验证记录

## 基线 / 变更

- Before：线上 `https://www.paomian233.com` 基线，`frontendciphertool/index.html` 引用 `0_zhuyeyangshi.css?v=20261220-01`，手机端 body 背景为 `./background/mmmbackground.webp`。
- After：本分支（CSS `20261226-05`）已部署线上，手机端（`max-width: 768px`）body 背景为 `./background/mmmbackground-mobile.webp`，桌面端仍为 `./background/mmmbackground.webp`。
- 线上部署前备份：`.deploy-backups/mobile-bg-replace-20261226-050900/`（`index.html`、`0_zhuyeyangshi.css`）。

## 改动文件

- `frontendciphertool/background/mmmbackground-mobile.jpg`：用户提供原图（900×1600，SHA-256 `e523096910203eee4300286aaec0c2b5b06692a2f636d61fcc568a65749f325f`，与来源文件逐字节一致）。
- `frontendciphertool/background/mmmbackground-mobile.webp`：同图 WebP（900×1600，quality 85，204,554 字节）。
- `frontendciphertool/0_zhuyeyangshi.css`：仅在现有 `@media (max-width: 768px)` 的 `body` 规则内增加 `background-image: url("./background/mmmbackground-mobile.webp");`。
- `frontendciphertool/index.html`：`0_zhuyeyangshi.css` 版本 `20261220-01` → `20261226-05`（preload 与 stylesheet 两处）。
- `background-effects.js`（`.bg-fx-mask` 遮罩）未修改。
- `index.html` 与 `0_zhuyeyangshi.css` 基于当前线上版本（当前线上领先 `main`，diff 中包含此前已上线但尚未合并进 `main` 的改动）。

## 验证（真实线上页面，Playwright）

同场景：`https://www.paomian233.com/index.html#damoxing`，深色主题，固定 `Math.random` 序列与全新浏览器上下文，等待 3.5s 后以 `animations="disabled"` 截图；Before/After 使用完全相同的脚本参数。

- 手机 390×844 DPR 2：`getComputedStyle(document.body).backgroundImage` 由 `.../background/mmmbackground.webp` 变为 `.../background/mmmbackground-mobile.webp`；新图请求 HTTP 200，未再请求旧图；页面无 `pageerror`。
- 大屏手机 430×932 DPR 2：同上；截图按 `cover / center` 裁切正常。
- 桌面 1440×900 DPR 1：`background-image` 仍为 `mmmbackground.webp`；Before/After 原图 SHA-256 均为 `d1d45a4d32338b8e46eafca1ab3aaaff2fa03ced4bb91b03fb1014de6d1d39f8`，逐像素一致。
- 断点矩阵（computed style）：360 / 768 → 新图；769 / 1024 / 1280 → 旧图；`background-size: cover`、`background-position: 50% 50%`、`background-repeat: no-repeat` 不变。
- 遮罩未变：`.bg-fx-mask` 仍存在、`position: fixed`、`z-index: -1`、`pointer-events: none`、覆盖整个视口；其两条 `linear-gradient` 背景在 Before/After 计算样式完全一致（各视口逐字段比对通过）；`background-effects.js` 响应仍为 `?v=20261023-19` 且文件未改。
- 资产检查：线上 `index.html` 返回 `0_zhuyeyangshi.css?v=20261226-05`；`/0_zhuyeyangshi.css?v=20261226-05` 含两处 `mmmbackground`（桌面 + 手机）；`/background/mmmbackground-mobile.webp` 返回 200、`Content-Type: image/webp`、204,554 字节；`/background/mmmbackground-mobile.jpg` 返回 200、`image/jpeg`、260,689 字节。
- 视觉对比见同目录 `before-after-mobile.jpg`、`before-after-mobile-large.jpg`、`before-after-desktop.jpg`。

## 说明 / 限制

- 手机判定沿用站点现有移动端断点 `max-width: 768px`；宽度大于 768px 的横屏手机与桌面端保持旧背景，与站点现有移动端布局断点一致。
- 新背景保持用户原图分辨率 900×1600，未做放大或裁切；页面按 `background-size: cover` 自适应各手机视口。
