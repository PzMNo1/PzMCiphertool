# 图形验证码接口调研与选型（2026-12-30）

## 结论

- **本次已落地（2026-12-30 按用户反馈升级）**：在站点自己的 Spring Boot 后端实现**点击“获取验证码”后才弹出**的滑块拼图验证；登录面板初始状态不显示任何验证码，用户点击“获取验证码”后弹出“安全验证”弹窗，拖动拼图块对齐背景缺口，松开后由服务端校验，验证通过才发送短信。
  - `GET /api/auth/captcha` 返回 `captchaId`、带缺口背景 PNG、透明拼图块 PNG、图片尺寸、拼图块纵坐标 `pieceY` 与最大横向偏移 `maxOffset`（均为 data URL）；缺口目标位置只在服务端 Redis 保存 120 秒。
  - `POST /api/auth/send-code` 新增必填字段 `captchaId`、`captchaOffset`（像素偏移）；服务端允许 ±3px 误差，验证码一次有效（Redis `GETDEL` 原子消费），验证通过后才走原有短信发送与 60 秒/每小时限流。
  - 图中没有可被 OCR 直接识别的文字/数字，每次背景随机生成（渐变、光斑、圆环、光线与噪点，缺口和拼图块为不规则拼图形状）；相比 4 位字符图片验证码，简单 OCR/文字打码脚本无法直接套用。页面初始不加载验证码，只有点击“获取验证码”时才请求并弹出。
  - 无需新增第三方账号、密钥或费用，不向境外或第三方发送用户数据。
  - 限制：自建滑块验证属于中等强度防护，针对性的图像匹配/视觉脚本仍可能破解；面对有组织黑产或自动化打码，防护强度不如带行为风控的第三方验证码，后续可平滑替换为下方任意外部接口。
- **初始版本回顾（已替换）**：第一版曾使用常驻显示的 4 位字符图片验证码（`captchaCode` 文本校验）；用户反馈“不应一开始就显示，且容易被 OCR 识别”后，改为上述按需弹出的滑块拼图验证，接口字段随之调整为 `captchaOffset`。
- **外部接口调研结论**：国内网络与短信登录场景优先考虑阿里云验证码 2.0 或腾讯云天御验证码；极验 4.0 能力更强但偏商务接入；Cloudflare Turnstile 虽有免费额度，但中国大陆域名验证要求后端源站在中国大陆，本站后端不在中国大陆，不适合直接替换；hCaptcha / Google reCAPTCHA 对大陆用户可用性和合规性风险较高。
- 生产环境目前只有阿里云短信（PNVS）的 AccessKey 与签名/模板配置，**没有**任何验证码场景、RAM 授权或第三方验证码密钥，因此无法在不新增配置的前提下直接启用阿里云/腾讯云/极验的验证码。若后续要换第三方，需要先在控制台开通并创建场景，再把 `appId/captchaId/secret` 填入 `.env`。

## 可用接口对比

| 方案 | 验证形态 | 服务端校验接口 | 接入前置条件 | 费用（官方公开信息） | 对本站的适配判断 |
|---|---|---|---|---|---|
| **自建图片验证码（本次采用）** | 4 位易辨字符 PNG，带干扰线/噪点 | 本站 `POST /api/auth/send-code` 内校验；`GET /api/auth/captcha` 发图 | 无（复用现有 Spring Boot + Redis） | 0 元 | 立即可用、无外部依赖；中等强度，适合先挡住简单机器人 |
| 阿里云验证码 2.0 | 无痕、一点即过、滑块、拼图、图像复原 | `VerifyIntelligentCaptcha`（服务端 SDK / OpenAPI） | 开通验证码 2.0；控制台创建 Web/H5 验证场景（prefix、sceneId、region）；RAM 子账号授予 `AliyunYundunAFSFullAccess`；客户端动态加载官方 JS（禁止本地化其 JS） | 按量后付费：中国内地 0.005 元/次、非中国内地 0.007 元/次；免费支持 3 个场景，第 4 个起 5 元/个/天；包月基础版 199 元/月（标准版 5400 元/月、企业版 45000 元/月） | 国内访问与 SMS 同属阿里云，生态最顺；需新增阿里云账号配置/开通，当前无现成验证码凭据 |
| 腾讯云天御验证码 | 滑动拼图、文字点选、无感、图形点选、语音 | `DescribeCaptchaResult`（`captcha.tencentcloudapi.com`，Version `2019-07-22`，`CaptchaType=9`，传 `Ticket`/`Randstr` 等） | 腾讯云账号开通验证码，控制台创建验证场景与 AppId/AppSecretKey；前后端分别接入 | 有免费试用；正式价格以腾讯云购买页/商务报价为准（本次未取得可引用的公开单价） | 国内常用、形态丰富；需接入腾讯云 SDK 或签名调用并新增密钥配置 |
| 极验 GeeTest 4.0 | 行为验证（滑块/拼图等，控制台配置） | `POST https://gcaptcha4.geetest.com/validate`（`lot_number`、`captcha_output`、`pass_token`、`gen_time`、`sign_token`） | 注册极验账号并申请体验/签约；后台创建业务场景获取 `captcha_id`、`captcha_key`；Web 端引入 `https://static.geetest.com/v4/gt4.js` | 官网主要引导“免费试用/联系商务”，无公开标准单价 | 行为风控能力强；偏商务流程，接入前需账号与人工对接 |
| Cloudflare Turnstile | 托管式“非机器人”验证（无感/复选框等） | `POST https://challenges.cloudflare.com/turnstile/v0/siteverify`（`secret` + `response`） | Cloudflare 账号创建 Widget 获取 sitekey/secret；服务端校验 token（300 秒有效、单次使用） | 官方产品页标注免费（free snippet / start building for free） | 中国大陆域名 Widget 必须使用 `challenges.cloudflare-cn.com` 且校验后端源站 IP 在中国大陆；本站后端出口不在中国大陆，直接接入会影响大陆用户 |
| hCaptcha | 图片/滑块等挑战（可配置） | `POST https://api.hcaptcha.com/siteverify`（表单 `secret` + `response`） | 注册 hCaptcha 获取 sitekey/secret；前端引入 SDK | Basic 免费；Pro 139 美元/月，含每月 10 万次评估，超出 0.99 美元/千次 | 免费档可用，但国内访问稳定性和数据出境/合规需评估，且需要额外密钥 |
| Google reCAPTCHA | v2/v3/Enterprise 风险评估 | `siteverify`（Google 接口，token 约 2 分钟有效） | Google Cloud 账号/站点密钥；需额外计费账号可用 | Essentials 每组织每月免费 10,000 次评估；Premium 10,001–100,000 次 8 美元/月，超过 100,000 次 1 美元/千次；Enterprise 固定月承诺 | 大陆网络通常无法访问 Google 验证服务，且已弃用旧文档路径，不适合本站大陆用户 |
| 阿里云/腾讯云“短信自带图形验证”？ | — | 现有阿里云 PNVS 短信接口只负责下发验证码，没有内置图形验证步骤 | — | — | 不能依赖短信供应商自带图形验证；需网站在发短信前自行加验证 |

