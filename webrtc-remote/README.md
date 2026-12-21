# 手机远控 · 自建 WebRTC 直连（先网页，后 App）

用浏览器或后续 App 通过 **WebRTC** 直接查看、操作安卓手机：

- **信令**（SDP / ICE / 控制通道协商，都是很小的消息）走自建服务器 `wss://www.paomian233.com/remote/ws`；
- **画面 + 触控/按键/文字** 走 WebRTC：优先 **P2P 直连**（不绕香港），打洞失败时回落到自建 **coturn TURN** 中转；
- 已实现 **网页控制端**（手机/桌面浏览器均可用）和 **安卓手机端 App**（APK 可直接下载安装）；控制端 App 留待下一步（协议与信令已就绪）。

与旧的 `phone-bridge`（AutoJs6 截图 + HTTPS 长轮询、经香港中转）互不影响，可并行使用。

## 结构

```
浏览器控制端 (web/)  ⇄  WSS 信令 (server/server.js :8100)  ⇄  手机端 App (android/)
        ⇅  WebRTC 视频 + DataChannel（P2P 直连 / 自建 coturn TURN 兜底）
```

| 目录 | 内容 |
|---|---|
| `server/server.js` | 零业务依赖的 Node 服务（仅依赖 `ws`）：WebSocket 鉴权与信令转发、`/app.apk?k=` 下载（token 校验）、静态网页托管、按连接签发 coturn 临时凭据 |
| `web/` | 网页控制端：移动优先布局、WebRTC 视频、触摸/滑动映射、返回/主页/多任务/通知/唤醒/锁屏、文字发送、连接详情（直连 P2P / 中转 TURN、RTT、分辨率、帧率、码率、丢包、编码）、接管与重连 |
| `android/` | 手机端 App（Java）：`MediaProjection` 屏幕采集 + WebRTC 硬件编解码（`io.github.webrtc-sdk:android:125.6422.07`）+ `DataChannel` 控制 + `AccessibilityService` 注入（手势/全局按键/文字） |
| `test/phone-sim.html` + `test/e2e_web.py` | 测试用“浏览器模拟手机端”（canvas 画面 + 触摸反馈 + 协议实现）与 Playwright 端到端测试 |
| `scripts/` | `deploy.sh`（部署服务与网页）、`build-apk.sh`（构建/对齐/签名 APK）、`root-setup.sh`（coturn + nginx + systemd） |
| `docs/evidence/` | 线上实测截图（Before/After）与验证记录 `docs/verification.md` |

## 线上地址与使用

- 控制端（带访问码的一次性链接）：`https://www.paomian233.com/remote/#key=<访问码>`
  - 首次打开会把访问码存到本机浏览器并立刻从地址栏清掉；之后直接开 `https://www.paomian233.com/remote/` 即可。
  - 访问码在服务端 `/srv/wxbot/workspace/webrtc-remote/config.json` 的 `token` 字段（**不要提交到仓库**）。
- 手机端 App：在控制端页面点「下载手机端 App」，或直接下载
  `https://www.paomian233.com/remote/app.apk?k=<访问码>`（必须带访问码，不带返回 403）。

手机端首次使用：

1. 安装并打开「手机远控」App。
2. 点「开启无障碍服务」→ 在系统列表里找到「手机远控」并打开（点击/滑动/按键/文字输入都靠它）。
3. 确认服务器地址与访问码（APK 构建时已按线上地址与访问码预填，一般无需改动）。
4. 点「开始远控」→ 在系统弹窗中允许屏幕捕获（Android 14+ 每次开始都需确认一次）。
5. 状态变为「远控已连接」后，在控制端页面就能看到画面并操作。右上角 ⚙ 可查看当前是「直连 P2P」还是「中转 TURN」以及延迟/码率等。
6. HyperOS / 小米：建议给本 App 设置「无限制」电池策略并允许自启动；锁屏会黑屏，先在控制端点「唤醒」。

## 本机部署（当前线上）

| 项 | 位置 |
|---|---|
| 运行目录 | `/srv/wxbot/workspace/webrtc-remote/`（`server.js`、`web/`、`apk/remote-phone.apk`、`config.json` 600） |
| systemd | `webrtc-remote.service`（User=wxbot，`127.0.0.1:8100`，开机自启）；`webrtc-remote-watch.service`（常驻控制端：headless Chromium 打开 `#key=<token>&watch=1`，被真实用户接管时让位、关闭后 5 秒内自动接回；CDP 127.0.0.1:9333） |
| nginx | `/etc/nginx/sites-enabled/ciphertool` 中 `location ^~ /remote/` → `http://127.0.0.1:8100/`（含 WebSocket Upgrade；经 SafeLine 反代实测 `wss://www.paomian233.com/remote/ws` 可用） |
| coturn | `coturn.service`，`/etc/turnserver.conf`（UDP/TCP 3478、`use-auth-secret` + REST 临时凭据、realm `paomian233.com`、`external-ip=152.32.170.93/10.7.169.20`、中继端口 49160–49260） |
| 签名 | `/srv/wxbot/workspace/webrtc-remote/signing/`（keystore + properties，600，不在仓库） |

