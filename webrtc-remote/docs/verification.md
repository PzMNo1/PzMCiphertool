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
- 产物：`dist/remote-phone.apk`（12,613,595 字节，sha256 `76fd7f132c4594c67ad4b446696426612e919d2cec529e450e53414f52100036`），已部署到 `/srv/wxbot/workspace/webrtc-remote/apk/remote-phone.apk`。
- 签名：`apksigner verify` 通过（v2/v3，证书 `CN=Paomian Remote, O=Personal, C=CN`，SHA-256 `3c9b3f82…251e4e`），`zipalign -p 4` 对齐。
- 清单检查（`aapt2 dump badging`）：包名 `com.paomian.webrtc.remote`，versionName 1.0.0，label「手机远控」，launchable `MainActivity`，native-code `arm64-v8a`；权限 INTERNET / ACCESS_NETWORK_STATE / WAKE_LOCK / POST_NOTIFICATIONS / FOREGROUND_SERVICE / FOREGROUND_SERVICE_MEDIA_PROJECTION；`RemoteService` 声明 `foregroundServiceType="mediaProjection"`；`ControlAccessibilityService` 带 `BIND_ACCESSIBILITY_SERVICE` 与 `canPerformGestures` 配置。
- 内置配置校验：`classes.dex` 中存在 `https://www.paomian233.com/remote/` 与线上访问码。
- 编译错误修复记录：`RtpParameters.encodings` 为 final 字段（不可重新赋值），改为 `encodings.add(...)` 后 `assembleRelease` 成功（41 tasks）。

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
