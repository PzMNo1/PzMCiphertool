# 获取验证码滑块验证（按需弹出）— 验证记录

## 需求与版本

- 原始需求（trigger `cf1f43a7864b00f3d53088558218c07b`）：获取验证码增加图形验证，并调研可用的图形验证接口。
- 后续反馈（trigger `923cb81d455f751a8974f3ad2520a20c`）：“图形验证码不应该是点击登录后才显示嘛，而且这个验证码很容易被OCR识别吧，有没有好点的”。据此改为：**初始登录面板不显示验证码，点击“获取验证码”后才弹出“安全验证”滑块拼图弹窗**；图像中不再出现可被 OCR 直接识别的字符/数字。
- 场景：真实线上页面 `https://www.paomian233.com/index.html`，深色主题，Playwright Chromium，登录面板输入手机号 `13800138000`；移动端 `390×844 @2x`（`is_mobile + has_touch`），桌面端 `1440×900`。
- **Before（本次反馈修复基线）**：`fc0e4b6`（本 PR 上一版，线上 `auth.js?v=20261230-13` / `auth.css?v=20261230-13`）——登录面板常驻显示 4 位字符图形验证码。
- **After（本次改动）**：分支 `agent/sms-captcha-d042df882e20` 新提交（线上 `auth.js?v=20261230-15` / `auth.css?v=20261230-15`）——初始面板无验证码；点击“获取验证码”后弹出滑块拼图验证；通过后发送短信。
- 更早的 `main` 基线 `6de0ecd` 没有验证码，其截图保留为 [before-mobile.png](before-mobile.png) / [before-desktop.png](before-desktop.png)。

## 对比图与截图

- 反馈修复对比（左：Before `fc0e4b6` 常驻字符验证；右：After 按需滑块验证）：
  - 移动端：[before-after-slider-mobile.png](before-after-slider-mobile.png)
  - 桌面端：[before-after-slider-desktop.png](before-after-slider-desktop.png)
- Before 基线原图（`fc0e4b6` / 线上 v20261230-13）：[before-inline-captcha-mobile.png](before-inline-captcha-mobile.png)、[before-inline-captcha-desktop.png](before-inline-captcha-desktop.png)
- After 初始状态（点击“获取验证码”之前，面板不显示任何验证码）：
  [after-slider-initial-mobile.png](after-slider-initial-mobile.png)、[after-slider-initial-desktop.png](after-slider-initial-desktop.png)
- After 点击“获取验证码”后弹出滑块拼图：
  [after-slider-mobile.png](after-slider-mobile.png)、[after-slider-desktop.png](after-slider-desktop.png)
- 滑块验证失败提示状态（线上真实接口返回）：[after-slider-wrong-mobile.png](after-slider-wrong-mobile.png)
- 原始状态数据：[states.json](states.json)

## 界面与交互验证

本地真实后端（18080 端口 + Redis DB 15）与真实线上站点均用 Playwright 验证：

| 场景 | 结果 |
|---|---|
| 打开登录面板、输入手机号，尚未点击“获取验证码” | 验证码弹窗隐藏，**未请求 `/api/auth/captcha`**（请求数 0），面板与原登录界面一致；线上 `body.pzm-auth-modal-open` 保留 |
| 点击“获取验证码”（手机号合法） | 弹出“安全验证”弹窗并请求**一次** `/api/auth/captcha`；背景图（300×150）与拼图块（56×56 透明 PNG）均加载成功，滑块可拖动，无 pageerror |
| 拖动到错误位置松开（真实后端） | 服务端返回“滑块验证失败，请重试”；弹窗保留并显示该错误，自动加载一张新拼图、滑块回到起点；旧 `auth:captcha:<id>` 被消费删除，新 key 存在 |
| 拖动到正确位置松开（本地/线上均在 Redis 预置手机号发送锁以免真实发短信） | 服务端校验通过并进入原限流分支，返回“发送过于频繁，请44秒后重试”（线上为 44 秒）；弹窗关闭、主登录面板显示提示；`captchaId` 已消费删除；线上目标偏移 111，前端提交偏移 112，在 ±3px 容差内通过；本地目标 80、提交 81 同样通过 |
| 点击“换一张” | 重新请求 `/api/auth/captcha`，背景与拼图更换，错误提示清空、滑块归零 |
| 点击弹窗关闭 X | 弹窗关闭，回到原登录面板（`modalVisible=true`，`body` 仍有 `pzm-auth-modal-open`），不发送短信请求 |
| 手机号格式非法时点击“获取验证码” | 提示“请输入有效的手机号”，不弹出验证码弹窗，不请求 `/api/auth/captcha` |
| 开发者账号输入态（`dev_account`） | 验证码框切换为“密码”/`maxlength=64`；点击“获取验证码”提示手机号无效，不弹出滑块验证 |
| 模拟发送接口成功（本地拦截返回成功） | 滑块验证后弹窗关闭，提示“验证码已发送，请查收短信”，按钮进入 `60s 后重发` 倒计时 |
| 验证码接口加载失败（本地路由中断） | 弹窗内显示“验证码加载失败，请点击“换一张”重试”，不发送短信请求，无 pageerror |

