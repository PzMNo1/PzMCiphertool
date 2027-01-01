# THOUGHT STREAM：逐帧平滑展开 + 底部渐进模糊 — 验证记录

日期：2027-01-02（HKT）；视觉视口 1440×950，深色主题；修复前线上资源版本 `20270101-07`，修复后 `20270101-09`（`20270101-08` 是同一改动的首次上线版本，`09` 只在其上加固自动跟随滚动的事件判定；Before 始终为 `07`）。
基线文件备份：`.deploy-backups/thought-stream-smooth-20270102-0405/frontendciphertool/`（`07` 的 `ChatUI.js`、`2_damoxing.css`、`index.html`）。

## 1. 背景与诉求

- 用户反馈：正文的流式渲染已顺滑，但 THOUGHT STREAM 仍「一段一段挤出来，像 8fps」。
- 用户同时追问：正文是不是在后台偷偷堆完再一次涌出。核对 `ChatUI.updateContent` / `renderStreamingFrame`：不是。主正文在 SSE 增量到达时立即进入目标缓冲，由 rAF 按估计速率逐帧展开；只有积压超过 1800 字才直接追上显示，流式结束或非流式更新时立即显示完整文本。THOUGHT STREAM 现在采用同一显示模型。
- THOUGHT STREAM 之前像 8fps 的原因：快速回答的 reasoning 增量与后台任务 `agentworker/run-job.js` 的 thought 事件按 `THOUGHT_FLUSH_MS = 150`、`THOUGHT_FLUSH_CHARS = 120` 合并为累计替换批次；前端此前每批到达才整段改一次文本（约每秒 6.7 次）。
- 场景与证据：真实页面、真实 `ChatUI` 渲染与 CSS；浏览器网络层 mock 初始会话，再用公开的 `ChatUI.appendAgentThought(..., { replace: true })` 以 150ms 间隔推送 12 批 × 130 字的累计目标文本（与后台任务事件节奏一致）。Before 通过 Playwright 路由拦截加载 `20270101-07` 的 `model/ChatUI.js`、`model/2_damoxing.css`；After 加载线上 `20270101-09` 文件。两侧使用同一视口、主题与截图时刻（显示 1303 字 / 目标 1300 字，面板 `is-live`、`open`、距底 0）。

## 2. 实现

### 2.1 `frontendciphertool/model/ChatUI.js`

- `flushAgentThoughts`：每行维护完整目标 `_thoughtTarget` 与已显示 `_thoughtShown`；已有行以完整目标（而不是动画中的当前文本）为基准追加/替换。根据新增字数和间隔估算 `_thoughtRate`；需要展开的行加入 `panel._thoughtRevealing`；被裁掉的历史行按目标长度扣减 `_thoughtChars`。
- 新增 `scheduleThoughtReveal` / `revealThoughtFrame` / `finishThoughtReveal`：rAF 每帧按 `rate × dt × 1.15` 推进（`dt` 上限 48ms；循环停止后重启按 16.7ms 计，避免空闲后第一帧猛跳），最少 1 字；积压 >240 字时每帧至少推进 8%；可使用 `appendData` 时直接追加；非前缀替换按公共前缀重写；`setThoughtStatus(..., done=true)` 与 done 事件立即补全剩余文本。
- 自动跟随：对正在展开的行挂 `ResizeObserver`，在布局后、绘制前贴底（只有距底 >1px 才写 `scrollTop`，并标记为程序化滚动，手动滚动事件据此忽略这次自动滚动，避免内容高速增长时把自动跟随误关掉）；`scroll` 监听维护 `_thoughtAutoFollow`——用户上翻离开底部即停止，滚回底部恢复。
- 删除原先 100ms 节流/尾随定时滚动。每帧同步 `scrollHeight` 的版本在 CPU4 下约 5.5–6.2ms/帧，改为布局后的观察器回调后约 0.3–0.7ms/帧。
- 快速回答 delta 与后台任务累计替换共用同一队列，不改变消息协议。

### 2.2 `frontendciphertool/model/2_damoxing.css`

- `.agent-thought-panel.is-live[open]::after`：与正文同款的底部渐进模糊覆盖层——`backdrop-filter: blur(4px) saturate(120%)`、向上渐隐 `mask-image`、淡青蓝渐变、`streamFocus` 2.2s 呼吸动画；`prefers-reduced-motion: reduce` 时关闭动画。
- 只作用于正在运行的 THOUGHT STREAM 面板，不改布局尺寸，不修改 Agentmaster 的任何样式。

## 3. Before / After 视觉证据

同一场景、视口（1440×950）、深色主题、同一时刻（可见 1303 字 / 目标 1300 字，`dist = 0`）：

- `before-thought-panel.png`（`20270101-07`）与 `after-thought-panel.png`（`20270101-09`）
- `before-viewport.png` 与 `after-viewport.png`
- `compare-thought-panel.png`：同一区域的上下对照（已标注版本）
- `before-metrics.json` / `after-metrics.json`：逐帧采样与 `::after` 计算样式
- `after-after-done.png`：完成后最终态（`is-live`/`is-done` 正确切换，模糊覆盖层消失）

| 指标 | Before `07` | After `09` |
| --- | --- | --- |
| 2.6s 窗口内总帧数 / 文本变化帧数 | 157 / 13 | 155 / 111 |
| 单帧最大新增字符 | 130 | 28 |
| 帧间隔 P50 / P95 | 16.7 / 17.2 ms | 16.7 / 21.5 ms |
| 底部渐进模糊 `::after` | 无（`content: none`，`position: static`） | `position: absolute`，`backdrop-filter: blur(4px) saturate(1.2)`，高度 35.19px，`animation-name: streamFocus` |
| 采样时距底距离 | 0 | 0 |
| 完成后文本 | 完整（含阶段标签共 1563 字符，目标文本 1560） | 完整（同 1563 / 1560），`is-live=false`，`is-done=true` |

