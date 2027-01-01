# THOUGHT STREAM：正文输出完成后保留底部文字渐隐 — 验证记录

日期：2027-01-02（HKT）；视觉视口 1440×950，深色主题；修改前线上资源版本 `20270101-13`，修改后 `20270101-14`。
基线文件备份：`.deploy-backups/thought-panel-donefade-20270102-0542/frontendciphertool/`（`13` 的 `model/ChatUI.js`、`model/2_damoxing.css`、`index.html`）。

## 1. 用户请求

触发 `155317003189ba69f55f66f38d1b3f25`（微信，2027-01-02 05:41 HKT）：
> 好，不过怎么正文输出完后THOUGHT STREAM没有渐隐效果了

## 2. 原因与修复

- 原因：`20270101-13` 的文字渐隐选择器是 `.agent-thought-panel.is-live .agent-thought-body`，只作用于运行中（`is-live`）。正文输出完成后 `setThoughtStatus(..., done=true)` 会移除 `is-live`、加上 `is-done`，THOUGHT STREAM 的 `mask-image` 随之消失，所以完成后不再渐隐。
- 修复（仅 `frontendciphertool/model/2_damoxing.css`，一行选择器）：
  ```css
  /* 展开的 THOUGHT STREAM：文字到面板底部逐渐淡出为透明；运行中与完成后都保留（遮罩作用在文字上） */
  .agent-thought-panel[open] .agent-thought-body {
    -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 2.2rem), transparent 100%);
    mask-image: linear-gradient(to bottom, #000 calc(100% - 2.2rem), transparent 100%);
  }
  ```
  任何展开（`open`）的 THOUGHT STREAM，无论运行中 `is-live` 还是完成后 `is-done`，都保留底部 2.2rem 的文字透明渐隐；折叠时内容本就隐藏。面板其余样式（全透明、无边框、无遮盖层、无标题分隔线、行间无虚线、隐藏滚动条）保持上一轮 `13` 的状态。主正文的流式渐隐仍只在 `is-streaming` 时显示（正文输出完成后正文本身不渐隐，这是用户此前要求的效果）。
- 本轮没有改 JS，也没有重新引入任何 ::after 覆盖层/模糊层。

## 3. Before / After 视觉证据

场景：真实页面、真实 `ChatUI` DOM/CSS；mock 初始 SSE 后直接构建 THOUGHT STREAM 场景（两条短思考行 + 5×130 字累计替换），随后调用 `setThoughtStatus(container, '已完成', true)` 并等待展开完成，复现“正文输出完成后”的已完成态（`is-live=false`、`is-done=true`、`dist=0`，面板 3 行，706 字符含阶段标签）。Before 为线上 `20270101-13`（修改前实时采集），After 为线上 `20270101-14`。

- `before-done-panel-crop.png` / `after-done-panel-crop.png`：同一视口区域（x 0..1000，y 100..520）裁切，保留页面背景。
- `before-viewport.png` / `after-viewport.png`：完整视口。
- `compare-done-fade.png`：上 Before / 下 After，标注版本。
- `before-metrics.json` / `after-metrics.json`：包含 `doneState` 计算样式与帧采样。

| 已完成态计算样式（`is-done`，`is-live=false`） | Before `13` | After `14` |
| --- | --- | --- |
| `.agent-thought-body` mask-image | `none`（渐隐消失） | `linear-gradient(rgb(0,0,0) calc(100% - 35.2px), rgba(0,0,0,0) 100%)`（保留渐隐） |
| 面板 `::after` content / position | `none` / static | `none` / static（无遮盖层） |
| 面板 border / background / box-shadow | 0 / transparent / none | 不变 |
| `.agent-thought-body` 距底 | 0 | 0 |
| 正文完成后 THOUGHT 文本长度 | 706 | 706（一致） |

视觉对照：Before 完成后底部文字仍然完全清晰；After 完成后（“THOUGHT STREAM 已完成”状态）底部两行文字仍逐渐淡出到透明，背景无缝透出，没有任何深色块/模糊覆盖层。

## 4. 回归（2027-01-02 05:41–05:42 HKT，线上 `20270101-14`，Playwright mock）

- `thought_panel_donefade_evidence.py`：After `doneState` 确认 `panelClass="agent-thought-panel is-done"`、`isLive=false`、`isDone=true`、`bodyMaskImage=…35.2px…`；Before 同场景为 `bodyMaskImage=none`。
- `thought_smooth_test.py`（CPU1）：169 帧、134 变化帧、最大跳字 17、60.4fps、P50 16.7 / P95 18.3ms、最终 `dist=0`。
- `thought_follow_test.py`：用户上翻不被拉回（stayedUp=true）、滚回底部恢复（`dist2=0`）、后续增量 `dist3=0`；`dist1` 采样为 14（极端突发展开瞬间，同前说明）。
- `stream_scroll_thought_settled_test.py`：`initialDist=0`、`stayedUp=true`、`distAfterBackBottom=0`、`finalDist=0`；THOUGHT 行 `xyz!`、count 3、chars 10、最终 `dist=0`、0 长任务。
- `stream_correctness.py`：11 块、`finalHtmlMatches=true`、`streamingClass=false`、`flushText=开头和结尾`。
- `quick_chat_evidence.py after`：资源版本 `20270101-14`、quick harness、THOUGHT 行 2、无可见工具卡片、答案正确；仅已知 mock 503 与 Service Worker 注册噪声。
- 本地 8081 与公网均验证 `20270101-14`，公网 CSS 与线上字节一致；`node --check model/ChatUI.js` 通过（本轮无 JS 改动）；未改 Agentmaster。

## 5. 限制与说明

- 渐隐现在对所有展开的 THOUGHT STREAM 生效：运行中、已完成、加载历史后展开的 THOUGHT STREAM 都会在内容底部 2.2rem 渐隐；即使内容未溢出（高度不足 240px）也保留底部渐隐。
- 主正文的流式渐隐只在 `is-streaming` 时显示，正文输出完成后正文不渐隐。
- 依赖 CSS `mask-image`（含 `-webkit-` 前缀），现代浏览器支持；旧浏览器退化为无渐隐但功能正常。
- 视觉证据为真实页面 + 真实 DOM/CSS 的 mock 流；没有真实 DeepSeek 网络内容。
- PR 分支同轮同步了该选择器（`.agent-thought-panel[open] .agent-thought-body`）；PR 基线样式差异同前几节说明。
