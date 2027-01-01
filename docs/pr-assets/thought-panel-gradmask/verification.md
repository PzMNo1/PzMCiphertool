# THOUGHT STREAM 面板：去掉边框 + 底部渐隐遮罩（参考性能监控） — 验证记录

日期：2027-01-02（HKT）；视觉视口 1440×950，深色主题；修改前线上资源版本 `20270101-10`，修改后 `20270101-11`。
基线文件备份：`.deploy-backups/thought-panel-gradmask-20270102-0518/frontendciphertool/`（`10` 的 `model/2_damoxing.css`、`model/ChatUI.js`、`index.html`）。

## 1. 用户请求

触发 `c9a292e8d651fabf2987ed980ec81760`（微信，2027-01-02 05:16 HKT）：
> 细边框也不要了，底部搞个渐变遮罩。而且THOUGHT STREAM运行时的渐变遮罩也太难看太明显了吧，可不可以参考一下[性能监控]的遮罩

落实为：
- 去掉 THOUGHT STREAM 面板最后剩下的 1px 外边框，面板内部保持完全透明、无背景、无阴影；
- 在运行中（`is-live` 且展开）的面板底部加一条渐隐遮罩，颜色和形式参考「性能监控」的渐隐遮罩；
- 不使用之前（`20270101-09`）那种青色、`backdrop-filter` 模糊、带呼吸动画的遮罩，避免"太难看太明显"。

## 2. 参考对象：[性能监控] 的遮罩

`frontendciphertool/model/2_damoxing.css` 中性能监控相关样式：
- `.performance-monitor` 桌面：`background: rgba(10, 18, 26, 0.42)`、`border: 1px solid rgba(64, 224, 255, 0.14)`、`backdrop-filter: blur(4px)`。
- `.performance-monitor::before`（≤768px 折叠时右侧渐隐）：`position: absolute; right: 0; top: 0; bottom: 0; width: 26px; background: linear-gradient(90deg, transparent, rgba(10, 18, 26, 0.92));`。

本轮采用性能监控渐隐遮罩的**颜色/线性渐隐**：`rgba(10, 18, 26, 0.92)` → 透明，不使用它的背景模糊或边框；遮罩只覆盖底部，不加任何发光、模糊或动画。

## 3. 实现（仅 `frontendciphertool/model/2_damoxing.css`，无 JS 改动）

- `.agent-thought-panel`：删除 `border: 1px solid rgba(64, 224, 255, 0.38);`，保留 `border-radius: 8px; background: transparent; overflow: hidden; margin`。
- 恢复 `.agent-thought-panel.is-live { position: relative; }`，新增：
  ```css
  .agent-thought-panel.is-live[open]::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 2.2em;
    pointer-events: none;
    z-index: 2;
    background: linear-gradient(to top, rgba(10, 18, 26, 0.92), rgba(10, 18, 26, 0));
  }
  ```
  不加 `backdrop-filter`、不加青色渐变、不加 `streamFocus` 动画、无 `prefers-reduced-motion` 分支；只作用于 `is-live` 且 `open` 的 THOUGHT STREAM。
- `.agent-thought-summary` 仍无 `border-bottom`（上一轮移除的分隔线保持移除）；面板仍无背景/阴影；`is-live` 圆点与 `pulse` 保留。
- 正文渐进模糊 `.message-content.is-streaming::before/::after` 与 `@keyframes streamFocus` 不变；`agentmaster/` 未动。

## 4. Before / After 视觉证据

场景与上一章一致：真实页面、真实 `ChatUI` DOM/CSS，mock 初始 SSE 进入会话后用 `ChatUI.appendAgentThought(..., { replace: true })` 以 150ms 间隔推送 12×130 字累计替换；同一 1440×950 深色视口、同一时刻（可见 1303 字 / 目标 1300 字，`is-live`、`open`、距底 0）。Before 为线上 `20270101-10`（修改前实时采集），After 为线上 `20270101-11`。

- `before-panel-crop.png` / `after-panel-crop.png`：同一视口同一面板区域（920×277）裁出（保留页面背景，避免透明元素截图显示成白色）。
- `before-viewport.png` / `after-viewport.png`：完整视口。
- `compare-panel-gradmask.png`：上 Before / 下 After 的同区域对照，已标注版本。
- `before-metrics.json` / `after-metrics.json`：逐帧采样与计算样式。

