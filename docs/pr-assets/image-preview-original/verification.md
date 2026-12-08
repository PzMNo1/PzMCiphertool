# 图片压缩预览 / 显示原图 / App 长按保存转发 — 验证记录

## 环境

- 站点：`https://www.paomian233.com/`（生产 nginx + Spring Boot 后端）
- 视口：393×851 CSS，DPR 2，移动端触摸，深色主题（与安卓 WebView 同引擎 Chromium）
- 测试图：服务端生成图 `img_previewevidence000000000000.png`（1650×1550 PNG，3,102,351 字节，约 3.1MB）。为不在证据里暴露用户自己的生成图，用一张中性图放到同一存储/接口上做 fixture，验证后删除。

## Before（#57 基线，commit `c110bb9`，后端不参与）

本 PR 的 base 是 #57（点击图片关闭、移除 ×）。Before 用 Playwright route 把线上
`model/ChatUI.js`、`model/2_damoxing.css` 换成 `c110bb9` 的版本，页面、接口、图片仍走真实线上
（Before/After 都没有 × 按钮，差异只有本 PR 的预览/显示原图/长按菜单）：

- 点开大图直接加载原图：`transferSize = 3,102,651` 字节。
- 大图左下角没有「显示原图」；`document.querySelector('.agent-lightbox-original') === null`。
- 模拟 App 内长按（注入同样的 `PzMAndroid` 桥）：没有出现保存/转发菜单。

## After（线上 20261208-16）

- 聊天缩略图和大图默认加载 `?preview=1`：`transferSize = 352,333` 字节（原图 3.1MB 的 1/8.8），
  返回 `image/jpeg`，长边 1600。
- 大图左下角出现「显示原图」。
- 点「显示原图」后加载原图：`transferSize = 3,102,651` 字节，按钮消失。
- 无 × 按钮（沿用 #57 的轻点关闭）；轻点图片会关闭预览，长按不会。
- 模拟 App 内长按：出现「保存到手机 / 转发给朋友 / 取消」。
  - 默认（预览态）保存：`saveBlob("M-Agent-….jpg", "image/jpeg", 469,403 chars)` ≈ 352KB。
  - 点过「显示原图」后保存：`saveBlob("M-Agent-….png", "image/png", 4,136,490 chars)` ≈ 3.1MB。
  - 预览态转发：`shareImage("M-Agent-….jpg", "image/jpeg", 469,403 chars)`。
- 页面无 `pageerror`。

## 后端接口

`GET /api/images/generated/<name>?preview=1`：

- 线上真实 1086×1448 PNG（2,751,869 字节）→ JPEG 218,366 字节。
- 合成 3840×2160 PNG → JPEG 1600×900，1,021,370 字节（仅用于验证长边上限，验证后删除）。
- 无法解码的格式回退原图；`/api/images/generated/<name>` 原图接口行为不变。

## 安卓 APK

- 分支基于 `agent/android-agentmaster-mic-b2c23236458f`（PR #55），版本 1.0.2（versionCode 3）。
- 新增 `PzMAndroid.shareImage(name, mime, dataUrl)`：写 `cacheDir/share/`，用自定义只读
  `SharedImageProvider`（`content://<applicationId>.sharedimages/...`）配合
  `ACTION_SEND + FLAG_GRANT_READ_URI_PERMISSION` 拉起系统分享面板。
- 本地 `./gradlew --offline assembleDebug` 通过；APK 含 `shareImage` 与 `SharedImageProvider`。
- **限制**：本机无安卓真机（phone-bridge 离线），系统分享面板未在真机点开验证；Web 侧已用
  假 `PzMAndroid` 桥验证菜单、参数、文件名、字节数。APK 是 WebView 壳，前端修复随线上立即生效。

## 已知边界

- 旧历史里以 `data:` 内嵌的图片（文件落盘修复之前的历史）没有服务端预览，仍按原图显示，
  也没有「显示原图」按钮；新生成图和已落盘图片不受影响。
- 外链图片不经过本站存储，无法生成预览。
