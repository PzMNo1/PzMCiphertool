# 流式输出卡顿二次定位与修复 — 验证记录

日期：2027-01-02；修复前资源版本 `20270101-04`，修复后 `20270101-05`。
浏览器：Playwright 无头 Chromium（移动视口 390×844、DPR 2），通过 CDP `Emulation.setCPUThrottlingRate` 模拟低端设备（CPU 4×）。
流式响应与页面 API 在浏览器网络层固定 mock；ChatUI / Agentmaster 的 JS 与 DOM 是真实版本。未使用真实模型、搜索、账号或用户数据。

## 结论：不是 API 限速，也不是输出帧率限制

- `/api/chat/completions` 服务端没有 sleep、RPM/TPM、输出帧率或分块节流：上游 SSE 逐行即收即发，只有账号的每日次数配额（`UsageQuotaService`）。`OpenAiCompatibleController` 的 RPM/TPM 仅作用于外部 API Key 转发路径，与站点聊天、Agentmaster 无关。
- nginx 流式接口保持 `proxy_buffering off`。
- Agentmaster 的流式相关代码自 2026-12-29 起没有改动（此前备份之间只有提示词文案差异）；本轮变慢不是最近改坏，而是「每个 token 直接重绘整段 DOM」在长回答下的累积开销。
- 三处卡顿同源：都在主线程逐 token 做 O(全文) 的 DOM 重建/强制布局，只是具体开销分布不同。

## 1. THOUGHT STREAM

根因：每次增量同步执行 `textContent` 全文替换（旧文本 + 新文本），并在同一调用里读取 `scrollHeight` 触发强制布局；每个 token 一次 DOM 写 + 一次布局。

修复（`ChatUI`）：

- `appendAgentThought` 改为把增量放进 `panel._thoughtOps`，每帧用 rAF 合并成一次 `flushAgentThoughts`。
- 同一 `streamKey` 的纯追加在已有独立文本节点上使用 `Text.appendData()`，只追加新字符；`replace` 才整体替换。
- 状态、计数、面板类名只在值变化时写入；计数/状态更新前先 flush 待处理的增量，避免结尾丢字或状态滞后。
- 滚动与布局最多每 100ms 做一次（文本先写 DOM，不每帧读 `scrollHeight`）；用户向上翻看时保持其位置。

基准（真实 ChatUI，60 帧微基准，文本长约 3000 字）：

- CPU 4×：全文 `textContent` 约 7.7ms/次，`appendData` 约 1.8ms/次。
- CPU 1×：全文 `textContent` 约 1.16ms/次，`appendData` 约 0.34ms/次。

## 2. 主聊天正文（自动跟随滚动）

根因：正文虽然改为按 rAF 增量块渲染，但 `renderStreamingContent` 每帧仍执行 `isNearBottom()`（读 `scrollHeight`）并写 `messagesContainer.scrollTop = scrollHeight`，在长消息 + 自动滚动下每帧触发一次昂贵布局。实测把这部分滚动去掉后，正文渲染单帧成本从约 10.3ms 降到约 1.9ms，说明最大头是滚动引起的布局，而不是 Markdown 解析。

修复（`ChatUI`）：

- 用 `ResizeObserver` 监听当前流式消息的 `contentDiv`：只在内容尺寸变化后的布局完成阶段贴底，不在 JS 渲染路径里同步读/写滚动位置。
- 仍保留手动上翻保护：用户滚动离开底部后停止跟随；用户滚回接近底部时恢复跟随（`scroll` 监听只在不跟随时检查）；完成时取消观察；`ResizeObserver` 不可用时回退到旧逻辑。
- `scrollToBottom()` 等程序化滚动会同步恢复跟随状态。

基准（移动视口，CPU 4×，主正文每次 25ms 追加 4 字、持续 6s）：