## 后端接口验证

线上真实请求（`https://www.paomian233.com`）：

- `GET /api/auth/health` → HTTP 200，`{"success":true,"message":"OK","data":"Service is running"}`。
- `GET /api/auth/captcha` → HTTP 200、`Cache-Control: no-store, no-cache, must-revalidate`，返回 `captchaId`、`image`（300×150 RGB PNG data URL）、`pieceImage`（56×56 RGBA PNG data URL）、`imageWidth=300`、`imageHeight=150`、`pieceSize=56`、`pieceY`、`maxOffset=244`；目标偏移仅保存在服务端 Redis `auth:captcha:<id>`，TTL 120 秒。
- `POST /api/auth/send-code` 无验证码字段或仅传旧的 `captchaCode` 字段 → `{"success":false,"message":"请完成滑块验证"}`（不发送短信，旧缓存页面会看到此提示）。
- `POST /api/auth/send-code` 传 `captchaId` + 错误 `captchaOffset=1` → `{"success":false,"message":"滑块验证失败，请重试"}`，该 key 随后 `EXISTS=0`。
- `POST /api/auth/send-code` 手机号格式非法 → `{"success":false,"message":"手机号格式不正确"}`。

## 自动化检查

- `node --check frontendciphertool/loginsystem/auth.js` 通过。
- Maven `mvn -o test` 全量通过，共 **27** 个测试、0 失败：`CaptchaServiceTest` 7 个（背景/拼图 PNG 生成、目标范围、±3px 容差、一次性消费、越界偏移拒绝、Redis 异常 fail-closed、按 IP 生成配额等）、`AuthServiceCaptchaTest` 6 个（缺字段、错误偏移、正确偏移后仍遵守手机号发送锁与每小时上限、短信失败不写入验证码/发送锁等），原有 14 个测试无回归。
- 生产构建：由线上完整后端源码（含 AgentJobs、支付、语音等线上特性）叠加本次补丁构建，jar 条目与旧 jar 完全一致（仅同名类更新），`CaptchaService`/`CaptchaResponse` 已更新。

## 部署记录

- 备份（部署前）：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/sms-slider-20261230-092531/`（含旧 jar、旧后端源文件、上一版登录前端文件、`SHA256SUMS`）；更早一版备份在 `.deploy-backups/sms-captcha-20261230-090158/`。
- 后端更新文件：`CaptchaService.java`、`CaptchaResponse.java`、`AuthController.java`、`AuthService.java`、`SendCodeRequest.java`、`application.yml`；新 jar SHA-256 `239ee291…`，`ciphertool.service` 重启后 `active`（PID 1222045），健康检查 200；重启前确认无运行中/排队后台 agent 任务。
- 前端更新文件：`auth.js`（SHA-256 `e211a46d…`）、`auth.css`（`c339d6ab…`）、`index.html`（`898e4c1f…`，资源版本 `20261230-15`），已保留线上独有 `pzm-auth-modal-open` 与 `z-index: 13000`。
- 部署顺序：先后端就绪（health 200），再更新前端静态资源；刷新页面重新打开登录面板即可看到变化。

## 限制与风险

- 为避免真实发送短信/打扰用户，自动化和线上冒烟均未提交“正确滑块 + 无发送锁”的真实短信请求；正确路径分别在本地/线上通过预置手机号发送锁（`auth:lock:13800138000`，测试后已删除）走到原限流分支验证，并用本地 mock 成功验证了进入倒计时；真实短信发送实现与阿里云 PNVS 配置未改动。
- 自建滑块拼图属于中等强度防护，图中没有字符可被 OCR 直接识别，但针对性的图像匹配/视觉脚本仍可能破解；如需更强行为风控/风险评分，需用户侧开通阿里云验证码 2.0、腾讯云天御验证码或极验 4.0 并提供场景/密钥，详见 [research.md](research.md)。
- 线上 `main` 与生产目录存在既有差异（例如登录弹窗 `pzm-auth-modal-open`、`z-index: 13000` 以及其它尚未合并的功能）；本 PR 只包含验证码相关改动，线上部署时已保留生产独有逻辑。本仓库无自动合并 CLI，PR 需人工合并（线上已直接部署）。
