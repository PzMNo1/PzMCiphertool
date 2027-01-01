# 流式渲染 / 工具调用归属 / AGENT RUN 恢复 — 验证记录

日期：2027-01-01；视口：1440×950，深色主题；修复前资源版本 `20270101-03`，修复后 `20270101-04`。
模型、路由、搜索与后台任务响应在浏览器网络层固定 mock；页面代码与 DOM 为真实版本。

## 1. 流式渲染

- 原实现：`ChatUI.updateContent(streaming=true)` 使用 120ms（超过 1.2 万字时 180ms）定时器，并且每次把整段 Markdown 用 `innerHTML = formatMessage(full)` 重建。
- 新实现：
  - 用 `requestAnimationFrame` 驱动，按估计的生成速率平滑展开新到达的文本（后台任务按固定间隔轮询时也不会一跳一跳）。
  - 新增 `formatMessageBlocks()`，流式渲染按块增量更新 DOM，只替换发生变化的尾部块；完成态仍走原有完整渲染，最终 HTML 与 `formatMessage()` 完全一致。
  - `THOUGHT STREAM` 与正文互不影响；用户向上滚动时不再强行拉回底部。
- 基准（真实 ChatUI，在页面内以固定节奏调用 `updateContent`，统计 2.5 秒内正文发生变化的总帧数）：
  - 快速回答节奏（25ms 追加 4 字）：修复前 8.8 次/秒（最大间隔 138ms），修复后 32.4 次/秒（最大间隔 67ms；受无头浏览器帧率与字符内容影响，文字不是每个 rAF 都可见变化）。
  - 后台研究轮询节奏（250ms 追加 120 字）：修复前 4.0 次/秒（最大间隔 267ms），修复后 31.2 次/秒。
- 正确性：包含代码块、列表、表格、引用、公式与来源段落的 Markdown 样本逐 3 字流式渲染无异常；块数 11，每块均为单个根元素，最终 `innerHTML` 与 `formatMessage()` 输出一致；`flushContentUpdate()` 能把最后一帧完整刷出并移除 `is-streaming`。
- 录屏见 `streaming/`：`before-quick.gif` / `after-quick.gif`、`before-background.gif` / `after-background.gif`。

## 2. 工具调用归入 THOUGHT STREAM

- `ChatUI.displayToolCall()` 不再创建 `.tool-call-card`；历史恢复路径也不再渲染 `msg.tool_calls` 工具卡。
- 工具调用与结果通过运行时的 `thought` 事件（ACT/OBSERVE 行）显示在 THOUGHT STREAM；历史完成态由 `agent_run.thought_trace` 恢复。
- 验证（深度研究Pro 后台任务，mock 事件含 `panel`、`tool`、`toolResult`、`thought` 与 `reasoning`）：
  - 修复前运行中末条消息可见工具卡 1 个；修复后 0 个，THOUGHT STREAM 仍包含 `web_research：{...}` / `web_research 返回：...` 行。
  - 刷新后修复前仍有 1 个工具卡；修复后 0 个，AGENT RUN 与 THOUGHT STREAM 均保留。
- 截图见 `tool-thought/before-running-tool-card.png` 与 `tool-thought/after-running-thought-stream.png`。

## 3. 离开页面再回来：AGENT RUN 面板与过程恢复

- 根因：后台任务 `state.json` 的 `events` 只保留最近 600 条；长时间任务最早的 `panel` 事件与早期思维链事件被挤掉。重新进入页面时前端从事件重放现场，导致只剩最近几条 THOUGHT STREAM，AGENT RUN 面板消失。
- 修复：
  - `run-job.js`：`panel` 事件不再被裁剪；同一阶段/状态/协作/带流式 key 的思维链事件合并为最新一条（流式思考改为发送累计全文 `replace:true`）；事件上限 600 → 2000。
  - `run-job.js`：正文/思维链落盘间隔 700ms → 150ms（超过 6 万字后 250ms），并补上尾部定时写入，避免最后一段增量滞留。
  - `AgentJobClient.js`：agent 后台任务可见时轮询间隔 1500ms → 250ms；若重放的事件中缺少 `panel`（旧版本已经丢失），按当前 Harness 重建最小 AGENT RUN 面板，再用后续事件更新阶段与 THOUGHT STREAM。
- 验证（模拟旧版事件列表，去掉 `panel` 与早期思维链事件后刷新）：
  - 修复前：`agentRunPanels=0`，只有 1 行 THOUGHT STREAM。
  - 修复后：`agentRunPanels=1`（AGENT RUN 可见），THOUGHT STREAM 保留现有两行并继续接收后续事件；任务完成后再刷新，`result.agent_run.thought_trace` 恢复完整 6 行 THOUGHT STREAM。
- 限制：旧任务在本次修复前已经从 `state.json` 丢失的早期事件无法补回，只能等该任务完成后由 `result.agent_run` 完整恢复；新任务不会再丢。
- 截图见 `agentrun-restore/before-legacy-reload.png` 与 `agentrun-restore/after-legacy-reload.png`。

## 4. 文件范围

- PR 分支（本提交）：`frontendciphertool/model/ChatUI.js`（流式渲染、工具卡移除）与 `docs/pr-assets/streaming-thought/`。
- 线上存在但 PR 分支基线没有的文件：`frontendciphertool/model/AgentJobClient.js`（250ms 轮询、旧任务 AGENT RUN 兜底重建）、`backendcipher/agentworker/run-job.js`（事件裁决、思维链合并、落盘节流）；相关改动已在线上验证，未纳入本 PR。

> 后续 2027-01-02 的二次流式优化（资源版本 `20270101-05`）见 `docs/pr-assets/streaming-throughput/verification.md`。
