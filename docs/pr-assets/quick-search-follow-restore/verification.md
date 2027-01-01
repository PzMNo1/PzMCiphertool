# 快速回答：检索广度/并行网页读取、THOUGHT STREAM 自动跟随、切会话恢复 — 验证记录

日期：2027-01-02；线上资源版本 `20270101-06` → `20270101-07`。无新增视觉样式（沿用前面章节 Before/After 证据）；本轮修复行为与执行链路。

## 1. 搜索来源上限 10 → 单查询 30 / 合并最多 50

- 先核对：DSH 0.4.0-rc.1 的 chat preset 默认 `web_search` 只有 `searchMaxQueries=10`、`searchMaxResults=10`，所以站点之前跟 DSH 默认，单次最多 10 个来源。DeepSeek 网页版用的是另一套内部检索（可返回 30–50+ 来源），不是这三个工具的默认值。
- 修改（`frontendciphertool/model/ToolRegistry.js`，仅 web_search）：
  - 每条查询的 DeepSeek Search 请求 `count` 10 → 30；
  - 多查询合并后的来源上限 10 → 50（多查询仍并发，结果按 DSH 规则轮转合并、URL 去重）；
  - `web_search` 的模型可见结果上限 `maxOutputChars` 20,000 → 96,000，避免 30–50 条来源被运行时截断；结果格式（Sources 列表、summary 800 字、截断提示、引用指令）保持 DSH 对齐。
- 验证（浏览器内 Playwright，mock DeepSeek Search 返回 30 条/查询）：一次 3 查询调用 → 3 次 provider 请求各 `count=30`，结果 50 条 `- [title](url)` 来源行、总长 35,365 字符，含 `Showing the first 50 sources` 提示；`maxOutputChars=96000`。后端 `/api/crawler/deepseek/search` 实际 `count=30` 测试返回 30/30（0.61s，DeepSeek API 上限 50）。

## 2. 并行读取多篇网页

- `frontendciphertool/model/ToolRegistry.js`：`requestSlots.fetch.max` 8 → 16（保留并发保护）；搜索槽位保持 16。
- `frontendciphertool/model/agent/AgentProfiles.js` 快速回答提示词追加：
  - 多个查询变体放进同一个 `web_search.queries`；
  - 需要读多篇来源全文时，在同一轮并行发出多个 `web_fetch`（建议 4–8 个 URL），不要逐篇串行。
- 运行时原本支持同一轮多个工具调用并发执行（`DeepSeekClient.executeToolCallsWithLimit`，快速回答 tool batch 并发上限 40）；本轮把抓取并发槽从 8 提到 16，并让模型知道可以同轮并行调用。
- 验证：工具级 12 个 `web_fetch` 并发（mock provider 每次 250ms 延迟）总耗时 251ms、12/12 成功；提示词内容断言通过；`fetchSlots=16`、`searchSlots=16`。

### 并发上限为什么保留

上限限制的是“同时打到 DeepSeek 检索/抓取接口的飞行请求数”，不是允许看到的来源数。完全去掉会让几十个页面抓取同时冲击上游与后端连接：更容易触发上游 429/超时、拖慢每个页面、失败重试，模型还可能看到不完整结果。现在搜索结果最多 50 个来源、单轮可并行 16 个网页抓取，已覆盖用户要的“看十几个网页”；上限保留的是可靠性，不是限制来源广度。

## 3. THOUGHT STREAM 自动跟随

- 根因：每次 flush 在内容已经变大后才计算 `scrollHeight - scrollTop - clientHeight < 64`，新增内容超过 64px 后就被误判为“用户已上翻”，从此不再自动贴底；而且 100ms 节流后的最后一批增量可能没有再次滚动。
- 修改（`frontendciphertool/model/ChatUI.js`）：
  - `bindThoughtRefs` 为 `.agent-thought-body` 绑定 scroll 监听，维护 `panel._thoughtAutoFollow`（程序化滚动通过 `_thoughtScrollTop` 识别并忽略；用户滚动才改变跟随状态）；
  - `flushAgentThoughts` 在跟随状态下最多每 100ms 贴底一次，节流跳过时补一个尾随定时滚动，保证最后一批内容也到底。