说明：`body.textContent` 包含每行的阶段标签 `ACT`（3 字符），所以采样文本长度比目标文本多 3；`before/after-metrics.json` 中 `finalTarget` 等字段同理。未做任何 DOM 结构上的视觉改造，仅增加覆盖层与文本展开节奏。

## 4. 性能

主正文（每 25ms 追加 4 字 Markdown）与 THOUGHT STREAM（同节奏）同时流式 12s；`combined_profile_ba.py` 包装 `renderStreamingContent` / `flushAgentThoughts` / `revealThoughtFrame` 计时，并记录 longtask 与帧间隔。Before/After 交替运行（同脚本、同 mock、同 CPU 节流）。

- **CPU1（普通速度，最终 `09`）**：Before 0 次 long task，帧 P50/P95 16.7/19.6ms，正文平均 0.55ms，THOUGHT flush 平均 0.19ms；After `09` 0 次 long task，帧 P50/P95 16.7/17.3ms，正文平均 0.53ms，flush 0.04ms + reveal 0.09ms/帧（719 帧，max 1.0ms）。
- **CPU4（390×844 DPR2，4 倍 CPU 节流）**：
  - Before（3 次）：long task 2/134ms、1/91ms、6/510ms；帧 P95 34.3–38.2ms；正文平均 1.77–2.11ms；THOUGHT flush 平均 1.41–1.58ms。
  - After（ResizeObserver 版本 3 次 + 最终 `09` 1 次）：long task 3/175ms、8/495ms、4/241ms、2/105ms；帧 P95 30.0–43.7ms；正文平均 1.74–2.14ms；flush 0.13–0.19ms、reveal 0.30–0.68ms/帧。
  - headless + CPU 节流下 long task 次数波动很大（Before 1–6 次、After 2–8 次），区间重叠，未观察到系统性回退；最终 `09` 的 CPU4 运行是 2 次 / 105ms、帧 P50 20.1ms / P95 31.2ms。4 倍节流下 Before/After 都会偶发长任务，普通 CPU 均无长任务。

## 5. 回归（2027-01-02 04:06–04:07 HKT，线上 `20270101-09`，Playwright mock）

- `thought_smooth_test.py`（mock 每 150ms 累计替换 120 字）：CPU1 167 帧 / 127 个文本变化帧、单帧最大新增 20 字、60.1fps、P50 16.7 / P95 19.4ms，最终文本完整且 `dist=0`；CPU4 170 帧 / 131 变化帧、最大新增 25 字、58.6fps、P95 22ms，最终 `dist=0`。
- `stream_scroll_thought_test.py`：用户上翻保持（滚动位置 266，未拉回；后续新增后仍未拉回）；滚回底部恢复；`replace` 行变为 `xyz!`；计数 `3`、字符统计 `10`；完成态 `dist=0`；页面无异常、0 个长任务。
- `thought_follow_test.py`（每行约 6,000 字的极端突发写入）：用户上翻不被拉回（`followAfterUser=false`、`stayedUp=true`）；滚回底部恢复跟随（`followAfterBack=true`）；后续 5 次小增量后 `dist3=0`。突发写入期间仍在逐帧展开时，瞬时采样可能看到 100–130px 的差距（平滑展开尚未追完，属预期；视觉画面在下一帧贴底），展开结束与正常 150ms 节奏下均为 `dist=0`。
- `stream_correctness.py`：Markdown 增量流 11 个块每块单节点、`finalHtmlMatches=true`、`streamingClass=false`、`flushText=开头和结尾`、无异常。
- `quick_chat_evidence.py after`：资源版本 `20270101-09`，quick harness，THOUGHT STREAM 行数 2、无可见工具卡片、答案正确；仅已知的 mock 503 与 Service Worker 注册噪声。
- `chat_switch_live_test.py`：页内运行中切走再回来，THOUGHT STREAM 仍在（rows 1→2，text 29→51→71，live ticks 6），无页面异常。
- `background_switch_test.py`（mock `/api/agent-jobs` 深度研究后台任务）：切走再回来 AGENT RUN + THOUGHT STREAM 均在（rows 2→4→6，text 40→63→103）。
- `search_breadth_test.py`（上一轮改动回归）：fetch/search 槽位 16、`web_search` 结果上限 96000；3 个查询各 `count=30`，合并 50 行来源（35,365 字符）；12 个并发 fetch 251ms 全成功。

## 6. 限制与说明

- 本轮为浏览器网络层 mock（SSE 与后台任务事件节奏由脚本生成），没有改动真实 DeepSeek 模型输出节奏，也没有改动后台任务的 150ms 事件合并策略；真实后台任务仍每 150ms 推送累计替换，前端在其上按帧展开。
- 平滑展开受显示器刷新率限制（rAF，通常 60Hz/120Hz），不是独立于刷新率的「120fps」计时器。
- Before/After 视觉证据使用真实页面与真实 DOM/CSS，但文本来源是脚本按后台任务节奏生成的累计替换事件，不包含真实模型内容。
- 本轮只改 `ChatUI.js` 与 `2_damoxing.css` 的 THOUGHT STREAM 展示；Agentmaster 样式与主正文等其它区域未改。
