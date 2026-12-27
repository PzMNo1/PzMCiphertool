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

## 2026-12-27 05:20 更新：商业成品级完整度规则

- 问题：此前同一句「生萧瑟秋风今又是，换了人间 风格：新时代党政风、震撼感」的扩写输出仅约 615 字，把模板元素压缩得较多，海报完整度不足。
- 规则升级（`agentworker/run-image-prompt-agent.js`）：
  - 目标改为「可直接商业发布/印刷的顶尖艺术级成品主视觉（非草稿、非 demo）」；
  - 必须完整覆盖：主体/动作/服饰材质、前景/中景/远景、构图/视角/焦点、光影/氛围/天气、色彩/纹理、文字（逐字准确、字体、位置、层级、清晰无乱码）、风格完成度；
  - 海报/宣传/标题类默认采用商业主视觉版式：用户文案逐字作主标题，补全副标题/导语/信息层级/印章或角标（不编造冲突文字）；
  - 配色高级统一、商业调色：主题色（如党政红金）可饱满浓郁但受控、不脏、不荧光、不过曝；
  - 输出前自检完整性并补全；海报/文字/复杂场景目标 1500–2000 字符；不写画幅比例/像素尺寸/参考图依赖；不使用任何历史记忆。
  - 为保证速度：Worker 先预检索 5 条候选模板（每条截取 700 字符）直接放进任务指令，要求 super-agent 不再调用工具/命令；避免多轮工具检索导致超时。
- 实测（同一党政风海报请求）：super-agent 耗时 **92s**，exit 0，输出 **4960 bytes（约 1600 字）** 的完整商业主视觉提示词，包含党徽、主标题逐字（毛体行草+金箔）、副标题/导语/印章、前景人物/高铁/稻穗/红绸、光影材质与印刷级完成度要求，并明确拒绝草图/示意图/大片无意义留白。
- 说明：提示词中心 1,694 条中 1,407 条带参考图；当前站点仅以纯文字模板送入生图模型（用户上传图才作为参考图），这是与部分“别人”的成品在全度上仍可能有差距的结构性原因；如需要可后续接入模板参考图。

## 2026-12-27 05:31 更新：提示词库只保留 gpt-image 渠道

- 按用户要求过滤提示词库：只保留来源 id/name 含 `gpt-image` / `gpt image` 的渠道；排除 Banana Prompt Quicker（290 条）、Nano Banana Pro（129 条）、Awesome GPT-4o（76 条）。
- 过滤后：**1,199 条提示词 / 4 个来源**（Freestylefly GPT Image 2 537、DavidWu GPT Image 2 488、YouMind GPT Image 2 121、Awesome GPT Image 53），库文件约 2.04MB。
- 同步脚本 `scripts/sync_image_prompt_library.py` 已加入 `is_gpt_image_source()` 过滤，后续同步自动只保留 gpt-image 渠道。
- 生产运行时库 backendcipher/image-prompt-library.json 已原子替换（0644）；Node Worker 每次生图读取最新库，立即生效，无需重启后端。检索验证：`萧瑟秋风今又是 换了人间 新时代 党政风 海报` 返回结果全部来自上述 4 个 gpt-image 来源。

## 2026-12-27 05:37 更新：去除老套模板与红色印章/水印

- 用户反馈红色印章/水印太老套；super-agent 规则改为：海报采用现代商业主视觉版式，主标题逐字准确，辅助文字只用简洁克制的副标题/说明，**不自动添加红色印章、印章水印、竖排水印/角标、二维码或老套标语**；模板中的印章/水印元素必须去掉；整体审美现代、克制、国际化，避免老套红色宣传画/红金大字报/红绸+印章排版。
- 提示词库新增老套模板过滤（同步脚本内置 CLICHE_PROMPT_PATTERNS），删除 21 条：复古宣传海报、八十年代宣传画（含跨来源重复）、红绸/红色丝绸城市宣传海报（北京/广州系列及重复）、红色竖排艺术家印章水印（吴先生）、西楚霸王印章落款海报、鎏金/极简国潮广州塔系列及重复。
- 过滤后提示词库：**1,178 条 / 4 个 gpt-image 来源**（Freestylefly 527、DavidWu 478、YouMind GPT Image 2 121、Awesome GPT Image 52），文件约 2.0MB；生产运行时库已原子替换（0644），下一次生图即时生效，无需重启后端。
- 检索验证：党政风海报请求返回结果不再包含宣传画/红绸/鎏金/印章类模板。所有变更已提交 PR #84。

