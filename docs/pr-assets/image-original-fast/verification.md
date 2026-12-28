# 追加修复：「显示原图」加载慢 / 长按保存失败

## 现象

用户 2026-12-28 10:56（HKT）反馈：

- 点开生成图大图后点「显示原图」要等很久（聊天页 `正在加载原图…` 持续十几秒）；
- 原图加载出来后，长按「保存到手机」弹出 `保存失败，请稍后重试`。

对应现场任务（用户账号 `13326799792`）：

- `job_1839076afa324f1a9443`：10:55 生成 `img_401322c619d34a44b73e8f839f26b627.png`（2160×3840 PNG，9,430,491 B）。
- Nginx 日志：10:56:03 / 10:56:37 / 10:59:20 / 10:59:47 / 11:00:53 / 11:01:44 / 11:02:12 每次「显示原图」都下载完整 9.4MB PNG；
  11:02:16 的一次请求只传了 8,502,245 B 就被中断（服务重启/网络中断会截断下载）。

## 根因

1. `ChatUI.js` 的「显示原图」直接加载 `/api/images/generated/<name>.png`，生成图是 2160×3840 的 PNG
   （约 9.4MB），在手机上首次加载十几秒。
2. 长按「保存到手机」时 `lightboxImageDataUrl()` 又 `fetch()` 一次当前原图（9.4MB）；
   下载只要被网络抖动或服务重启截断，`fetch` 就 reject，前端统一弹 `保存失败，请稍后重试`。
   即使下载成功，传给安卓桥 `PzMAndroid.saveBlob()` 的是 11,613,322 字符的 PNG data URL（约 11.6MB 字符串）。

## 修复

后端：

- `GeneratedImageStore` 新增 `full(name)`：对大于 1.8MB 的原始生成图按需转成全分辨率（2160×3840）
  高质量 JPEG（q=0.90）并缓存到 `previews/<name>.full.jpg`；小图/无法解码时仍回原文件。
  原图保留不动；清理原始图时同时清理 `.full.jpg` 缓存。
- `GeneratedImageController` 新增 `?full=1`：返回全分辨率 JPEG；`?preview=1`（长边 1600 缩略）与
  不带参数（原始文件）保持不变。
- 新增 `GeneratedImageStoreTest`：全分辨率 JPEG 尺寸不变、体积小于原图、缓存复用、小图不转码、
  清理原图时清理缓存。

前端：

- `ChatUI.js`：`appendGeneratedImages()` 的 `data-original-src` 改用 `?full=1` 地址（`getImageOriginalUrl`），
  「显示原图」从 9.4MB PNG 变为 1.2MB JPEG；`<a>` 直链仍保留原始文件。
- `ChatUI.js`：`lightboxImageDataUrl()` 在 `fetch` 失败时回退到已加载的 `<img>` 画 canvas 生成 JPEG data URL；
  图片已经显示在屏幕上时，保存/转发不再依赖重新下载。
- `index.html`：资源版本 `20261228-04` → `20261228-06`（其中 05 为原图加载优化，06 增加保存兜底），
  让 App/WebView 重新加载新的 `ChatUI.js`。

## Before / After

同一场景：手机 WebView 视图 432×960 CSS px、DPR 2、深色主题，同一张 2160×3840 生成图
`img_7d6c51d67e1e462ab0659c77d7d53951.png`（8,709,975 B），点开大图后点「显示原图」；
通过 CDP 把下载限速到 1MB/s（约 8Mbps），模拟手机网络。

- **Before（线上旧版本 `20261228-04`，后端 jar `55ab9b2e…`）**：`显示原图` 请求 8.7MB PNG；
  3 秒时仍在「正在加载原图…」，全程 8.88 秒。
  ![Before 3 秒时仍在加载](before-loading-3s.png)
