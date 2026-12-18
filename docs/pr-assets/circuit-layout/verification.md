# Agentmaster 电路自动布局改进验证记录

- 背景：用户反馈 Agentmaster（DeepSeek v4.1 flash 1214）生成的冰箱电路布局不合格。排查确认布局并非模型指定，而是 `electronic/circuit_builder.js` 自动生成；原 `branchLayout` 将并联支路作为竖列横向排开，8 支路即宽 1360px，手机端 fit 缩放后极小且像“梳子”。
- 本次线上资源版本：`modules.js?v=20261216-30`（加载更新后的 `electronic/circuit_builder.js` 与 `agentmaster/agentmaster.js`）。
- 修改文件：
  - `electronic/circuit_builder.js`：重写 `branchLayout` 为“左右垂直电源/地轨 + 横向支路逐行排列 + 左侧电源 + 底部回流线 + 右下接地”的标准原理图布局；保持极性与导线端点规则不变，bounds 增加 orientation 标记。8 支路测试从 maxX=1360/maxY=544 改善为 maxX=672/maxY=1120（更适配手机竖屏）。
  - `agentmaster/agentmaster.js`：先补充过支路数量/顺序提示约束，随后按用户要求取消这些约束：build_circuit 现在同时支持结构化 spec 自动布局与 `format:"circuitjs"` 完整原始网表（模型自行决定坐标/朝向/导线/排版）；工具 schema 新增 `netlist` 字段并在 `circuit`/`format` 说明中明确两种用法；`buildCircuit` 对以 `$` 开头的原始 CircuitJS 网表自动识别为 circuitjs 格式。
  - `index.html`、`modules.js`：资源版本更新为 `20261216-30`。
  - 线上备份：`live-backup-20261217-circuit-layout/`。
- 兼容性：仅改动结构化 spec 的自动布局算法与提示文案；非 branch 电路仍走原有总线布局；`format:"circuitjs"` 原始网表路径不变。

## 20261216-34 通用电路混合布局与可用性修复

- 强制模型自绘原始网表的版本导致 Agentmaster 只输出代码、没有执行 build_circuit；已恢复结构化 circuit 工具路径（模型可稳定实际搭建电路），并移除拒绝结构化 spec 与全横向布局硬校验，提示词要求始终执行工具调用而不是在聊天里贴代码。
- 结构化自动布局新增通用分层布局：按网络 BFS 分层、barycenter 排序，元件按支路方向自动混用横向与竖向，按网络树干/支路正交布线；8 支路测试仍用垂直轨横向支路布局。实测 9 元件混合冰箱电路生成 3 个横向 + 6 个竖向元件，仿真运行正常（e.g. 376.9mA）。
- 原始 CircuitJS 网表（format:"circuitjs"）路径继续保留，作为进阶自绘布局选项。

## 20261217 v35：通用布局 DSL + 自检反馈（Agent harness）

- `circuit_builder.js` 结构化 spec 支持可选 `x`/`y`（16px 网格中心坐标）与 `orientation`（horizontal/vertical）；提供坐标时按模型布局放置元件并自动正交布线，检测元件重叠/端点重合并返回错误；未提供坐标则保留自动混合布局。
- `agentmaster.js` 系统提示与工具 schema 更新：说明坐标/朝向字段，并给出通用原理图规范（电源竖放左侧、地在下、支路对齐、横竖混用、留间距、正交走线）；`build_circuit` 与 `read_circuit` 返回布局自检指标（横/竖元件数量、画布宽高、元件重叠、导线数量），重叠/全横向/过狭长等布局问题进入 mustRepair 修复反馈。
- 线上实测显式坐标 6 元件电路：横向 2 + 竖向 4，仿真运行、6 个读数，无坏连接。

## 20261217 v36：布局检查改为非阻塞建议

- 修复 v35 中布局自检问题（重叠/全横向/画布比例）被并入 mustRepair 导致电路虽已搭好却报告“未通过校验”的问题：现在只有电学问题会阻止校验通过；布局检查保留在结果中作为“布局建议（非阻塞，可按需优化）”，模型仍可据此改坐标但不会因此判定失败。
- 提示词同步说明布局建议非阻塞、电学问题才必须修复。

## 20261217 v37：无冲突网格布线 + 仿真自动运行校验

- 修复复杂/密集电路“校验通过但仿真不运行/需手动点运行”的根因：旧干线布线在不同网络间共享导线端点或重叠导线，导致短路/导线环路；替换为 8px 网格布线器，禁止不同网络共享导线端点/重叠边，允许不同网络正交跨越，元件坐标与朝向仍由模型/自动布局决定。
- 电子实验室导入结果新增 `running` 状态；Agentmaster build_circuit 强制自动 run，并在仿真未运行时作为电学校验问题返回修复反馈，不再出现“显示搭好但运行不了”。
- 公网实测 34 元件/21 网络密集控制板（自动布局）与显式坐标电路：running=true，读数完整，无 JS 异常。