| 计算样式（采样时） | Before `10` | After `11` |
| --- | --- | --- |
| `.agent-thought-panel` border | `1px solid rgba(64, 224, 255, 0.38)` | `0px none`（边框已去掉） |
| `.agent-thought-panel` background | `rgba(0,0,0,0)`（transparent） | 保持透明 |
| `.agent-thought-panel` box-shadow | `none` | 保持 `none` |
| `.agent-thought-summary` border-bottom | `0px none` | 保持 `0px none` |
| 面板 `::after` | `content: none`、static | `content: ""`、absolute、高 35.19px、`backdrop-filter: none`、`animation-name: none`，背景为 `linear-gradient(to top, rgba(10, 18, 26, 0.92), rgba(10, 18, 26, 0))` |
| 展开帧指标（同场景） | 156 帧 / 112 文本变化帧 / 最大跳字 17 / P95 17.5ms | 157 帧 / 113 变化帧 / 最大跳字 18 / P95 17.3ms |
| 采样时距底 / 完成后 | 0 / 完整且 `is-done` | 0 / 完整且 `is-done`（`is-live` 移除后遮罩消失） |

视觉对照：Before 面板四周仍有一圈细青边；After 边框消失，面板内部透明并与页面背景相接，只有运行中面板底部约 2 行高度呈现深色渐隐（由 `rgba(10,18,26,0.92)` 向上渐隐至透明），无青色发亮、无模糊涂抹、无呼吸动画。底部渐隐与性能监控右侧渐隐使用同一深色收尾，完成了用户要求的"底部渐变遮罩"。

## 5. 回归（2027-01-02 05:18 HKT，线上 `20270101-11`，Playwright mock）

- 样式证据脚本 `thought_panel_gradmask_evidence.py`：After 计算样式确认 border `0px none`、background transparent、box-shadow none、summary border-bottom 0px、`::after` content `""` / absolute / height 35.19px / backdrop-filter none / animation none；无页面异常。
- `thought_smooth_test.py`（CPU1）：168 帧、129 变化帧、最大跳字 17、60.3fps、P50 16.7 / P95 18.0ms、最终 `dist=0`。
- `thought_follow_test.py`：用户上翻不被拉回（stayedUp=true）、滚回底部恢复、最终 `dist3=0`；极端突发仍在展开时的瞬时距离同前说明。
- `stream_scroll_thought_test.py`：replace 行 `xyz!`、count 3、chars 10、最终 `dist=0`、0 长任务。
- `stream_correctness.py`：11 块、`finalHtmlMatches=true`、`streamingClass=false`、`flushText=开头和结尾`。
- `quick_chat_evidence.py after`：资源版本 `20270101-11`、quick harness、THOUGHT STREAM 行 2、无可见工具卡片、答案正确；仅已知 mock 503 与 Service Worker 注册噪声。
- 本地 8081 与公网均验证 `20270101-11`，公网 `model/2_damoxing.css` 与线上字节一致；`node --check model/ChatUI.js` 通过（本轮未改 JS）。未改 Agentmaster 任何文件。

## 6. 限制与说明

- 底部渐隐只在 `is-live` 且 `open` 时显示；完成后（`is-done`）面板保持透明无边框，遮罩消失。若希望完成态也保留底部渐隐，可按后续反馈调整。
- 面板全透明 + 无边框后，思考文字直接叠在页面背景图上，可读性取决于背景明暗；底部渐隐只在底部 2.2em 内加深背景，未给整块面板加底色（按用户要求）。
- 视觉与性能数据仍为真实页面 + 真实 DOM/CSS 的 mock 流（按后台任务 150ms 节奏生成累计替换），不是真实 DeepSeek 网络内容。
- PR 分支 CSS 基线较旧（上一轮保留的边框色为 `rgba(142, 231, 255, 0.2)`）；本轮在 PR 分支同样删除边框并添加与线上相同的底部渐隐遮罩；线上最终视觉证据使用 `20270101-11`。
- 行内虚线分隔与 `ACT` 标签仍保留未动。