## 2026-12-27 05:45 更新：按用户要求恢复老套提示词模板

- 用户要求“把这些提示词恢复吧”，恢复刚才删除的 21 条老套模板；提示词库回到 **1,199 条 / 4 个 gpt-image 来源**（Freestylefly 537、DavidWu 488、YouMind GPT Image 2 121、Awesome GPT Image 53）。
- `scripts/sync_image_prompt_library.py` 移除了 CLICHE_PROMPT_PATTERNS 老套过滤，仍保留只同步 gpt-image 渠道的过滤；生产运行时库已原子替换（0644），下一张生图即时生效，无需重启。
- super-agent 生成规则保持：不自动添加红色印章、印章水印、竖排水印/角标、老套标语，模板中的印章/水印元素仍会被去掉；仅恢复模板库条目。

## 2026-12-27 08:55 更新：接入提示词模板参考图

- 提示词库同步：`scripts/sync_image_prompt_library.py` 追加读取 4 个 gpt-image 来源的原始 JSON，把 API 返回的站内相对路径替换为可访问的原始参考图 URL（raw.githubusercontent.com / github.com / cms-assets.youmind.com / pbs.twimg.com）；库 1,199 条全部带 referenceImageUrls（1–6 张/条），约 2.19MB。`search_prompts.py` 检索结果也带出 referenceImageUrls。
- super-agent：候选模板中带出参考图 URL；要求最多选 2 张真正帮助风格/构图/版式/光影/材质的参考图（主题不符或需上传照片的模板不选）；使用参考图时最终提示词开头必须写“参考图仅用于构图、版式、光影、材质与风格参考，不要照搬参考图中的原有主体、人物身份、品牌标志、文字或水印，按以下描述重新创作”。super-agent 改为输出三区块（PROMPT / TEMPLATES / REFERENCE_URLS），Worker 解析后以 JSON 返回 Java（旧 Java 无 structured 标志时仍输出纯提示词，兼容部署）。
- 后端：`ImagePromptSuperAgent` 解析 JSON；`ImagePromptEnhancer` 返回 `ImagePromptEnhancement`（提示词 + 参考图 URL + 模板 id）；`ImageGenerationServiceImpl` 仅文生图时下载模板参考图（仅允许上述 https 主机、最多 2 张、单张 ≤10MB、跟随重定向并校验最终主机），转 data URL 连同多图 `images[]` 走 `/images/edits`；下载失败自动退回纯文生图；用户上传参考图原流程不变。日志输出模板 id、refs 数量与挂载数量。
- 超时：super-agent 超时从 120s 调到 180s（实测单次约 86s）；前端/生图超时未变。
- 单测：新增 `templateReferenceImageIsAttachedToEditsRequest`；Java 14 项测试全部通过，`mvn test-compile` 通过；Node `node --check`、Python `py_compile` 通过。
- Node Worker 实测（structured=true，请求“做一张珠江新城剪纸璀璨夜景海报”）：86s，输出 JSON：prompt 1,666 字、templateIds 2 条、referenceImageUrls 2 条（Freestylefly case286/case230），提示词开头包含参考图约束并明确不出现红印章/水印。

### 线上真实出图验证（2026-12-27 08:57–08:59 HKT）

- 请求：`POST /api/images/generations`，prompt「做一张珠江新城剪纸璀璨夜景海报」，model `gpt-image-2.6-sunburst`、quality `max`、size `2160x3840`、n=1。
- 结果：HTTP 200，总耗时 **74.6s**；返回 2160×3840 PNG（`/api/images/generated/img_57a02a17b993413a86d83de41f8d3298.png`）。
- 日志：
  - `ImagePromptSuperAgent : image prompt super-agent expanded chars=15->1673 templates=2 refs=2 in 47348ms`
  - `ImagePromptEnhancer : image prompt enhanced chars=15->1673 via=super-agent ... refs=2 templates=[freestylefly-gpt-image-2:00328ce57bbc14b3, freestylefly-gpt-image-2:a0eaec5a55dc2f5b]`
  - `ImageGenerationServiceImpl : image template references attached=2 requested=2`