## 20261217 v38：去掉强制约束，布局路径交给 Agent 选择

- build_circuit 不再强制 `run:true`，恢复尊重 `run` 参数（默认运行）。
- 系统提示与工具 schema 去掉“Preferred/强制使用某一路径”的写法：结构化自动布局、结构化显式坐标布局、原始 CircuitJS 自绘网表并列可选；由 Agent 根据需求选择，想要完整控制布线时使用原始网表。
- 工具继续提供电学读数、运行状态与布局自检反馈；布局建议仍为非阻塞，仅电学/运行错误作为校验反馈。

## 20261217 v39：接入 CircuitJS 元件/芯片/模板库

- 生成 `electronic/war/circuitjs1/circuit-library.json`：从 CircuitJS 内置模板库解析 343 个模板、52 个分类、92 个原始网表元件标签与示例（含 555、运放、逻辑门/计数器、ADC/DAC、继电器、变压器、电机、滤波器等）。
- Agentmaster 新增 ui_action：`list_circuit_templates`（按 query/category 搜索模板）、`read_circuit_template`（读取模板网表，可直接用 build_circuit format:"circuitjs" 导入或改绘）、`circuit_components`（查看原始元件标签、计数与示例）。系统提示同步说明可突破 14 种结构化元件类型，使用 CircuitJS 全部元件/芯片与模板库；不强制路径。
- 公网确认 `circuit-library.json` 与模板文件可读取，agentmaster.js?v=... 包含新 actions，无语法错误。

## 20261217 v40：默认整洁干线布局 + 模板直传 + 布局/元件使用要求

- 自动布线从网格 BFS 升级为带冲突检测的干线/支路布线（优先长直线正交干线，冲突时尝试偏移通道，最后才回退网格兜底）；密集 34 元件控制板导线从 190 段短折线降到 102 段干线式布线，运行正常。
- build_circuit 支持直接传 template（如 template:"555square.txt"），从 CircuitJS 模板库读取并导入；提示词明确把清晰可读布局与合理使用真实芯片/IC/模板作为每次电路交付的默认要求，不再把美观当成可选模式。
- 保留结构化、显式坐标、原始网表/模板三条路径，不强制特定路径。

## 20261217 v41：修复电路会话后续指令被误判为知识问答卡死

- 现象：Agentmaster 电路会话里发送“再复杂一些”等短跟进句后卡在“正在运行…”。根因是短句被 `shouldRetrieveWorldKnowledge` 误判为知识问答，进入世界知识检索（默认 loader 文案“正在运行…”）且无超时。
- 修复：新增 `recentOperationContext` / `isContextualOperationFollowup`，在最近有电子实验室/电路/PCB/建模等操作上下文时，短跟进/调整指令继续走 Agent 工具流程并跳过世界知识检索；知识库检索限制 12 秒超时并改用明确 loader 文案“正在检索知识库…”。
- 线上确认 v41 生效，语法检查通过。

## 20261217 v42：把布局诊断交还模型，由其自主重排

- build_circuit / read_circuit 的布局自检新增：最大横向/纵向空白带（含起止坐标）、导线交叉数；保留画布尺寸、横竖元件数、重叠、导线段数。空白带 > 224px 作为非阻塞布局建议反馈给模型。
- 系统提示明确“模型自己拥有原理图布局”：紧凑对齐、无大面积空白/长跨线；构建后先看布局自检指标，必要时 read_circuit 检查当前网表再重排，不强加硬编码压缩或单一布局。
- 线上确认 modules.js?v=20261216-42 生效。

## 20261217 v43：定位“修了又回到旧问题”的根因（旧版 agentmaster.js 缓存）

- 根因：`index.html` 中 `agentmaster/agentmaster.js?v=20261208-04` 的缓存参数自 12 月 8 日以来从未更新；后续所有 Agentmaster 修复（v41 后续对话识别、v42 布局诊断）都只更新了文件内容和 modules.js 版本，浏览器/WebView 仍加载旧版 agentmaster.js，因此表现为“A bug → B bug → 又回到 A bug”。
- 修复：`index.html` 增加单一 `window.CIPHERTOOL_ASSET_VERSION` 常量，modules.js 与 agentmaster.js 统一通过该版本号动态加载，资源版本升级不会再遗漏 agentmaster 缓存参数；公网实测页面加载 `modules.js?v=20261216-43` 与 `agentmaster.js?v=20261216-43`，无 JS 异常。
- 同时从根上收紧第二轮卡死链路：世界知识检索不再把任意短中文句当作知识问答（只对明确知识/提问意图触发），操作上下文跟进继续走 Agent 工具流程；主模型请求加 120 秒超时（AbortController），超时清 loading 并报错。