> **TURN 外网可达性限制（实测）**：本机云安全组目前只放行 22/80/443，UDP 3478、UDP 443、中继端口段以及 TCP 8100/8080/9443 从公网访问均超时（详见 `docs/verification.md`）。
> 因此当前只有 **STUN 打洞成功的 P2P 直连** 可用；coturn 已装好并配置完毕，若要启用 TURN 兜底，需要在云厂商安全组放行 **UDP 3478** 与 **UDP 49160–49260**（或换一台放行端口的国内节点，把 `config.json` 的 `turn.host` 指过去即可，无需改 App）。
>
> 公网 STUN 用的是 `stun.qq.com:3478`、`stun.miwifi.com:3478`、`stun.l.google.com:19302`；本机自建 STUN 因 UDP 未放行暂未加入 ICE 列表，放行后可把 `stun:152.32.170.93:3478` 加回 `config.json` 的 `iceServers`。

## 安全模型

- 访问码为 128-bit 随机值：网页通过 URL fragment（`#key=`）读取 → 存 `localStorage` → 立即 `history.replaceState` 清除地址栏；WebSocket 首条消息鉴权，不把访问码放进 URL、日志。
- 同一访问码同一时刻只保留一个控制端连接：后开的接管，旧页面提示「已在其他页面接管」并可点「重新接管」。
- APK 下载需要访问码；APK 内也内置同一访问码（与旧 phone-bridge 的脚本链接同级：链接泄漏 = 访问码泄漏）。
- 轮换访问码：改运行目录 `config.json` 的 `token` → 停/启 `webrtc-remote.service` → 用 `scripts/build-apk.sh` 重新构建 APK → 重新部署 APK 与链接。
- 只传屏幕画面，不传音频/剪贴板；控制指令只有触摸、按键、唤醒、文字。

## 开发与部署

```sh
# 本地开发（模拟器 + 端到端测试）
cd webrtc-remote/server && npm install
node server.js --config /path/to/dev-config.json --dev      # --dev 暴露 /__test/phone-sim.html

# 部署服务 + 网页（保留 config.json 与 apk/）
scripts/deploy.sh /srv/wxbot/workspace/webrtc-remote
# 构建/签名 APK（默认读取线上 config 的 token；可用 REMOTE_TOKEN / REMOTE_SERVER 覆盖）
scripts/build-apk.sh
cp dist/remote-phone.apk /srv/wxbot/workspace/webrtc-remote/apk/remote-phone.apk
# 首次在服务器上安装 coturn / nginx / systemd（root）
sh scripts/root-setup.sh
```

## 测试

- `test/e2e_web.py`（Playwright + Chromium）：一个页面跑 `phone-sim.html` 模拟手机端，一个页面跑真实控制端，验证 WebRTC 视频、P2P 线路识别、点击/滑动/按键/文字到达手机端、连接详情面板、错误访问码、接管与重新接管。
- 本地（`http://127.0.0.1:8100/`）与线上（`https://www.paomian233.com/remote/` + `wss://www.paomian233.com/remote/ws`）均通过，截图见 `docs/evidence/`，完整记录见 `docs/verification.md`。

## 已知限制

- 真机实测（v1.0.0 → v1.0.1，详见 `docs/verification.md` 4.1 节）：用户 Redmi K60 Ultra 上已验证信令、MediaProjection 上行、真实 WebRTC P2P 直连（45–117 ms）与「主页/返回/点击」注入。v1.0.1 修复了断开控制端后手机会自动息屏锁屏的问题（远控期间保持常亮），并新增「复制状态与运行日志」按钮；v1.0.1 的这两项修复待用户覆盖安装后确认。
- **App 自身窗口在远控画面中为黑屏 / 远控期间系统提示「该页面不允许屏幕截图」**：用户已确认 App 界面本身显示正常；这是 HyperOS 在远控/共享屏幕期间对窗口的截屏保护（代码与清单未设置 `FLAG_SECURE`，v1.0.1 显式清除后现象不变），停止远控即可正常截屏；需要画面证据时可用常驻控制端的 `scripts/watch-cdp.mjs shot` 直接抓图。
- **TURN 兜底暂不可用**：云安全组未放行 UDP 端口（见上）；在放行前若两端都是对称 NAT（打洞失败）会连不上，页面会一直提示重连。
- **控制端 App 未做**：本 PR 按「先做网页，再做 App」完成网页控制端 + 手机端 App；后续控制端 App 复用同一 WSS 信令与 `control` DataChannel 指令即可。
- **横竖屏/锁屏**：远控期间建议固定手机方向（坐标按当前屏幕尺寸映射）；锁屏后画面变黑，需要先点「唤醒」再滑动解锁；部分安全键盘/支付页面会禁止截图或无障碍注入。
- **Android 14+** 每次开始远控都要用户确认屏幕捕获；HyperOS 可能清理后台，需要设置无限制省电。
- 网页控制端只在 Chromium 上做了自动化验证；iOS Safari 未验证（其 WebRTC H.264 支持需真机确认；手机端默认使用硬件 H.264）。