- 上游 `revisedPrompt` 以参考图约束开头（仅作构图/版式/光影/材质/风格参考，不照搬主体/人物/文字/水印）；生成海报见 [after-template-reference.jpg](after-template-reference.jpg)。
- 部署：后端 jar 重启 PID 1781560，健康检查 200；`IMAGE_PROMPT_SUPER_AGENT_TIMEOUT_SECONDS=180`；前端未改动。

## 2026-12-27 22:50 更新：去掉参考图限制、补党政风用户参考图

- 22:42–22:43 用户两次党政风生图实际没有用到参考图/扩写：日志显示 super-agent 调用 DeepSeek 报 `QUOTA: Insufficient Balance`，LLM 回退也失败，最终直接使用用户原文文生图；22:46 核对 DeepSeek 余额已恢复（19.89 元，is_available=true）。
- 参考图规则：不再在最终提示词里附加“参考图仅用于构图/版式/光影/材质与风格参考，不要照搬主体/人物/文字/水印”等限制句；参考图按模板/用户请求自然使用，由上游模型直接参考。Worker 增加兜底：选中模板但没给 referenceUrls 时自动带上该模板参考图。若用户输入以“生/生成/画/做”等动词开头，明确不算画面文字，避免主标题出现“生”字。
- 党政风参考图：新建本地模板 `local-dangzheng:1`（新时代党政风主视觉海报（用户参考图）），加入用户发送的 10 张党政风海报图片（2026-12-27 22:48–22:49 新发 9 张 + 之前 05:18 的萧瑟秋风海报），保存在 `backendcipher/image-prompt-reference-assets/`，不提交仓库；模板 refs 为 `local:user-dangzheng-01..10.jpg`，同步脚本自动附加该模板；检索「生萧瑟秋风今又是，换了人间 风格：新时代党政风、震撼感」时该模板排第 1（score 134.951）。
- 后端支持 `local:` 参考图：ImagePromptSuperAgent 允许本地安全文件名；ImageGenerationServiceImpl 从 `image-prompt-reference-assets/` 读取（防目录穿越、单张 ≤10MB）转 data URL，与远程参考图一样走 `/images/edits`。
- 其余：库共 1,200 条 / 5 个来源（含本地党政风模板）；Java 14 项单测通过、`mvn test-compile` 通过；Node 检查通过；超时保持 180s。

### 线上党政风参考图实测（2026-12-27 22:51–22:52 HKT）

- 请求：`POST /api/images/generations`，prompt「生萧瑟秋风今又是，换了人间 风格：新时代党政风、震撼感」，model `gpt-image-2.6-sunburst`、quality `max`、size `2160x3840`、n=1。
- 结果：HTTP 200，总耗时 **98.06s**；2160×3840 PNG（`/api/images/generated/img_f7800228c6b04825b4b8fb19922ec7dd.png`）。
- 日志：`image prompt super-agent expanded chars=27->1549 templates=2 refs=2 in 66898ms`；`image prompt enhanced ... via=super-agent ... refs=2 templates=[local-dangzheng:1, davidwu-gpt-image2-prompts:454f63ac30c83229]`；`image template references attached=2 requested=2`。
- 上游 `revisedPrompt` 明确写“充分参考两张参考图的宏大纵深、金秋冷暖光影……”，主标题为「萧瑟秋风今又是，换了人间」（已去掉输入开头“生”），无红印章/水印；成品为 2160×3840 现代党政风主视觉。
- 另：22:42–22:43 用户两次党政风请求因 DeepSeek `QUOTA: Insufficient Balance` 失败，super-agent 和 LLM 均失败后直接使用原文（因此当晚那张图无参考、无扩写）；22:46 核对余额 19.89 元可用，之后恢复。
- 配置：`IMAGE_PROMPT_ENHANCE=1` 保持开启；`IMAGE_PROMPT_ENHANCE_TEMPERATURE` 由 1.0 调为 **0.7**（thinking=1 时按 DeepSeek 规则不传 temperature）；`IMAGE_PROMPT_SUPER_AGENT=1`、超时 180s；后端重启 PID 2266287，健康检查 200。

## 2026-12-27 22:56 更新：参考图最多 5 张、模板选 3–5 条