- 验证：4 段大文本（每段约 6,000 字，间隔 60ms）后等 300ms：修复前底部距离 1314px（未贴底）；修复后距离 0。用户 scrollTop 置 0 后继续追加不拉回（stayedUp=true）；滚回底部后恢复跟随（距离 0）；随后 5 次小增量全部保持距离 0；无页面异常。

## 4. 切换聊天再返回：AGENT RUN / THOUGHT STREAM 面板恢复

- 根因：本页进行中的 run 持有自己的 live DOM（AGENT RUN、THOUGHT STREAM、正文实时都在其中）。切走再回来时 `loadChat` 用历史快照重建了新 DOM，而 AgentJobClient 对 live 记录不再重复 attach；新建 DOM 没有面板（背景任务的历史消息在运行中没有持久化 agent_run 快照）。
- 修改（`frontendciphertool/model/main.js`）：`loadChat` 对 `status=running` 的消息，如果 `getActiveRun(chatId, messageId)` 的 live 容器仍有 DOM 元素且未连接，直接把它 `replaceWith` 回原位；否则沿用原 `bindActiveRunContainer` 路径。
- 验证（Playwright mock）：
  - 快速回答页内运行：切到另一会话再切回，THOUGHT STREAM 仍在（rows 1→2，text 29→51→71 持续增长，panel=true）。
  - 深度研究后台任务（mock `/api/agent-jobs`）：AGENT RUN + THOUGHT STREAM 切回后仍在（rows 4→7，text 80→140 持续增长，panel=true/thought=true）。
  - 两种场景均无页面异常。
- 运行中任务完成后再切换仍按历史 `agent_run`（含 thought_trace）恢复，本次改动只覆盖仍在本页活跃的 run。

## 5. 回归与性能

- `quick_chat_evidence.py after`（桌面快速回答 E2E）：通过（1 THOUGHT 面板、2 行、0 工具卡、最终答案正确；无新增错误）。
- 组合流式性能（移动 390×844 DPR2 + CPU 4×，主正文 + THOUGHT STREAM 12s）：正文平均 2.01ms、THOUGHT 平均 1.55ms、长任务 2 次 / 109ms（最长 57ms），帧间隔 P50 19.7ms / P95 35ms（与 20270101-06 基线同量级，无回退）。
- 语法：`node --check` 通过（ChatUI / ToolRegistry / AgentProfiles / main）。
- 本地 8081 与公网 www.paomian233.com 均验证资源版本 `20270101-07` 及上述标记。

## 6. 快速回答与 DSH chat preset 的剩余差异（如实记录）

按 DSH 0.4.0-rc.1 的 `dsh-web-app/presets/chat.patch.yml` 对比：工具层（web_search/web_fetch 的名字、参数 schema、结果格式、10 查询/800 字摘要、60s/30s 超时）和网页工具提醒已对齐；但并非“除 UI 外完全相同”：

- 系统提示词：DSH chat 只发 persona 一句（`complete: true`），站点发站点身份 + 两条网页工具提醒；本轮还加了并行引导（站点宽于 DSH）。
- 来源数：DSH chat 默认 10 个来源/轮；站点已按 DeepSeek 网页版效果提高到 30–50（有意偏离 DSH 默认）。
- 历史/上下文：站点只回放用户与助手最终文本（最近 6 条完整、更早截断为 1500 字，另有本地规则压缩 AgentContextManager）；DSH 保留完整工具调用/工具结果/推理内容/提醒历史，用 LLM 摘要 compaction。
- 请求与参数：站点走 OpenAI 兼容 `/chat/completions`（temperature 0.7/0.2、top_p 0.95、max_tokens 32768、不显式传 reasoning_effort）；DSH 走 DeepSeek Messages API，默认 reasoningEffort=high、maxTokens=256000，并回传历史 reasoning。
- 工具循环：站点快速回答 `maxAgentIterations=6`（耗尽时另有强制收尾提示）；DSH agent loop 无这个 6 轮上限（依赖 compaction）。web_fetch 单次上限站点 96,000 字符（后端 fetch 48,000），DSH 为 200,000。
- 最近提醒：站点使用 DeepSeek API 原生 `latest_reminder` 角色放在用户消息前（地点“香港”）；DSH 用 `<system-reminder>` user 消息放在用户消息后（地点为空、语言随 Host）。

本轮没有擅自把身份/提示词改成 DSH 官方 persona，也没有改历史压缩架构；这些如果要做属于另一个改动。
