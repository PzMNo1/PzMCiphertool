# 验证记录 · 手机远控（WebRTC 直连）

验证时间：2026-12-21（Asia/Hong_Kong）。环境：本机（香港服务器 152.32.170.93，eth0 10.7.169.20，Node v24.22.3，Chromium Headless Shell 1248 / Playwright）。

## 1. 自动化端到端（真实 WebRTC，两个浏览器页面）

测试脚本 `test/e2e_web.py`：
- 页面 A：`test/phone-sim.html`（canvas `captureStream(15)` + `RTCPeerConnection` + `control` DataChannel，模拟手机端协议，绘制收到的手指/文字/按键）；
- 页面 B：线上真实控制端 `https://www.paomian233.com/remote/#key=<token>`；
- Chromium 启动参数含 `--disable-features=WebRtcHideLocalIpsWithMdns`（测试机本机环回场景，让 host candidate 可直连）。

### 本地（`http://127.0.0.1:8100/`，`--dev`）
```
ok: true
bad_token_rejected: true
video_dimensions: [360, 780]
net_pill: "直连 P2P"   lat_pill: "1 ms"
touch_down_count: 2  touch_up_count: 2  touch_move_count: 8
tap_coords: {a:"down", x:0.5, y:0.28}  (期望 0.5,0.28)
keys: ["back","home","notifications"]  wakes: 1
texts: ["你好，直连远控测试 520"]
tap_ok/swipe_ok/keys_ok/text_ok: true
sheet: {net:"直连 P2P", rtt:"1 ms", res:"360 × 780", fps:"15 fps", bitrate:"0.22 Mbps",
        loss:"0%", codec:"VP8", device:"模拟手机 (Chromium) · 360×780",
        server:"ws://127.0.0.1:8100/ws"}
replaced_title: "已在其他页面接管"  retake_ok: true
page_errors: []
```

### 线上（`https://www.paomian233.com/remote/`，`wss://www.paomian233.com/remote/ws` 经 SafeLine + nginx）
```
ok: true
bad_token_rejected: true
video_dimensions: [360, 780]
net_pill: "直连 P2P"   lat_pill: "0 ms"/"1 ms"
touch_down/up/move: 2 / 2 / 8
keys: ["back","home","notifications"]  wakes: 1
texts: ["你好，直连远控测试 520"]
sheet: {net:"直连 P2P", res:"360 × 780", fps:"15 fps", bitrate:"0.22 Mbps", loss:"0%", codec:"VP8",
        device:"模拟手机 (Chromium) · 360×780",
        server:"wss://www.paomian233.com/remote/ws",
        apk:"/remote/app.apk?k=<token>"}
replaced_title: "已在其他页面接管"  retake_ok: true
page_errors: []
```

说明：该测试验证的是 **真实线上页面 + 线上 WSS 信令 + 真实浏览器 WebRTC 媒体/DataChannel 通路 + 输入映射/重连/接管流程**；“手机端”由同一协议实现的浏览器模拟器代替（实体安卓手机当前不可达，见第 5 节）。

## 2. 线上部署检查

| 检查 | 结果 |
|---|---|
| `https://www.paomian233.com/remote/` | 200，返回新控制端页面（标题「手机远控 · WebRTC 直连」） |
| `GET /remote/healthz` | `{"ok":true,"version":"1.0.0","phoneOnline":false,"controllerOnline":false}` |
| `GET /remote/api/status?k=<token>` | 200，`apk.bytes=12613595` |
| `GET /remote/app.apk`（无 token / 错 token） | 403 |
| `GET /remote/app.apk?k=<token>` | 200，12,613,595 字节，sha256 与仓库 `dist/remote-phone.apk` 一致（`76fd7f13…100036`） |
| `wss://www.paomian233.com/remote/ws`（Node `ws` 客户端） | 握手成功，发送 `auth` 后收到 `welcome`，`iceServers` 3 条（2 组 STUN + 1 组带临时凭据的 TURN） |
| nginx | `nginx -t` 通过并 reload；`/remote/` 反代到 `127.0.0.1:8100`（含 Upgrade）；改动前备份 `ciphertool.bak-remote-1797867374` |
| systemd | `webrtc-remote.service` active/enabled（127.0.0.1:8100）；`coturn.service` active；`nginx`、`phone-bridge` 仍 active |

## 3. coturn / 端口可达性

- 本机安装 coturn 4.6.1，配置：UDP/TCP 3478、`use-auth-secret`、`static-auth-secret`（与 `config.json` 的 `turn.secret` 一致）、realm `paomian233.com`、`external-ip=152.32.170.93/10.7.169.20`、中继端口 49160–49260、拒绝私网 peer。
- 本机环回测试：`turnutils_stunclient 127.0.0.1` 返回 RFC 5780 响应；`turnutils_uclient`（REST 临时用户名/密码）分配成功：`Received relay addr: 127.0.0.1:52334`、`success`。
- 公网可达性实测（均超时）：
  - `turnutils_stunclient -p 3478 152.32.170.93` 无响应；
  - TCP connect `152.32.170.93:3478 / 8100 / 9443 / 8080` 全部超时（仅 22/80/443 可达）；
  - root 在 0.0.0.0 监听 UDP 443/3478/3479 后向公网 IP 自发包，均无回包（`probe udp 443/3478/3479: no reply`）。