- 按用户要求：参考图从最多 2 张提高到 **5 张**；模板从 1 主 + 1–2 辅提高到 **1 主 + 2–4 辅（共 3–5 条）**；候选模板预检索从 5 条扩到 **10 条**。
- Worker：候选 refs 展示前 5 张；解析 JSON/区块时 referenceUrls 上限 5；选中模板但 refs 不足 5 张时按模板顺序自动补足到 5 张。
- Java：`MAX_TEMPLATE_REFERENCE_IMAGES=5`；ImagePromptSuperAgent 解析 referenceUrls 上限 5。
- 模板库、本地党政风模板（10 张本地参考图）、同步脚本和检索逻辑不变；前端不变。
- 2026-12-27 22:57 补充：按用户要求取消主/辅模板区分，选中的 3–5 条模板全部作为主模板同等融合；参考图从这些模板中同等选取最多 5 张。

### 5 张参考图 + 3–5 条模板实测（2026-12-27 22:57–23:00 HKT）

- 配置：参考图上限 2→5；模板 1 主+1–2 辅→3–5 条且全部按主模板同等融合；候选预检索 5→10 条。
- 实测请求同上（「生萧瑟秋风今又是，换了人间 风格：新时代党政风、震撼感」）：super-agent 109.4s，`expanded chars=27->1741 templates=3 refs=5`，模板 `[local-dangzheng:1, davidwu-gpt-image2-prompts:454f63ac30c83229, freestylefly-gpt-image-2:6d976934be74941f]`，`image template references attached=5 requested=5`；上游 HTTP 200，总耗时 186.8s，返回 2160×3840 PNG（`/api/images/generated/img_ac00094e40194ee695d58725ef448621.png`）。
- 上游 `revisedPrompt` 开头“结合所给五张参考图的宏大叙事版式……”，主标题逐字准确；5 张参考图被上游接受。耗时随参考图/模板增多上升（186.8s，前端 600s 超时内）。

## 2026-12-27 23:05 更新：去掉剩余文字约束、强制融合用户参考图

- 用户反馈“文字没参考、少了很多、没和给的图片融合”。进一步移除文字/风格约束：不再要求“辅助文字简洁克制”、不再禁止红金宣传画/红绸/印章式排版、不再把主标题限定为现代宋体；海报类按参考图与模板保留并补全完整文字层级（主标题毛体/书法大字、副标题/导语/说明/落款/小字/印章角标按参考图）；不要添加参考图和模板都不存在的印章/水印/二维码。
- 本地党政风模板 prompt 补充参考图特征（毛体书法红金大字、小字层级、中国红+鎏金+朝霞金橙、红绸/长城/山河/城市/高铁/红旗/人物群像/晨光逆光），并要求最终提示词具体写清如何融合这些元素，不能只写“结合参考图”。
- Worker 参考图优先级：只要选中含 `local:` 用户参考图的模板，用户参考图必定优先随请求发送（最多 5 张），再补其他模板 refs；要求 super-agent 具体描述参考图的书法/构图/配色/光影/人物场景如何融入。
- 提示词长度：Worker 目标 2000–3500 字符；线上 `.env` 设置 `IMAGE_PROMPT_ENHANCE_MAX_CHARS=3500` 并重启，放宽 Java 2000 字符截断。

### 2026-12-27 23:09 去约束/强制融合复测（Node Worker structured）

- 请求：「生萧瑟秋风今又是，换了人间 风格：新时代党政风、震撼感」，structured=true，超时 240s。结果 exit 0，耗时 167s，输出 JSON 7,318 bytes。
- `templateIds` 4 条：`local-dangzheng:1`、`davidwu...459535...`、`davidwu...454f63...`、`freestylefly...8d1ede...`。
- `referenceImageUrls` 5 张且全部为 `local:user-dangzheng-01..05.jpg`（用户自己的参考图优先固定，其余模板 refs 被挤出）。
- 最终提示词明确写“五张本地参考图的视觉基因按主题重新熔铸……毛体标题的起笔收锋、枯笔飞白和金红浮雕肌理……红金大字占画面三分之一……”，并包含毛体主标题逐字、副标题“山河巨变 气象万千”、导语、落款、朱红篆刻印章等完整文字层级；不再有“辅助文字简洁/禁用红金/现代宋体/2000字”等约束。
- 配置：`.env` 设置 `IMAGE_PROMPT_ENHANCE_MAX_CHARS=3500`、`IMAGE_PROMPT_SUPER_AGENT_TIMEOUT_SECONDS=240`；后端重启 PID 2285643，health 200。
- 说明：更完整提示词使 super-agent 耗时上升到约 167s（此前 109s）；已把超时从 180s 提到 240s（前端 600s、后端生图 300s 内）。

