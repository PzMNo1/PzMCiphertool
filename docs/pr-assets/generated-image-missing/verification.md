# 修复：带参考图生图（/images/edits）返回 404 外部链接导致图片不显示

## 现象

用户 2026-12-28 10:06（HKT）在作图模式上传参考图并发送「根据图片中的基本色，生成震撼的银河星空摄影图」。
助手回复「已生成图片。」，但聊天气泡里只有破图图标和 alt 文本，图片没有显示。

对应用户任务 `job_402a36693df94b30af32`：

```json
{"status":"completed","result":{"content":"已生成图片。","images":[
  {"url":"https://api.aisenyu.com/generated-images/1798423619223-3b3edd4e-06c6-4e89-bf6c-47a11cc552dd.png"}]}}
```

该 URL 直接返回 HTTP 404（nginx 404 页面）；后端日志：

```
10:06:59 WARN ImageGenerationServiceImpl : Generated image download returned 404 for
https://api.aisenyu.com/generated-images/1798423619223-3b3edd4e-06c6-4e89-bf6c-47a11cc552dd.png
```

## 根因

1. 上游 `POST /v1/images/edits`（只要带参考图就走这个接口，包括作图模式上传参考图、接续上一张图精调）
   默认只返回 `data[].url`，不返回 `b64_json`；这个 `url` 指向 `https://api.aisenyu.com/generated-images/<ts>-<uuid>.png`，
   实测无论立即请求还是稍后请求都是 404。
2. `ImageGenerationServiceImpl` 原来只在「无参考图 + dall-e 模型」时才带 `response_format=b64_json`，
   带参考图的 `/images/edits` 请求从不带该字段。
3. 返回外部 URL 时，`toDisplayableImage()` 会尝试下载并内联成 data URL；下载 404 后回退为保留外部 URL，
   而 `GeneratedImageStore.store()` 只落盘 data URL，因此任务以 `completed` 结束但结果是失效外链。
   前端把该外链直接作为 `<img src>`，于是显示破图。

直连上游原始响应验证（IMAGE_API_KEY，2026-12-28 10:28）：

- `/images/edits` 不带 `response_format`：`{"data":[{"url":"https://api.aisenyu.com/generated-images/....png"}]}`，仅 457 字节；该 URL 404。
- `/images/edits` 带 `"response_format":"b64_json"`：返回 `b64_json`（1024×1024 PNG，约 2.6MB），不再返回 url。
- `/images/generations` 带 `"response_format":"b64_json"`：同样正常返回 `b64_json`。

## 修复

`backendcipher/src/main/java/com/ciphertool/service/impl/ImageGenerationServiceImpl.java`

- 所有生图请求（含 `/images/edits`）统一携带 `response_format: "b64_json"`，不再只对 dall-e 文生图设置；
  服务端拿到 base64 后照原逻辑落盘为 `/api/images/generated/img_*.png`，历史只保存本地 URL。
- 解析响应项时，如果同时存在 `b64_json` 与 `url`，优先使用 `b64_json`，避免依赖可能失效的外部图片地址。
- 删除只判断 dall-e 模型的 `supportsResponseFormat()`。

`backendcipher/src/test/java/com/ciphertool/service/ImageGenerationServiceImplPromptEnhanceTest.java`

- 断言文生图、改图、提示词模板参考图请求都携带 `response_format=b64_json`。
- 新增 `prefersB64JsonOverExternalUrlWhenBothAreReturned`：同时返回失效外链和 `b64_json` 时必须落盘成本地图片 URL。

## Before / After

同一场景：手机 WebView 视图 432×960 CSS px、DPR 2、深色主题，作图模式，上传同一张参考图
`wechat-media-test.png`（23.2KB），输入「根据图片中的基本色，生成震撼的银河星空摄影图」。
为了控制测试成本，页面 localStorage 将图片参数设为 `1024x1024 / low / 1 张`；两边一致。

- **Before（线上旧后端 jar `e553e05e…`，2026-12-28 04:56 启动，前端资源 `20261228-04`）**
  任务 `job_ce3b1a8013a041dda3b6` 结果为 `https://api.aisenyu.com/generated-images/1798425146947-….png`；
  DOM 中 `img.naturalWidth = 0`、`img.complete = true`（破图）。
  ![Before 破图](before-broken.png)
- **After（本分支后端 jar `55ab9b2e…`，2026-12-28 10:34 重启，前端资源不变）**
  任务 `job_6fd5b69c899847518613` 结果为 `/api/images/generated/img_….png`；
  页面 `<img src>` 为 `/api/images/generated/img_….png?preview=1`，`naturalWidth = 1024`、`naturalHeight = 1024`，图片正常显示。
  ![After 正常显示](after-fixed.png)

## 验证记录

- 后端单测：`mvn -Dmaven.repo.local=/tmp/m2repo test -Dtest=ImageGenerationServiceImplPromptEnhanceTest,ImagePromptEnhancerTest`
  → 15/15 通过（ImageGenerationServiceImplPromptEnhanceTest 5，ImagePromptEnhancerTest 10）。
- 线上复现（修复前，10:06 用户任务 + 10:27/10:28 控制台复现）：
  带参考图任务的 `result.images[0].url` 均为上游 `api.aisenyu.com/generated-images/...`，下载均 404。
- 线上修复后 E2E（同一 UI 场景，新的测试账号 `wxbot-imgdiag2`）：
  - 任务 `job_6fd5b69c899847518613` 完成，结果 URL 为 `/api/images/generated/img_….png`；
  - 浏览器 DOM：图片 `naturalWidth=1024`、`naturalHeight=1024`，加载正常；
  - 文件接口 `GET /api/images/generated/img_….png?preview=1` 返回 200、`image/jpeg`、约 227KB（预览）与原图文件均可读。
- 线上原任务 `job_402a36693df94b30af32` 的失效外链无法恢复（上游响应只有失效 URL，没有图片字节），
  用户侧已用同一张参考图与提示词重新生成一张图并在微信交付。

## 部署

- 线上后端源码 `backendcipher/src/main/java/com/ciphertool/service/impl/ImageGenerationServiceImpl.java`
  替换为本分支版本并基于线上源码重新构建 jar：
  - 旧 jar 备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/generated-image-missing-20261228-103300/`
    （jar sha256 `e553e05eb7fb072e361dcbf33307c8fbaeb2daa6643b1f5b98be71672ab8aec0`）
  - 新 jar sha256：`55ab9b2ed0816831790052e8125fa0d5d8904dcbee1cf675429a034d754c40c7`
  - 重启时间：2026-12-28 10:34:48–10:34:54（HKT），`GET /api/auth/health` 200。
- 回滚：将备份 jar 覆盖回 `backendcipher/target/ciphertool-backend-1.0.0.jar` 并 `systemctl restart ciphertool`。

## 已知限制

- 2026-12-27 网关升级后、本次修复前生成并已保存外部 `generated-images` 链接的历史消息仍会显示破图，
  这些图片字节在服务端从未取得，无法自动恢复；需要重新生成。
- 修复后新生成图片正常落盘；`response_format=b64_json` 在线上网关的 `/images/edits` 与
  `/images/generations` 均已验证可用。若将来改接到不支持该字段的生图网关，需要重新验证兼容性。