## 20261217 v44：参考 Harness/Agent loop 修复“两轮失败就摆烂”

- 根因：Agentmaster 工具循环只有 MAX_TOOL_STEPS=2；模型遇到两个可修复问题（LED color “green” 被当成非法数值；显式坐标重叠 R1/D1 被硬报错）后就用完步数，被强制进入最终总结并输出“未能成功搭好电路”，画布停留在旧的 LRC 电路。
- 修复：
  - 采纳 DSH/pi 式 agent loop：工具在所有步骤可用（不再用正则拦截工具/强制知识检索），模型自主决定调用；工具步数 2→10，修复轮继续实际调用工具直到成功，不再两轮就总结失败；每个模型请求 120 秒 AbortController 超时并清理 loading；统一资源版本避免旧代码缓存。
  - 工具层自动修复可修复输入：LED 支持 color（red/green/blue/yellow/white/orange/purple/pink/cyan/default，忽略非数值 value）；结构化坐标碰撞自动将冲突元件挪到附近空闲网格并写入 warnings，不再直接报错。
- 公网验证 v44：页面加载 modules.js?v=20261216-44 与 agentmaster.js?v=20261216-44；LED value:"green" + R1/D1 坐标重叠的电路成功构建并运行（3 元件、3 读数、running=true、无 JS 错误，warnings 显示已自动调整 R1）。

## 20261217 v45：真正的 agent loop（工具结果后继续下一轮）

- 根因：循环在任意一次工具调用成功（mustRepair=false）后就 `break` 并结束本轮，导致模型调用只读工具（circuit_components/list_circuit_templates）后直接停住，出现“第一轮就停了”；这不符合 DSH/pi 的回合语义。
- 修复：工具结果后一律回填上下文并进入下一步模型请求，直到模型不再调用工具或达到 10 个工具步；只有校验失败时才持续修复，不再两轮/一次工具就结束。
- 工具库查询改为按关键词分词匹配并同时返回相关模板（如 relay switch thermistor 会返回 relator/switch 标签与模板；opamp comparator 返回 opamp 模板），避免模型查不到东西后停住。
- 公网 E2E mock 测试（Playwright 拦截 /api/chat/completions）：第一轮调用 circuit_components、第二轮调用 build_circuit、第三轮返回最终答复；实际发生 3 次模型请求，电路成功搭建运行（3 元件/3 读数，LED green + 坐标重叠自动处理），无 JS 错误。

## 20261217 v46：防止模型只查模板不搭建（ACT NOW 引导）

- 现象：v45 loop 已能连续多轮，但模型连续查元件库/模板/读模板后仍在推理，用户看不到实际搭建。
- 修复：continuous discovery 计数（list_circuit_templates/read_circuit_template/circuit_components/read_circuit 等只读查询）连续 2 步后由 harness 注入“ACT NOW：停止只查资料，立即 build_circuit 真正搭建再迭代”；模板内容展示截断为前 4000 字符（直接 template 导入完整模板）；提示词要求最多 1-2 次查询后立刻搭建。
- 亲自 E2E 测试（Playwright 真实页面 + mock /api/chat/completions 5 步流：circuit_components → list_circuit_templates → read_circuit_template → build_circuit → final）：第 3 次请求前已注入 ACT NOW（steeringCount=3），第 4 步调用 build_circuit，最终页面出现“已搭建「v46 steering test」3 元件/3 网络、仿真已运行”，无 JS 错误；验证了不只是继续 loop，还能收敛到实际搭建。

## 20261217 v47：模型只打印大段代码时自动提取并执行

