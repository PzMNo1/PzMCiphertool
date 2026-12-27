# 网站生图提示词扩写验证记录

时间：2026-12-26 13:40–13:41 HKT
环境：线上 `www.paomian233.com` / 后端 `ciphertool` 服务（`/home/ubuntu/10_Leochad/08_Ciphertool`）

## 部署与配置

- 后端 jar 重新构建并重启，启动日志：`Started CipherToolApplication in 6.034 seconds`，健康检查 `GET /api/auth/health` 返回 HTTP 200。
- `.env` 新增 `IMAGE_PROMPT_ENHANCE=1`；`.env` 被 `DotEnvEnvironmentPostProcessor` 正常加载（37 entries）。
- 本次仅修改后端，前端文件与资源版本未改动；无需刷新缓存。

## 线上实测（After）

请求：`POST http://127.0.0.1:8080/api/images/generations`

```json
{"prompt":"一只戴着红色围巾的橘猫坐在窗台上，水彩画风格","model":"gpt-image-2.6-sunburst","quality":"max","size":"1024x1024","n":1}
```

- 返回：HTTP 200，耗时 37.38s，图片 1024×1024 PNG（2,128,999 字节），URL `/api/images/generated/img_1b0faa47f61c41d681f9e93b2f1519c0.png`。
- 后端日志：`image prompt enhanced chars=22->1017 model=deepseek-flash`（原 22 字提示词扩写到 1017 字）。
- 上游 `revisedPrompt` 与生成图都呈现扩写后的固定版式（主标题/副标题/导语、引线标注、材质/色彩寓意拆解）；样图见 `after-live-sample.jpg`。
- 验证时未登录，以本机 IP 计入图片日额度，未改动用户会话。

## 自动化测试

- `mvn -o -q -Dmaven.repo.local=/home/ubuntu/.m2/repository test-compile`：通过。
- 12 项单测全部通过（离线环境缺少 `surefire-junit-platform` provider，使用本地 JUnit 反射运行器执行）：
  - `ImagePromptEnhancerTest` 9 项：默认系统提示词替换、`【画幅】`后缀保留、改图默认不扩写、可开启改图扩写、续图模板跳过、LLM 失败/空返回回退、总开关关闭、长度截断、自定义系统提示词与模型。
  - `ImageGenerationServiceImplPromptEnhanceTest` 3 项：扩写结果与画幅指令进入生图 payload、改图跳过扩写、扩写为空时仍正常生图。
- `mvn -o -q -Dmaven.repo.local=/home/ubuntu/.m2/repository -DskipTests package`：通过。

## 说明

- 无前端/UI 改动，因此没有 UI Before/After 截图；After 样图为线上真实请求结果。
- 改图（带参考图）默认不扩写，保持“只改用户点名内容”的指令语义；扩写失败/超时/返回空一律回退原提示词。

## 2026-12-27 更新（扩写思考 / 超时 / 提示词）

- 线上系统提示词最后一行改为「根据用户请求适配风格」；环境变量 `IMAGE_PROMPT_ENHANCE_SYSTEM` 更新。
- 扩写请求开启 DeepSeek thinking：`IMAGE_PROMPT_ENHANCE_THINKING=1`（`thinking: {"type":"enabled"}`，思考模式下不传 `temperature`，`max_tokens` 放宽到 4096）。
- 超时拉到上限：后端 `IMAGE_TIMEOUT_SECONDS=300`（300s 上限）、前端 `DEFAULT_TIMEOUT_MS=600000`（600s 上限）；扩写超时 `IMAGE_PROMPT_ENHANCE_TIMEOUT_SECONDS=90`（90s 上限）。
- 前端资源版本 `20261226-08` → `20261226-09`。
- 线上冒烟（无效测试生图模型避免出图）：日志 `image prompt enhanced chars=3->797 model=deepseek-flash thinking=true`，扩写成功，随后生图上游按预期返回 400，额度退回。
- 单测更新为 13 项（新增 thinking enabled 时无 temperature、max_tokens=4096 的断言），全部通过。