- 结论：云安全组未放行 UDP/TURN 端口。**直连 P2P（公网 STUN）当前可用；TURN 兜底需在安全组放行 UDP 3478 与 UDP 49160–49260**（或改用一台放行端口的国内服务器，仅改 `config.json` 的 `turn.host`）。示例配置已保留 TURN 凭据下发逻辑，放行即生效。

## 4. Android APK

- 构建：Gradle 8.7 + AGP 8.5.2 + compileSdk/targetSdk 34 + minSdk 26 + JDK 17；依赖 `io.github.webrtc-sdk:android:125.6422.07`（`libjingle_peerconnection_so.so` arm64-v8a）与 `okhttp:4.12.0`。
- 产物：初版 v1.0.0 为 `dist/remote-phone.apk`（12,613,595 字节，sha256 `76fd7f132c4594c67ad4b446696426612e919d2cec529e450e53414f52100036`）；当前线上为 v1.0.1（见 4.1 节，sha256 `637864b9…`），已部署到 `/srv/wxbot/workspace/webrtc-remote/apk/remote-phone.apk`。
- 签名：`apksigner verify` 通过（v2/v3，证书 `CN=Paomian Remote, O=Personal, C=CN`，SHA-256 `3c9b3f82…251e4e`），`zipalign -p 4` 对齐。
- 清单检查（`aapt2 dump badging`）：包名 `com.paomian.webrtc.remote`，versionName 1.0.0，label「手机远控」，launchable `MainActivity`，native-code `arm64-v8a`；权限 INTERNET / ACCESS_NETWORK_STATE / WAKE_LOCK / POST_NOTIFICATIONS / FOREGROUND_SERVICE / FOREGROUND_SERVICE_MEDIA_PROJECTION；`RemoteService` 声明 `foregroundServiceType="mediaProjection"`；`ControlAccessibilityService` 带 `BIND_ACCESSIBILITY_SERVICE` 与 `canPerformGestures` 配置。
- 内置配置校验：`classes.dex` 中存在 `https://www.paomian233.com/remote/` 与线上访问码。
- 编译错误修复记录：`RtpParameters.encodings` 为 final 字段（不可重新赋值），改为 `encodings.add(...)` 后 `assembleRelease` 成功（41 tasks）。

## 4.1 真机实测与 v1.0.1（2026-12-22 01:20–01:25 HKT）

用户在自己的 Redmi K60 Ultra（型号 23078RKD5C，1220×2712，HyperOS）上安装并启动手机端 App 后，从服务器侧用 Chromium 打开线上控制端 `https://www.paomian233.com/remote/#key=<token>` 实测：

- 信令：App 以 `role=phone` 连上 `wss://www.paomian233.com/remote/ws`，`/api/status` 返回 `phoneOnline=true`、`device={name:"23078RKD5C · Xiaomi 23078RKD5C", w:1220, h:2712}`。
- 媒体：控制端 `#videoWrap.live` 成功出现，`videoWidth×videoHeight=610×1356`（约 1440 长边缩放后的输出），编码 VP8，静止画面 2 fps / 0.02–0.05 Mbps，有操作时约 10 fps / 0.55–0.89 Mbps；`getStats()` 判定 `直连 P2P`，RTT 45–117 ms（个别采样 150/252 ms）。画面内容为主屏、桌面、微信小窗与系统最近任务，实时更新。
- 控制（DataChannel）：控制台点击「主页」→ 手机回到桌面；点击「返回」生效；在桌面用指针点按 0.502,0.688 打开「手机远控」图标成功 → 证明触摸坐标映射、DataChannel 与无障碍 `dispatchGesture`/`performGlobalAction` 在真机上工作。
- 现象与修复：
  1. 控制端断开后服务释放了 `SCREEN_BRIGHT_WAKE_LOCK`，手机按系统超时息屏并进入锁屏；再次接入时 `ACQUIRE_CAUSES_WAKEUP` 只唤醒到锁屏页，无法远程解锁。**v1.0.1** 改为开始远控期间持续持有屏幕常亮锁（仅「锁屏」按钮、停止服务或清理会话时释放；「唤醒」重新获取），避免自动锁屏。
  2. 远控画面切到「手机远控」App 自身时，该窗口区域为纯黑（状态栏、HyperOS 侧边栏把手、桌面、微信、最近任务缩略图均正常显示）；用户同时反馈在 App 内无法截屏。该 App 代码与清单中没有任何 `FLAG_SECURE`（已全文检索与反查 APK dex/manifest），疑似 HyperOS 对正在共享屏幕的 App 自身窗口做了截屏保护。**v1.0.1** 在 `MainActivity.onCreate` 显式 `clearFlags(FLAG_SECURE)`，并新增「复制状态与运行日志」按钮（把状态 + 最近 30 行日志复制到剪贴板，便于用户在无法截屏时发回日志）；真正原因仍待用户确认 App 界面本身是否可见。