- 现象：模型有时不调用 build_circuit，而是在回复里输出整段 CircuitJS 代码（Markdown 代码块/`<circuitjs>` 等），导致“电路面板动都不动”。
- 修复：extractInlineActions 新增代码块兜底解析：fenced ```circuitjs / ```netlist 或任何看起来像 `$ 1 ...` CircuitJS 网表的代码块，以及 `<circuitjs>/<circuit_netlist>/<netlist>` 块、包含 components 数组的 JSON 块，都会自动转成 ui_action build_circuit 并执行；提示词同步明确不要只打印代码。
- 亲自 E2E 测试（Playwright 真实 v47 页面 + mock 模型流）：模型第一轮只返回 fenced ```circuitjs 网表（不调用工具），harness 自动提取并调用 build_circuit，页面 history 看到 LED 电路“仿真已运行”，第二轮给出最终说明；无 JS 错误。

## 20261217 v48：circuit_preview ASCII 空间预览 + 去掉强制轮数引导

- 用户问“agent/模型看不到电路长什么样吗”：确认此前模型只能读网表/读数/布局指标，看不到渲染画布；新增 ui_action `circuit_preview`，把当前 CircuitJS 网表渲染成 78×30 ASCII 空间图（导线、元件符号/位置、空白区域、画布尺寸、图例），同时返回布局自检；提示词明确画布图像不可见，布局问题时可调用 circuit_preview 查看空间结构再重排。
- 去掉 v46 的 ACT NOW 强制注入和“最多 1-2 次查询”提示，改为模型按需查询、自主决定何时 build_circuit/预览/再迭代；MAX_TOOL_STEPS=10 仅作安全上限，不再强制轮数。
- E2E 验证（真实 v48 页面 + mock 3 步流 build_circuit → circuit_preview → final）：history 出现 ASCII 电路预览、布局自检、元件位置，最终完成；无 JS 错误。

## 20261217 v49：流式推理死循环看门狗

- 现象：模型在复杂请求下长时间输出 reasoning，界面停在“正在推理…”，只依赖 fetch AbortController 在部分 WebView 流式 body 上不足以终止读取。
- 修复：readStream 增加读取级超时 watchdog（Promise.race reader.read 与超时计时；超时 reader.cancel + 抛“模型响应超时”），与 runSend 的 AbortController 双重兜底；默认 120 秒，可用 window.AGENTMASTER_REQUEST_TIMEOUT_MS 测试覆盖；超时后清 loading、显示 [Timeout] 错误。
- E2E 验证（真实 v49 页面 + 受控无限 reasoning 流，测试超时设 1.5s）：约 1.85s 时自动取消，history 出现 “[Timeout] 模型请求超时或中断，请稍后重试。”，.agent-loading 消失，无 JS 错误。

## 20261217 v50：默认请求超时 120s → 30s

- 用户反馈 120 秒太久；默认模型请求/流读取超时降为 30 秒（仍可用 window.AGENTMASTER_REQUEST_TIMEOUT_MS 覆盖用于测试/调试），超时即取消 reader、清 loading、显示 Timeout；公网确认 v50 agentmaster.js 加载且默认值为 30000。

## 20261217 v51：不取消活跃生成，仅空闲超时；简化电路提示并参考同行 agent 案例

- 用户指出“取消请求干嘛/我要 agent 搭好的电路”：改为空闲超时（idle watchdog）——模型只要持续流式输出（如 reasoning），30s 空闲计时会随每个 chunk 重置，不会取消活跃请求；仅连续 30s 无数据才 reader.cancel 并提示 Timeout。
- 调研同行：AnalogCoder（arXiv 2405.14918，AAAI 2025）用训练-free Python 电路代码 + 模拟反馈 + 可复用子电路工具库；AnalogAgent（arXiv 2603.23910）用多智能体 + 自进化记忆沉淀执行反馈；共性是用结构化电路/代码 + 仿真反馈闭环，而不是模型在长上下文里反复浏览模板/长时间抽象规划。
- 提示词调整：普通电路请求直接用结构化 build_circuit 尽快搭完整可运行电路，再按读数/布局反馈迭代；仅特定芯片/模板需求才查模板库；不要过度工程设计工业级系统或长时间抽象规划；保留 circuit_preview/layout/Template 工具能力但不推着模型反复浏览。
- 亲自 E2E（真实 v51 页面 + 受控流，测试 idle=1s）：持续 chunk 2.6s 的活跃流正常完成、未被取消；只发开头后卡住的流在 1.045s 超时，loading 清除并显示 Timeout；无 JS 错误。

## 20261217 v52：减少不必要工具轮次提示

- 提示词补充：build_circuit 已返回读数与布局自检，成功搭建后直接答复；除非异常/用户要求检查，不额外调用 read_circuit/circuit_preview/模板查询；独立动作尽量同轮批量。轮数由模型自然决定，MAX_TOOL_STEPS=10 仅为安全上限。

## 20261217 v53：空白间距自动压缩（原始网表/模板/结构化通用）

- 新增 circuit_builder.compactNetlist：把所有坐标按统一的 piecewise 映射重排，压缩超过 192px 且不属于元件本体的空白带（导线跨度同时缩短），保留元件自身跨度与所有连接关系；o/h/38/&/? 等非坐标行跳过。electronic_lab 对 raw/template/structured 网表导入前自动应用，bounds 同步更新。
- 公网实测 v53：超大空白原始网表从 maxX=900 压到 356，running=true/3 读数/LED 存在；555square 模板压缩后 running=true/6 读数；结构化 LED 电路 running=true/3 读数；无 JS 错误。

## 20261217 v54：精选标准电路块库 circuit_blocks + build_circuit block

- circuit-library.json 新增 13 个标准电路块：结构化 recipe（LED 指示、三路 LED 阵列、RC 低通/高通、电阻分压、惠斯通电桥）+ CircuitJS 官方模板（555 无稳态/单稳态、运放基础、全波整流、Buck、继电器、NPN）。
- Agentmaster 新增 ui_action `circuit_blocks`（query 过滤，返回 id/名称/类型/文件/描述）；build_circuit 支持 `block:"<id>"` 直接搭建标准块（结构化 recipe 走自动布局，模板走 raw 导入）。
- 验证：6 个结构化 recipe 均通过 circuit_builder.build；公网 E2E mock 3 步流（circuit_blocks 555 → build_circuit block 555_astable → final）：返回 3 次模型请求，列出 555_astable，页面成功搭建 555 模板并仿真运行，无 JS 错误（v54）。

## 20261218 v54+：golden E2E 回归测试套件（7/7 通过）

- 新增 frontendciphertool/agentmaster/tests/e2e-agentmaster.mjs（真实公网页面 + Playwright + 受控 SSE 模型流）。测试覆盖：版本化资源加载；标准块 loop（circuit_blocks → build_circuit block → circuit_preview → final）；第二轮跟进（再复杂一点）继续走工具并搭建新块；fenced JSON 自动执行 build_circuit；raw 空白压缩（maxX 900→356）与 LED green/坐标重叠自动修复；idle watchdog（活跃流 2s 内不受 800ms 空闲阈值影响、卡死流超时）；555 模板压缩后仍 running。
- 运行结果：7/7 PASS，退出码 0（2026-12-18 05:12 HKT）。

## 20261218 v55：精简电路提示词，降低长思维链和重复验证

- 提示词重写为精简行动导向：普通请求直接 build_circuit；标准电路用 circuit_blocks + build_circuit block；成功后直接回答，不额外 read_circuit/circuit_preview/验证，除非用户问布局或结果有错；明确要求避免长内部 deliberation/长思维链与重复验证循环。
- 调研开源/案例：AnalogCoder (laiyao1/AnalogCoder) / AnalogCoder-Pro (laiyao1/AnalogCoderPro) 结构化电路代码+仿真反馈+子电路库+多模态优化；EEschematic (eelab-dev/EEschematic) 多模态 LLM+Visual CoT 迭代原理图；SPICEPilot (ACADLab/SPICEPilot) PySpice 生成/校验/benchmark；SPICESurfing (fwilson12/SPICESurfing) 多 agent(生成/优化/知识沉淀)+ngspice+自进化记忆；aispice (danieltyukov/aispice) 以元件/网络读改电路、仿真、规格检查、渲染；microcap-mcp 提供 MCP 工具化电路搭建/仿真。共性：结构化电路表示+客观仿真/渲染反馈+可复用块库，不靠长 CoT 猜坐标。

## 20261218 v56：快速模式提示 + 思考面板完成后自动收起

- System prompt 顶部增加 fast/concise 指令：简单电路少规划、一次 build_circuit（或 circuit_blocks block）后直接回答，避免长链思考与重复验证。
- 流式思考面板在回答完成后自动收起（默认折叠），减少大段思维链占据聊天区域。

## 20261218 v57/v58：逐元件流式搭建 + 隐藏思维链 + 折叠工具输出

- v57：structured build_circuit 支持 progressive 选项（Agentmaster 默认开启）：先按组件顺序把部分电路逐帧导入 CircuitJS（每帧 110ms 可调），最后再导入完整电路并启动仿真，形成“元器件一个一个搭起来”的视觉效果。E2E 实测 led_array_3 动画期间 CircuitJS 元素数 6→10→13→13，最终 7 元件/running=true/7 读数，无 JS 错误。
- v57：隐藏 `.agent-thinking` 思维链面板（CSS `display:none !important`）；加载文案改为“正在生成…/正在处理结果…/正在整理回答…”。
- v58：工具结果改为默认折叠的 `<details>`（摘要一行，点击展开），不再把整段读数/网表/代码直接铺在聊天区；保留 textContent 可测试/可展开查看。E2E：build_circuit block led_array_3 后工具结果折叠（toolOpen=false），history 仍包含构建结果，最终完成；无 JS 错误。

## 20261218 v59：推理档位控制（默认关闭思维链）

- 查证 DeepSeek API 文档（https://api-docs.deepseek.com/api/create-chat-completion）：`thinking` 对象 + `reasoning_effort`（none/low/high/max）控制思维链；缺省时 thinking enabled 且默认 effort=high（不是 max）。此前 Agentmaster 未传这些字段，后端 ChatCompletionRequest DTO 也不接收，所以线上实际是默认 high。
- 后端：ChatCompletionRequest 增加 `thinking` (Map) 与 `@JSONField(name="reasoning_effort") reasoningEffort`；离线 Maven 使用 /tmp/m2repo 构建成功，target/ciphertool-backend-1.0.0.jar 已更新（需重启 ciphertool.service 生效；当前 wxbot 无权限重启 systemd，待管理员/用户重启）。
- 前端 Agentmaster：payload 默认发送 `thinking:{type:"disabled"}`、`reasoning_effort:"none"`（可用 localStorage/window `AGENTMASTER_REASONING_EFFORT` 设置 off/none/low/high/max），也已加入知识图谱回答请求；公网 mock 验证 v59 请求体确实携带这两个字段。

## 20261218 v60/v61：修复重复搭建观感 + 重复 build 去重

- v60：恢复 `.agent-thinking { display: none !important; }`（v57 的隐藏规则在提交时丢失），并同步 agentmaster.css?v=20261216-60，公网确认 CSS 隐藏生效。
- v61：渐进动画改为使用**最终网表的元件行**按最终坐标逐帧导入（不再用部分 spec 重新 auto-layout，避免每帧位置跳动像“重新搭建五次”），每帧 80ms；最后导入完整网表启动仿真。实测 led_array_3 帧间 CircuitJS 元素数 2→3→5→6 递增，最终 running=true/7 读数。
- v61：Agentmaster build_circuit 增加 60 秒内相同 build 签名缓存；重复调用同一 build 直接返回“当前电路已是最新搭建结果，已跳过重复搭建”，不再重复清空/重绘。

## 20261218 v62：恢复思维链显示，默认推理档位 high

- 用户要求把思维链重新加上：移除 `.agent-thinking` 的 display:none，恢复思考面板显示；取消回答完成时自动收起（保留用户展开状态）。
- getAgentReasoningPayload 默认改为 `thinking:{type:"enabled"}, reasoning_effort:"high"`（可用 localStorage/window `AGENTMASTER_REASONING_EFFORT` 设为 off/none/low/high/max）；因当前后端尚未重启，运行中的旧后端仍按 DeepSeek 默认 high 执行，行为一致。
- 公网校验 v62：CSS 不再隐藏 .agent-thinking，agentmaster.js 含默认 high 与 enabled，且已去掉自动收起。

## 20261218 v63：推理档位默认 max

- getAgentReasoningPayload 默认改为 `thinking:{type:"enabled"}, reasoning_effort:"max"`（可被 localStorage/window `AGENTMASTER_REASONING_EFFORT` 覆盖）。公网 mock 验证 v63 请求体确实携带 max。
- 注意：当前 ciphertool.service 仍运行 Dec 14 的旧进程（未重启，旧 DTO 不接收该字段），需要管理员执行 `sudo systemctl restart ciphertool` 后 max 才会真正生效；jar 已于 05:42 重建包含 thinking/reasoning_effort 字段。

## 20261218 v64：布局归一化 + 单次构建工程约束 + 流式移动调整

- 布局空白根因与修复：原始网表和显式坐标网表只压缩 >192px 空白带、不把 minX/minY 归零，因此顶部/左侧留大块空白。compactNetlist 现在统一把整张网表锚定到 (64,64)，默认最大空白带收紧到 112px（所有 build/raw/template 路径生效）；branchLayout 首行 y 由 176 降到 144。实测原 raw 网表（坐标 64..900 / y 96..1132）压缩后 bounds minX=64,minY=64,maxX=276,maxY=272。
- 单次构建工程约束：Agentmaster 每个用户请求成功 build_circuit（电气校验通过）后设置 turnBuildLock，同一请求内再次 build_circuit 直接返回“本轮已成功搭建完成，不会重复 build_circuit”，不再清空重画；只有首次构建校验失败时才允许修正重试。
- 流式移动调整：新增 ui_action `adjust_circuit_layout`；`electronicLabAdjustCircuitLayout` 读取当前网表→compactNetlist(112/margin64)→逐帧插值坐标（6帧×70ms）流式移动到新位置→最终导入并运行，不重建电路。若第二次调用 build_circuit 且元件拓扑相同仅坐标变化，也自动走该移动动画。
- 提示词：明确 build_circuit 只调用一次，成功后直接回答；布局微调使用 adjust_circuit_layout 一次。PR 描述同步。

## 20261218 v65：第二次 build 自动转为流式布局移动（不重建）

- 同一用户请求首次 build_circuit 电气校验通过后，若模型再次调用 build_circuit：不再执行搭建，而是自动转调 electronicLabAdjustCircuitLayout，流式移动/收紧现有电路（compact 后坐标已紧凑时返回“已紧凑，无需重复搭建”）；消息明确“第二次请求已转为流式布局移动调整（未重复搭建）”。
- E2E mock：build_circuit block led_array_3 两次 → 第 2 次 converted=true，调用数 3（build→convert→final），无 JS 错误；首次实际搭建只执行一次（tool summary 中“已搭建「三路”仅一条记录）。

## 20261218 v66：修复 max 推理下 30 秒超时

- 截图报错 [Timeout] 模型请求超时（30 秒）来自前端 fetch 头部等待计时（requestTimer=30000ms），不是上游失败；reasoning_effort=max 时首包可能超过 30s。
- 将默认请求/流空闲超时提高到 180 秒（与后端 5 分钟 emitter 上限匹配前留余量），仍支持 window.AGENTMASTER_REQUEST_TIMEOUT_MS / AGENTMASTER_IDLE_TIMEOUT_MS 覆盖；活跃流仍按 idle-only 重置计时，不取消持续输出。golden idle 测试依赖覆盖 800ms，逻辑不变。
- PR 描述同步 v66。

## 20261218 v67：第二轮卡死根因修复（后端连接复用）+ 前端取消自动超时递增

- 现象：第二轮“继续调整”前端完全无流式数据，30s/180s 等超时只是表象。用服务器上游 API 直接重放第二轮实际请求体（system+tools+history，thinking enabled/reasoning_effort max），首包 reasoning_content 0.39s 返回，说明不是 DeepSeek 或 max 推理本身。
- 根因修复：ChatProxyServiceImpl 原使用共享 `HttpClient.newHttpClient()`（默认 HTTP/2）复用连接，第二轮请求可能卡在失效/复用异常的上游连接等待响应头；改为每次请求新建独立 HttpClient（强制 HTTP/1.1，connectTimeout 15s，请求头超时 120s），避免复用；已离线重建 jar 并重启 ciphertool（新 PID 2503119，Active since 2026-12-18 21:29:36），健康检查 OK。
- 前端 v67：取消默认 30s→180s 这类自动超时递增（默认不再自动 abort，交给后端/上游超时与用户刷新；保留 AGENTMASTER_REQUEST_TIMEOUT_MS/IDLE 覆盖用于测试）；加载文案增加“正在生成… Ns”秒数进度，避免看起来动都不动。golden E2E idle 测试使用自定义 800ms 覆盖，逻辑保持。
- PR 描述同步 v67。

## 20261218 v68：修复“正在生成… Ns”闪烁

- 原因：流式 reasoning/content 每来一个 chunk 都会调用 setLoadingLabel('正在生成…')，把带秒数的文案覆盖回无秒数，下一 tick 又写回秒数，视觉上一闪一闪。
- 修复：setLoadingLabel 统一按 activeProgressStart 计算秒数（仅文案变化时才写 DOM），所有流式 chunk 触发的“正在生成…”都会保持“正在生成… Ns”；进度计时器同样复用该格式化。流式 mock 实测标签依次显示 正在生成…→…1s→…2s，同一秒内不再闪回无秒数，无 JS 错误。

## 20261218 v69：按元件列均匀重排 + 调整动作真正流式移动

- 用户截图问题：模型调用 adjust_circuit_layout 却收到“电路布局已经紧凑”，因为旧 compactNetlist 以所有坐标（含导线中间拐点）计间距，导线拐点密集时无法压缩，且 adjust 阈值 112 > build 96。现已重写：
  - compactNetlist 改为以“元件坐标”为骨架收紧间距（导线中间坐标按比例映射），不再被导线拐点阻塞空白压缩；全新布局默认 uniformGap=96（元件列/行统一 96px 间距），顶部/左侧锚定 64px。
  - adjust_circuit_layout 固定使用 uniformGap=64 重排，必定改变现有布局（除非已是 64 均匀间距），并走坐标插值 6 帧×70ms 流式移动动画；Agentmaster 工具动作会真实移动，不再由旧阈值误判“已紧凑”。
- 实测：结构化 LED 阵列 build 后调用 adjust：changed=true、finalChanged=true、观察到 4 个中间移动帧、running=true、无 JS 错误；555square 模板 uniform96 后仍 running 且 6 readings。PR 描述同步。

## 20261218 v70：根源修复——原始网表自动转为标准结构化布局

- 根因复盘：此前 Agentmaster 经常让模型直接输出 CircuitJS 原始网表（含手写坐标与长距离导线），后续的 compact/uniform 只是在原拓扑上压缩坐标，无法把“两根竖向长轨+稀疏元件”的拓扑改为标准原理图；模型本身无视觉，仅靠文本/ASCII，无法可靠判定美观。这是布局反复丑的根源。
- 根治方向：布局不再交给模型手写坐标。新增 circuit_builder.rawToSpec：解析 CircuitJS 网表（受支持两端元件 r/c/l/i/d/162/v，支持任意 wire/ground 连通与网络提取、保留阻容值/源波形频率幅度/LED颜色/极性），转为 structured spec，然后由标准布局引擎（信号从左到右、电源/地分离、元件列统一间距、正交布线）自动排版。electronicLabBuildCircuit 的 circuitjs/raw 分支优先尝试转换；转换成功则走标准结构化布局并加 warning“原始网表已自动转换为标准结构化布局”，失败（含多脚芯片/晶体管等）才回退原网表压缩。adjust_circuit_layout 也会先尝试把当前 raw 网表转为标准布局重排。
- 实测：原始手写坐标 RC+LED 网表转换后生成标准结构化网表（15 行、元件列整齐、running=true、5 components），555square（含 165 芯片，不受支持）正常回退原模板并 running/6 readings；无 JS 错误。PR 描述同步。

## 20261218 v71：模型真正看到电路画布（视觉反馈闭环）

- 根因补齐：Agentmaster 之前完全看不到画布。DeepSeek API 文档确认 deepseek-flash 支持 image_url 视觉输入（/guides/vision）；现已实现：electronicLabCaptureCircuitImage 抓取 CircuitJS 最大画布（缩放到 maxSide 640，JPEG 0.82）；Agentmaster 在 build_circuit / adjust_circuit_layout 工具结果的下一条模型消息，以及电路相关用户追问消息中附带该截图（detail:low）。模型可据此检查空白/拥挤/对齐/走线，并最多再调用一次 adjust_circuit_layout。
- 约束：每轮用户请求最多 1 次 build（成功后锁定，第二次 build 自动转 adjust）+ 最多 1 次 adjust（新增 turnAdjustState），避免无限轮次。
- 实测：Playwright 拦截 Agentmaster 请求体，第 2 步包含 image_url（data:image/jpeg;base64，269×640，约 13.7KB，request body 38KB）；截图经服务器真实 DeepSeek API 以图片+tools+thinking 流式请求验证可接受并正常输出（reasoning_content 立即流式）。前端无 JS 错误。
- 仍需扩展：多脚器件（opamp/555/NPN/逻辑芯片）结构化布局或标准模板支持；当前仅对支持的两端元件 raw 做标准布局转换，其余回退原模板/压缩。

## Before / After

同一 8 支路冰箱温控测试电路（15 个以上元件，单 12V 电源），同一 390×844 手机视口，由线上 electronicLabBuildCircuit 渲染：

- Before：8 条竖列支路横向铺开，bounds 1360×544，手机端 fit 缩放后元件和文字极小。
- After：左右垂直电源/地轨，8 条横向支路从上到下排列，bounds 672×1120，手机端可读性明显提升。

对比图：`before-after-circuit-layout.jpg`（左 Before / 右 After）。

## 后续（20261216-31）

用户要求去掉提示词/工具链约束：已移除“单支路 ≤5 / 并联 ≤12 / 垂直导轨布局”等提示约束；build_circuit 现在可直接接收完整 CircuitJS 原始网表（format:"circuitjs"，value 或 netlist），不再强制自动布局，模型可自行控制坐标、导线、朝向与间距。20261216-32 把原始网表设为首选路径；20261216-33 进一步强制自绘布局：从 Agentmaster 的 build_circuit 工具 schema 中移除结构化 circuit 字段，format 仅允许 circuitjs，buildCircuit 拒绝结构化 components（除非显式 autoLayout）；系统提示要求模型自己编写完整 CircuitJS 网表，并按支路方向混用竖向/横向元件、不要全部横向排列；auditCircuitResult 对复杂网表全横向布局返回布局问题。

## 自动化验证

- Node 调用 `PzmaCircuitBuilder.build`：8 支路测试 `ok=true`、组件 21、网络 14；新布局 bounds `{maxX:672, maxY:1120, orientation:'vertical-rails'}`。
- Playwright 公网 390×844 手机视口调用 `window.electronicLabBuildCircuit(spec,{run:true})`：`ok=true`、21 个元件读数、无 JS 异常；截图见对比图。
- 公网确认 `agentmaster/agentmaster.js?v=20261216-30` 中已包含新的布局约束提示；`modules.js?v=20261216-30` 生效。
