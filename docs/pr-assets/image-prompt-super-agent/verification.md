# 作图模式 super-agent 提示词库接入验证记录

时间：2026-12-27 04:47–04:51 HKT
环境：线上 `www.paomian233.com` / 后端 `ciphertool`（`/home/ubuntu/10_Leochad/08_Ciphertool`）

## 架构与改动

- 提示词库：从公开接口 `https://aisenyu.com/api/prompts` 同步全部提示词（**1,694 条，7 个来源**），压缩为后端运行时库 `backendcipher/image-prompt-library.json`（约 2.55MB，gitignore，不提交第三方提示词正文）；同步脚本见 `scripts/sync_image_prompt_library.py`。该接口公开可访问，无需账号登录，未使用或保存任何账号密码。
- 工作流：作图模式文生图时，后端 `ImagePromptEnhancer` 优先调用 `ImagePromptSuperAgent`：
  1. Java 启动 `agentworker/run-image-prompt-agent.js`（Node Worker，并发上限 2）；
  2. Worker 在临时工作区准备提示词库、检索脚本 `search_prompts.py` 与工程模式同款 headless DSH profile；
  3. 以工程模式同一套 DSH super-agent（`--profile headless`，模型配置沿用 `agent.engineering.*`，reasoningEffort max）运行一次任务：识别用户输入 → 检索提示词库（至少 2 次检索）→ 选定/组合模板 → 生成最终生图提示词；
  4. Worker 把最终提示词单独写回 stdout，Java 截断到 `image.prompt-enhance-max-chars` 并保留前端【画幅】后缀；
  5. super-agent 未启用、失败、超时（120s）时自动回退原 LLM 扩写（保留原系统提示词/思考配置）。
- 改图（带参考图）、续图模板仍默认不扩写；前端文件与资源版本**未改动**（仍为 `20261226-09`），无 UI 变化。
- 新增配置：`IMAGE_PROMPT_SUPER_AGENT=1`、`IMAGE_PROMPT_SUPER_AGENT_TIMEOUT_SECONDS=120`；脚本路径、库路径、工作目录默认见 `application.yml` 的 `image.prompt-super-agent-*`。

## 验证

### 1. Node Worker 独立测试（验证环境，root 执行）

- 命令：`node backendcipher/agentworker/run-image-prompt-agent.js <request.json>`，用户请求「一只戴着红色围巾的橘猫坐在窗台上，水彩画风格」。
- 结果：exit 0，耗时 **22s**；stdout 为最终提示词（1732 bytes，纯提示词、无解释/无 Markdown 包装），检索了水彩宠物模板并去掉参考图依赖/画幅比例。

### 2. 线上后端冒烟（避免真实出图，使用无效测试模型）

- 请求：`POST /api/images/generations`，prompt「一只戴着红色围巾的橘猫坐在窗台上，水彩画风格」，`model=invalid-image-model-for-test`。
- 日志：
  - `ImagePromptSuperAgent : image prompt super-agent expanded chars=22->495 in 20995ms`
  - `ImagePromptEnhancer : image prompt enhanced chars=22->495 via=super-agent model=deepseek-flash thinking=true`
  - 随后图片上游按预期返回 400（无效测试模型），额度退回。
- `image-prompt-agent-runs` 运行目录已自动清理为空。

### 3. 线上真实出图

- 请求：同上提示词，`model=gpt-image-2.6-sunburst`、`quality=max`、`size=2160x3840`、`n=1`。
- 结果：HTTP 200，总耗时 **44.81s**（super-agent 约 21s + 生图约 23s），返回 2160×3840 PNG（11.7MB，`/api/images/generated/img_00cfd72356ae40959e798e2c9a2efefd.png`）。
- 生成图见 [after-superagent-cat.jpg](after-superagent-cat.jpg)：按用户请求生成橘猫+红围巾+窗台水彩插画，没有模板无关文字/信息海报结构；上游 `revisedPrompt` 与最终提示词一致。

### 4. 构建与单测

- `mvn -o -q -Dmaven.repo.local=/home/ubuntu/.m2/repository test-compile`：通过。
- 13 项单测全部通过（super-agent 在单测中传 null，覆盖原 LLM 扩写回退路径；super-agent 路径由线上冒烟与真实出图验证）。
- `mvn ... -DskipTests package`：通过；`node --check run-image-prompt-agent.js`、`python3 -m py_compile` 通过。

## 已知限制

- super-agent 每次生图额外增加约 20–25 秒（DSH headless 启动 + 多轮检索/推理）；当前生图超时已拉到后端 300s/前端 600s，足以容纳。若 super-agent 超时/失败会自动回退 LLM 扩写。
- 提示词库是运行时数据，不随仓库提交；新环境需运行 `python3 scripts/sync_image_prompt_library.py` 生成。
- 提示词库来源为 AIsenyu 提示词中心聚合的公开 GitHub 提示词源；检索为本地关键词/标签检索，再由 super-agent 语义选择；冷门或非中文/非英文需求可能需 fallback。
- super-agent 并发上限 2；超过时排队 2 秒后回退 LLM。

## 2026-12-27 05:10 更新：无记忆 / 多模板融合 / 默认控制饱和度

- **无记忆**：生图 super-agent 每次创建全新的临时 workspace 与 home 副本，不传 `--session-id`，不读取工程模式工单、群聊上下文、往期图片或任何历史会话；只接收本次用户请求与提示词库。
- **Worker 任务规则**（`agentworker/run-image-prompt-agent.js`）：
  - 多次检索（≥2 次）并比较至少 3 个候选，最终融合 1 条主模板 + 1–2 条辅助模板的可取元素，不只依赖单一模板；
  - 默认自然、克制、协调、饱和度适中；除非用户明确要求高饱和/鲜艳/霓虹/浓郁，否则避免荧光色、过度饱和和颜色溢出；保留用户明确指定的颜色；
  - 不写画幅比例/像素尺寸、不依赖参考图。
- **Node Worker 复测**：同一「橘猫+红围巾+窗台+水彩」请求，exit 0，耗时 25s；最终提示词包含“配色自然克制、协调耐看……低饱和灰绿与淡蓝，避免荧光色和颜色溢出……不要过度饱和”。
- **线上配置同步**：`IMAGE_PROMPT_ENHANCE_TEMPERATURE=1.0`；自定义系统提示词已清空（`IMAGE_PROMPT_ENHANCE_SYSTEM` 从 .env 移除，仅回退 LLM 时使用内置默认）。Worker 文件改动即时生效，无需重启后端。