## 2026-12-28 00:28 更新：去掉强制多标题与照搬，扩写回归克制

- 用户反馈“一堆标题、super-agent 扩写太多、有些完全照搬、是否又加约束”。定位：上一版强制“按参考图保留副标题/导语/落款/印章等完整文字层级”、长度目标 2000–2800，导致文案过度堆叠。
- 调整：文字只用用户明确提供的文案作为主标题逐字呈现；用户没要求时不自动添加副标题/导语/落款/角标/标语/印章/额外小字，不堆多套标题；参考图仅用于字体笔触/材质/排版气质与画面视觉风格，不照搬参考图原文字/口号/标题；参考图融合需再创作，不原样复制参考图画面；长度目标软化为约 1200–1800 字符（需要时可略长，Java maxChars 3500 不设低硬截断）；未新增任何硬性风格限制。本地党政风模板同步更新。

## 2026-12-28 00:33 更新：按用户要求去掉额外提示词

- 用户认为我们改了系统提示词且加了一堆规则，要求“把提示词都去掉”。已取消恢复旧自定义系统提示词的脚本；`IMAGE_PROMPT_ENHANCE_SYSTEM` 保持未设置。
- super-agent 任务提示词从 9 条规则精简为最小技术说明：只保留“根据候选模板/参考图/用户请求生成提示词 + 三轮出格式（PROMPT/TEMPLATES/REFERENCE_URLS）+ 已预检索不要调工具”。不再有风格/文字/字数/模板数量/参考图用途等规则。
- 本地党政风模板 `local-dangzheng:1` 的手写 prompt/description 清空，只保留标题、标签和用户 10 张参考图；检索仍排第 1（128.169）。
- 代码层仅保留技术限制：候选预取 10 条、解析最多 5 模板/5 参考图、local 参考图优先、Java maxChars 3500、超时 240s、固定返回格式解析；LLM 扩写仅失败/超时回退（内置默认系统提示词）。
- 2026-12-28 00:35 补充：super-agent 任务提示中 9 条要求已全部删除，仅保留候选模板 + 用户请求 + PROMPT/TEMPLATES/REFERENCE_URLS 输出格式（`grep 要求/1200/1800` 无结果）；`.env` 的 `IMAGE_PROMPT_ENHANCE_MAX_CHARS` 从 3500 调到 20000（不再有实际字数截断）；后端重启 PID 2336273，health 200。系统提示词仍未恢复（保持清空）。
- 2026-12-28 00:35 补充：用户指出“特意开党政风模板提示词是作弊”，已从同步脚本和提示词库彻底删除本地模板 `local-dangzheng:1` 及其 10 张本地参考图（本地资源目录移出后端到工单备份），库恢复为 1,199 条通用 gpt-image 模板 / 4 个来源；党政风请求检索不再有专属模板（当前前排为通用海报/人像模板）。

## 2026-12-28 00:42 更新：LLM 回退与候选/解析数量调整

- LLM 回退系统提示词：不再使用代码内置默认提示词；`IMAGE_PROMPT_ENHANCE_SYSTEM` 未设置时，回退 LLM 请求不再携带 system message（只发用户输入）。
- LLM 回退参数：`IMAGE_PROMPT_ENHANCE_TEMPERATURE=1.4`、`IMAGE_PROMPT_ENHANCE_THINKING=0`（关闭思考，temperature 生效）、`IMAGE_PROMPT_ENHANCE=1`、`IMAGE_PROMPT_ENHANCE_MAX_CHARS=20000`（不要求字数）。
- 数量：候选检索 10→5 条；Worker/Java 解析模板最多 3 条、参考图最多 3 张（formatCandidates 每候选展示 refs 前 3）。
- 单测已更新并通过 14 项；`mvn test-compile`/package 通过；后端重启（见 .env 生效日志）。
