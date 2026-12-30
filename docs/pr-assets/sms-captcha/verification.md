# 获取验证码增加图形验证 — 验证记录

## 场景与版本

- 场景：打开 `https://www.paomian233.com/index.html` → 登录面板 → 输入手机号 `13800138000`（深色主题，Playwright Chromium，拦截/不发送真实短信）。
- **Before**：`main` 提交 `6de0ecd`（线上 `auth.js?v=20261204-06`、`auth.css?v=20261204-06`）。登录面板只有手机号、验证码输入框，点击“获取验证码”直接请求短信接口。
- **After**：本 PR 分支 `agent/sms-captcha-d042df882e20`（线上 `auth.js?v=20261230-13`、`auth.css?v=20261230-13`、`index.html` 同步更新资源版本）。登录面板新增“图形验证码”输入框和可点击刷新的图片验证码。
- 视口：桌面 `1440×900`（DPR 1）与移动 `390×844 @2x`（`is_mobile + has_touch`）；两侧使用同一场景、视口、主题与手机号输入状态。
- 生产差异说明：线上 `auth.js` / `auth.css` 含未进入 `main` 的 `pzm-auth-modal-open` 弹窗类与弹窗 `z-index: 13000`，本次线上部署已在改动中保留；Before/After 均取自真实线上页面。

## 对比图

- 桌面 Before（[before-desktop.png](before-desktop.png)） / After（[after-desktop.png](after-desktop.png)）
- 移动 Before（[before-mobile.png](before-mobile.png)） / After（[after-mobile.png](after-mobile.png)）
- 并排对比：[before-after-desktop.png](before-after-desktop.png)、[before-after-mobile.png](before-after-mobile.png)
- 图形验证码错误提示状态（线上真实接口返回）：[after-mobile-wrong-captcha.png](after-mobile-wrong-captcha.png)
- 原始状态数据：[states.json](states.json)

## 界面与交互验证

本地真实后端（临时端口 18080 + Redis DB 15）与真实线上站点均做了 Playwright 验证：

| 场景 | 结果 |
|---|---|
| 打开登录面板自动加载图形验证码 | `GET /api/auth/captcha` 返回 `captchaId` + `data:image/png;base64,...`；图片加载成功（132×44 PNG），无 pageerror |
| 未输入图形验证码点击“获取验证码” | 前端拦截并提示“请输入图形验证码”，不发出 `/api/auth/send-code` 请求（线上 `sendRequests=[]`） |
| 输入错误图形验证码（真实后端） | 服务端返回“图形验证码错误或已过期”，前端提示该信息、清空图形验证码输入并自动换新图；旧 `auth:captcha:<id>` 已从 Redis 消费删除 |
| 输入正确图形验证码（本地后端，预置手机号 60 秒发送锁以免发送真实短信） | 服务端通过图形验证后进入原有限流分支，返回“发送过于频繁，请44秒后重试”；验证码 key 被删除，未调用短信服务 |
| 点击图片刷新 | 调用 `/api/auth/captcha` 获取新图，图片改变、输入被清空 |
| 请求中/成功后倒计时（本地拦截发送接口返回成功） | 按钮进入 `60s 后重发`，提示“验证码已发送，请查收短信”，图形验证码自动刷新并清空输入 |
| 开发者账号输入态 | 输入 `dev_account` 时图形验证码整行隐藏，验证码框切换为“密码”/`maxlength=64`；改回手机号后图形验证码显示，验证码框恢复“验证码”/`maxlength=6` |
| 图形验证码加载失败 | 图片区域显示“点击重试”，手动点击后提示“图形验证码加载失败，点击图片重试”，不发出短信请求 |
| 原有登录弹窗行为 | 线上 `document.body.classList` 仍包含 `pzm-auth-modal-open`；弹窗打开/关闭正常，无 pageerror |

## 后端接口验证

线上 `https://www.paomian233.com` 实际请求记录：

- `GET /api/auth/health` → HTTP 200，`{"success":true,"message":"OK","data":"Service is running"}`。
- `GET /api/auth/captcha` → HTTP 200，`Cache-Control: no-store, no-cache, must-revalidate`，返回 132×44 PNG data URL；持久化在 Redis 的答案 120 秒过期。
- `POST /api/auth/send-code` 仅 `{"phone":"13800138000"}` → `{"success":false,"message":"请刷新页面后完成图形验证"}`（旧页面缓存兼容提示，不发送短信）。
- `POST /api/auth/send-code` 携带有效 `captchaId` 但错误 `captchaCode=ZZZZ` → `{"success":false,"message":"图形验证码错误或已过期"}`，该 `captchaId` 随后在 Redis 中 `EXISTS=0`（一次有效已消费）。
- `POST /api/auth/send-code` 手机号格式非法 → `{"success":false,"message":"手机号格式不正确"}`，不进入验证码/短信流程。

## 自动化检查

- `node --check frontendciphertool/loginsystem/auth.js` 通过。
- Maven：`mvn -o test` 全量通过，共 26 个测试、0 失败（其中 `CaptchaServiceTest` 6 个、`AuthServiceCaptchaTest` 6 个；覆盖 PNG 生成、答案大小写不敏感与一次性消费、Redis 异常 fail-closed、按 IP 生成配额、缺/错验证码拒绝、图形验证通过后仍遵守手机号发送锁与每小时上限、短信失败不写入验证码/发送锁）。
- 生产构建：使用线上后端完整源码（含 AgentJobs、支付等线上特性）+ 本次补丁构建，jar 内新增 `CaptchaService`、`CaptchaResponse`，原有条目无缺失；部署后服务 `active`、健康检查 200。

## 部署记录

- 备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/sms-captcha-20261230-090158/`（含旧 jar、旧后端源文件、旧 `auth.js`/`auth.css`/`index.html` 与 `SHA256SUMS`）。
- 后端更新：`CaptchaService.java`、`CaptchaResponse.java`、`AuthController.java`、`AuthService.java`、`SendCodeRequest.java`、`application.yml`；新 jar 部署并重启 `ciphertool.service`（新进程 PID 1201348，`active`，健康检查 200）。重启前检查无运行中/排队中的后台 agent 任务。
- 前端更新：`frontendciphertool/loginsystem/auth.js`（SHA-256 `2976342c…`）、`auth.css`（`abdf77af…`）、`index.html`（`77400fdf…`，资源版本 `20261230-13`）。
- 部署顺序：先后端就绪（健康检查 200），再更新前端静态资源；刷新页面即可看到图形验证码。

## 限制与风险

- 为避免真实发送短信/打扰用户，自动化和线上冒烟没有提交“正确图形验证码 + 无发送锁”的真实短信请求；该成功路径由本地单元测试（mock `SmsService` 成功）和本地真实后端 + 预置发送锁测试覆盖到短信调用边界，短信发送实现与阿里云 PNVS 配置未改动。
- 本次自建的是基础图片字符验证码，主要拦截简单脚本/按钮机器人；针对性的 OCR 打码仍可能识别图片。调研的阿里云验证码 2.0、腾讯云天御验证码、极验 4.0 等行为/风险验证接口需要额外开通账号、场景与密钥，详见 [research.md](research.md)。
- 线上 `main` 与生产目录存在既有差异（例如线上登录弹窗类与其它未合并功能）；本 PR 仅包含图形验证码相关改动，线上部署时已保留生产独有逻辑。本仓库无自动合并 CLI，PR 需人工合并（线上已直接部署，合并 PR 不改变线上行为）。