- **After（本分支，线上 `20261228-06`，后端 jar `502d83d9…`）**：`显示原图` 请求 `?full=1`，
  返回 2160×3840 JPEG 1,229,780 B（约原图的 1/7.1）；3 秒时已加载完成、按钮消失。
  ![After 3 秒时已加载](after-loaded-3s.png)

长按保存（假 `PzMAndroid` 桥，同一张图）：

- Before（旧 `ChatUI.js`，`save-before-record.json`）：
  - 正常下载时 `saveBlob` 传入 PNG data URL **11,613,322 字符**；
  - 模拟 fetch 被中断时弹出与用户截图一致的 `保存失败，请稍后重试`，没有调用 `saveBlob`。
- After（本分支 `ChatUI.js`，`save-after-record.json`）：
  - 正常保存传入全分辨率 JPEG data URL **1,639,731 字符**（约 1/7.1）；
  - 模拟 fetch 被中断时 canvas 兜底成功调用 `saveBlob`（1,697,327 字符 JPEG），无失败弹窗。

## 验证记录

- 后端单测：`mvn -Dmaven.repo.local=/tmp/m2repo test -Dtest=GeneratedImageStoreTest,ImageGenerationServiceImplPromptEnhanceTest,ImagePromptEnhancerTest`
  → 18/18 通过（GeneratedImageStoreTest 3，其余 15）。
- `node --check frontendciphertool/model/ChatUI.js` 通过。
- 线上接口：`GET /api/images/generated/img_7d6c…png?full=1` 首次 200 / `image/jpeg` / 1,229,780 B（含服务端转码约 1s），
  再次请求命中缓存 0.07s；返回尺寸 2160×3840；`?preview=1` 与原始 PNG 仍正常。
- 线上 UI（Playwright 手机视口，限速 1MB/s）：
  - Before：3 秒时 `img.complete=false`、按钮文案仍在「正在加载原图…」，8.88s 才完成；
  - After：3 秒时 `img.complete=true`（2160×3840），请求 `?full=1`、内容类型 `image/jpeg`、1,229,780 B。
- 线上保存模拟（假 `PzMAndroid.saveBlob`）：
  - After 正常保存：`saveBlob` 收到 `image/jpeg` 1,639,731 字符，无弹窗；
  - After fetch 中断：canvas 兜底后 `saveBlob` 收到 1,697,327 字符 JPEG，无弹窗；页面无 JS 报错。
- 用户当前已生成的 `img_401322c619d34a44b73e8f839f26b627.png` / `img_d9d7981ede2c47228edca7fd95de92ba.png`
  已由后端按需缓存 `.full.jpg`，App 刷新到 `20261228-06` 后可直接使用。

## 部署

- 后端：线上 `GeneratedImageStore.java`、`GeneratedImageController.java` 替换为本分支版本，
  线上源码重新构建 jar（sha256 `502d83d9d08593a354a427c1b0ea0690b1e278a7641786dfe55030f918486a35`），
  2026-12-28 11:02:38 重启完成，健康检查 200。
- 前端：`model/ChatUI.js`（sha256 `845d86951cdca6f5fe229697e0647d809f7c33aa2d63384226c8baa33cbb9b3c`）
  与 `index.html`（`20261228-06`）已更新到线上静态目录。
- 备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/image-original-fast-20261228-110100/`
  （旧 jar `55ab9b2e…`、旧 `ChatUI.js`、`index.html`、`GeneratedImageStore.java`、`GeneratedImageController.java`）。
- 回滚：覆盖回备份 jar/源码/前端文件并重启 `ciphertool`。

## 已知限制

- 旧浏览器已加载 `20261228-04` 的页面需刷新/重开 App 才会用上新逻辑（`agentmaster.js` 会在空闲时自动提示更新）。
- 原始 PNG 仍保留用于直链下载；只有「显示原图」和保存走全分辨率 JPEG（q=0.90，2160×3840）。
- 全分辨率 JPEG 首次请求需要服务端转码约 1 秒，之后走磁盘缓存。