- v1.0.1 产物：versionCode 2 / versionName 1.0.1，12,617,691 字节，sha256 `637864b96be4a16079d6f804182fa02e3c97e04a1ae46349595952dec39425c9`，已部署到运行目录与 `/remote/app.apk`（同签名证书 `3c9b3f82…251e4e`）。

## 4.2 用户反馈确认与常驻控制端（2026-12-22 01:31–01:34 HKT）

- 用户确认：v1.0.1 安装后 **App 本身显示正常**；此前截屏失败时系统提示「该页面不允许屏幕截图」——即 HyperOS 在远控/共享屏幕期间对 App 窗口的截屏保护（非 App 代码设置；v1.0.1 已显式 `clearFlags(FLAG_SECURE)` 仍如此，停止远控即可恢复截屏）。远控画面中该 App 窗口为黑屏与此同源，其他 App/桌面/系统 UI 正常。
- 用户反馈：此前每次连接后手机都会跳到桌面（测试脚本在每次观测开始时点了「主页」键验证按键注入）——已停止该做法，不再主动按任何按键；并解释「控制端已断开」来自测试脚本连几秒即关闭控制端，而非手机断线。
- v1.0.1 常亮修复验证：控制端断开后等待 40 秒再次观测，手机仍停留在原界面（未息屏/未锁屏），`直连 P2P`、610×1356 视频正常。
- 新增**常驻控制端（watch 模式）**：
  - `web/app.js` 支持 `#key=<token>&watch=1`：被其他控制端接管时显示「等待其他控制端释放」，每 5 秒查询 `/api/status`，在 `controllerOnline=false` 时自动重新接管，从而对真实用户让位并在其关闭后恢复常驻连接。
  - 服务端新增 systemd `webrtc-remote-watch.service`（User=wxbot，headless Chromium `chrome-headless-shell` + 远程调试端口 127.0.0.1:9333，`watch-profile` 用户数据目录）；`scripts/watch-controller.sh` 启动页面，`scripts/watch-cdp.mjs` 可在不断开连接的前提下通过 CDP 截图（`shot`）或读取页面状态（`eval`）。
  - 实测：服务 active；`/api/status` 显示 `phoneOnline=true, controllerOnline=true`；通过 CDP 读取控制端页面 `live=true, net="直连 P2P", lat="45 ms"` 且 `video.currentTime` 持续推进；手机端状态持续「远控已连接」，不再出现反复的「控制端已断开」。

## 5. 未验证 / 限制

- **安卓 App 未在真机或模拟器运行**：本机无 `/dev/kvm`（无法加速模拟器），没有 ADB/网络可达设备（旧 phone-bridge 手机离线）。以下路径只经过编译期检查与静态核对，需首次装到手机上确认：`MediaProjection` 授权与前台服务类型、`ScreenCapturerAndroid` 采集、硬件 H.264 编码与浏览器解码、`AccessibilityService.dispatchGesture` / `performGlobalAction` / 文字注入、HyperOS 后台保活。
- **TURN 兜底不可用**（安全组未放行 UDP，见第 3 节）。
- 控制端 App 未实现（本 PR 范围：网页控制端 + 手机端 App，按“先做网页，再做 App”）。
- 网页端只在 Chromium 上做过自动化验证；iOS Safari、Firefox 未测。
- 实体手机横竖屏切换未验证（当前坐标按当前屏幕实际尺寸归一化映射）。

## 6. Before / After 截图（`docs/evidence/`）

| 文件 | 说明 |
|---|---|
| `before-mobile-home-fallback.png` / `before-desktop-home-fallback.png` | **Before（基线）**：改动前 `/remote/` 没有独立页面，旧 nginx 规则（备份 `ciphertool.bak-remote-1797867374` 可查）回落到站点首页 `index.html`；这里是该基线页面在手机/桌面视口的真实截图 |
| `after-mobile-waiting-phone.png` / `after-desktop-waiting-phone.png` | **After**：新控制端，等待手机端连接，带三步指引与「下载手机端 App」 |
| `after-mobile-auth-gate.png` | **After**：未带访问码时的访问码输入页 |
| `after-mobile-live.png` | **After**：390×844@2x，手机模拟器通过线上 WSS + WebRTC 直连（P2P，RTT 1 ms）投屏；顶部显示线路/延迟，底部为按键与文字栏；画面里可见已送达的滑动/按键/文字 |
| `after-mobile-sheet.png` | **After**：连接详情面板（线路、RTT、分辨率、帧率、码率、丢包、编码、设备、服务器、访问码脱敏、下载/重连/换码/清除） |
| `after-desktop-live.png` / `after-desktop-sheet.png` | **After**：1280×800 桌面视口 |
| `after-mobile-replaced.png` | **After**：另一页面接管控制端后的提示与「重新接管」 |
| `supporting-phone-simulator.png` | 支撑证据：模拟手机端画面（显示收到的点击/滑动/按键/文字） |