- 修复前：`renderStreamingContent` 平均 10.3ms，最大 28.7ms；长任务（≥50ms）3 次 / 161ms，最长 57ms。
- 去掉自动滚动的下界：平均 1.87ms，最大 4.7ms，0 次长任务。
- 修复后：平均 2.04ms，最大 27.9ms，0 次长任务。
- 回归：文本内容/最终 HTML 与 `formatMessage()` 完全一致；从底部向上翻后继续流式输出不被拉回，滚回底部后恢复跟随，完成态仍贴底。

## 3. Agentmaster 流式输出

根因：`readStream` 每来一个 token 就对整段正文 `contentEl.innerHTML = fmt(reply)` 并 `renderMath` 全量重算，同时每个 reasoning token 全文重写 `textContent`；长回答下成本随文本长度线性增长并叠加布局。

修复（`agentmaster.js`，未改任何样式）：

- 流式渲染改为 rAF 合并：一帧内的 reasoning/content 增量只处理一次。
- reasoning 正文使用 `Text.appendData()` 追加。
- 将 `fmt` 拆为 `fmtBlocks` + 增量尾部块协调器 `renderAgentStreamingBlocks`：只重建变化/新增的 Markdown 块，复用前面未变块的 DOM 节点；`fmt()` 最终仍返回与旧实现完全一致的 HTML（列表合并行为保持一致）。
- 完成时仍走完整 `fmt()` + `renderMath(force)`；取消未执行的 rAF，避免结束时重复渲染。

验证：

- 对 823 组输入（结构化用例 + 随机 Markdown 行组合，覆盖列表/表格/代码块/公式块/标题/未闭合块）比较旧 `fmt` 与 `fmtBlocks().join('')`：0 处不一致。
- 流式结束后正文文本 2540 字、HTML 4007 字符，与修复前相同；无页面异常。
- CPU 4×（245 个 SSE chunk）：修复前长任务 2 次 / 137ms（最长 70ms）；修复后 0 次（不同运行 0–1 次，最长 67ms）。CPU 1× 为 0 次长任务。

## 4. 主正文 + THOUGHT STREAM 同时流式（最接近真实使用）

移动视口 CPU 4×，主正文 25ms 追加 4 字、THOUGHT STREAM 50ms 追加，持续 12s：

- 修复前（正文按块增量 + THOUGHT 已批处理、但正文仍每帧滚动）：长任务 5 次 / 390ms（最长 114ms），正文平均 10.2ms，帧间隔 P50 19.4ms / P95 37.5ms。
- 修复后（`ResizeObserver` 自动滚动）：长任务 3 次 / 163ms（最长 60ms），正文平均 2.06ms，帧间隔 P50 22.2ms / P95 38.4ms。
- CPU 1×：0 次长任务，正文平均 2.75ms，THOUGHT 平均 0.76ms，帧间隔 P50 16.6ms / P95 18.0ms。

## 5. 视觉与限制

- 本轮只改渲染调度与滚动布局，不改变页面外观、文案、结构或样式；视觉 Before/After 证据沿用 `docs/pr-assets/streaming-thought/`（基线 `20270101-03` → 修复后 `20270101-04` 的流式录屏与截图），修复后 `20270101-05` 的页面外观与 `20270101-04` 一致。
- 上述毫秒数是本机无头浏览器 + CPU 节流下的相对对比；不同设备与内容复杂度绝对数值会变化。CPU 4× 下仍有少量偶发长任务（合并流式场景 3 次 / 12s，最长 60ms），来自首屏布局/大段 Markdown 块解析，未再通过拆分更多帧去掩盖。

## 6. 文件范围

- 本轮 PR 提交：`frontendciphertool/model/ChatUI.js`、`frontendciphertool/agentmaster/agentmaster.js`、`docs/pr-assets/streaming-throughput/`。
- 线上存在但 PR 分支基线没有的文件（未纳入本 PR）：`frontendciphertool/model/AgentJobClient.js`、`backendcipher/agentworker/run-job.js`；另外本轮线上 Agentmaster 里的超时/文案差异也不属于本次流式修复。