## 本次实现说明（滑块拼图版）

- 服务端生成 300×150 随机抽象背景（深色科技风渐变 + 随机光斑/圆环/光线/噪点）与 56×56 透明拼图块：先在随机位置挖出拼图缺口，再从原始背景裁出对应拼图块；缺口横向位置目标值仅存 Redis `auth:captcha:<id>`，TTL 120 秒。
- 校验使用 Redis `GETDEL` 原子消费，任何一次尝试（对/错）都会使该挑战失效；误差容忍默认 ±3px（可通过 `AUTH_CAPTCHA_TOLERANCE` 调整），错误后前端自动换一张新图。
- 生成接口按客户端 IP 限制每分钟 60 次（Redis 固定窗口），避免被刷生成接口占满 Redis/CPU；有效期、生成频率可通过 `AUTH_CAPTCHA_EXPIRE_SECONDS`、`AUTH_CAPTCHA_GENERATE_PER_MINUTE` 调整。
- 前端仅在点击“获取验证码”且手机号格式合法时才创建验证码挑战并弹出“安全验证”弹窗；可拖动滑块或使用键盘方向键/回车操作，支持点击“换一张”、关闭弹窗，触屏可用。
- 原有防护全部保留：同一手机号 60 秒发送间隔、每手机号每小时 5 次上限；滑块验证通过后才进入这些检查。
- 图形验证不改变验证码短信内容、格式与登录流程；开发者账号（输入非纯数字账号）仍走密码登录，点击“获取验证码”会提示手机号无效，不会弹出滑块验证。

## 来源

- 阿里云验证码 2.0 产品概述：https://help.aliyun.com/zh/captcha/captcha2-0/product-overview/what-is-alibaba-cloud-captcha-2
- 阿里云验证码 2.0 计费说明：https://help.aliyun.com/zh/captcha/captcha2-0/product-overview/billing
- 阿里云验证码 2.0 服务端接入：https://help.aliyun.com/zh/captcha/captcha2-0/user-guide/server-integration
- 阿里云验证码 2.0 客户端接入：https://help.aliyun.com/zh/captcha/captcha2-0/user-guide/add-a-web-or-html5-client-to-alibaba-cloud-captcha-2
- 腾讯云天御验证码产品页：https://cloud.tencent.com/product/captcha
- 腾讯云验证码 API `DescribeCaptchaResult`：https://cloud.tencent.com/document/api/1110/36926
- 极验 4.0 服务端 API：https://docs.geetest.com/gt4/apirefer/api/server
- 极验 4.0 接入指南：https://docs.geetest.com/gt4/handbook
- 极验 4.0 Web 客户端部署：https://docs.geetest.com/gt4/deploy/client/web
- Cloudflare Turnstile 产品页：https://www.cloudflare.com/products/turnstile/
- Cloudflare Turnstile 服务端校验与 China 说明：https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- hCaptcha 定价：https://www.hcaptcha.com/pricing
- hCaptcha 服务端校验：https://docs.hcaptcha.com/
- Google reCAPTCHA 定价：https://cloud.google.com/security/products/recaptcha
