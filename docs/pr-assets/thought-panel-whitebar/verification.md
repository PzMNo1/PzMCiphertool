# THOUGHT STREAM 滚动条：细小的白色发光条 + 透明轨道 — 验证记录

日期：2027-01-02（HKT）；视觉视口 1440×950，深色主题；修改前线上资源版本 `20270101-14`（滚动条隐藏），修改后 `20270101-15`。
基线文件备份：`.deploy-backups/thought-panel-whitebar-20270102-0550/frontendciphertool/`（`14` 的 `model/ChatUI.js`、`model/2_damoxing.css`、`index.html`）。

## 1. 用户请求

触发 `34b409b4312aa3c3bb27bf1b9207f50b`（微信，2027-01-02 05:48 HKT）：
> THOUGHT STREAM的滚动条搞一个细小的白色发光条吧当然滚动条背景这一块应该也是透明的

## 2. 实现（仅 `frontendciphertool/model/2_damoxing.css`，无 JS 改动）

- 删除 `14` 中隐藏滚动条的规则：`.agent-thought-body { scrollbar-width: none; -ms-overflow-style: none; }` 与 `.agent-thought-body::-webkit-scrollbar { display: none; }`。
- 新增 THOUGHT STREAM 滚动条样式：
  ```css
  .agent-thought-body::-webkit-scrollbar {
    width: 4px;
    height: 4px;
    background: transparent;
  }
  .agent-thought-body::-webkit-scrollbar-track {
    background: transparent;
    border-radius: 999px;
  }
  .agent-thought-body::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.92);
    border: none;
    border-radius: 999px;
    min-height: 24px;
    box-shadow: 0 0 6px rgba(255, 255, 255, 0.85), 0 0 12px rgba(255, 255, 255, 0.5);
  }
  .agent-thought-body::-webkit-scrollbar-thumb:hover {
    background: #ffffff;
    box-shadow: 0 0 8px rgba(255, 255, 255, 1), 0 0 16px rgba(255, 255, 255, 0.75);
  }
  .agent-thought-body::-webkit-scrollbar-corner { background: transparent; }
  ```
  宽度 4px（细小）、白色滑块（`rgba(255,255,255,0.92)`）+ 白色外发光（6px/12px）；滚动条本体、轨道与角落背景全部透明，页面背景直接透出。
- 全站存在通用 `::-webkit-scrollbar` 规则（8px、青色渐变滑块、深色轨道、青色边框）；`.agent-thought-body::-webkit-scrollbar*` 规则因类选择器 + 伪元素优先级更高而覆盖它，并显式设置 `border: none`、`background: transparent`，避免残留青色边框/深色轨道。
- Firefox 等不支持 `::-webkit-scrollbar` 的浏览器：`@supports (-moz-appearance: none) { .agent-thought-body { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.92) transparent; } }`（细白色滑块、透明轨道，无外发光）；Chromium 不设置标准 `scrollbar-width/color`，避免覆盖自定义滚动条样式。
- 保留 `overflow-y: auto`；内容未溢出时不会出现滚动条（正常行为）。面板其余样式不变：透明、无边框、无遮盖层、标题无分隔线、行间无虚线、底部文字透明渐隐（运行中与完成后均保留）。

## 3. Before / After 视觉证据

场景：真实页面、真实 `ChatUI` DOM/CSS；mock 初始 SSE 后构建 THOUGHT STREAM（两条短思考行 + 12×130 字累计替换，每 150ms 一批），此时 `.agent-thought-body` 内容溢出（scrollHeight 361 > clientHeight 240），滚动条出现；同一 1440×950 深色视口、同一时刻（可见 1356 字 / 目标 1300 字，`is-live`、`open`、距底 0）。Before 为线上 `20270101-14`（隐藏滚动条），After 为线上 `20270101-15`。

- `before-panel-crop-wide.png` / `after-panel-crop-wide.png`：同一视口区域（x 0..1040，y 100..760）裁切，保留真实页面背景。
- `before-viewport.png` / `after-viewport.png`：完整视口。
- `compare-white-scrollbar.png`：上 Before / 下 After，标注版本。
- `before-metrics.json` / `after-metrics.json`：包含滚动条伪元素计算样式。

**截图说明**：Playwright 默认以 `--hide-scrollbars` 启动 Chromium，会把滚动条从截图里隐藏；After 视觉证据在 `ignore_default_args=['--hide-scrollbars']` 下采集，确实把自定义滚动条画进截图（Before 的滚动条是 `display: none`，是否有该参数都不会显示）。

| 计算样式 | Before `14` | After `15` |
| --- | --- | --- |
| `::-webkit-scrollbar` display | `none`（隐藏） | `inline`（显示） |
| `::-webkit-scrollbar` width | 默认（隐藏） | `4px` |
| `::-webkit-scrollbar` background | — | `rgba(0, 0, 0, 0)`（透明） |
| `::-webkit-scrollbar-track` background | — | `rgba(0, 0, 0, 0)`（透明） |
| `::-webkit-scrollbar-thumb` background | — | `rgba(255, 255, 255, 0.92)` |
| thumb box-shadow | — | `rgba(255,255,255,0.85) 0 0 6px, rgba(255,255,255,0.5) 0 0 12px` |
| thumb border-radius / border | — | `999px` / `none` |
| 滚动条 body `scrollbar-width` | `none` | `auto`（Chromium 使用自定义 ::-webkit-scrollbar） |
| 内容溢出 | scrollHeight 361 > clientHeight 240 | 同上 |

视觉对照：Before 右侧完全没有滚动条；After 右侧出现一条 4px 宽、白色带柔和光晕的圆角滚动条滑块，滑块上下背景与轨道处透明（页面背景可见），没有青绿色渐变、深色轨道或轨道边框。原有的底部文字透明渐隐、透明无边框面板、隐藏滚动条以外的全部前序样式保持不变。

## 4. 回归（2027-01-02 05:49–05:51 HKT，线上 `20270101-15`，Playwright mock）

- 样式证据脚本 `thought_panel_whitebar_evidence.py`：After 滚动条伪元素计算样式为 4px / inline / 透明背景 / 透明轨道 / 白色 0.92 滑块 + 白色发光；无页面异常。
- `thought_smooth_test.py`（CPU1）：168 帧、130 变化帧、最大跳字 17、60.3fps、P50 16.7 / P95 17.2ms、最终 `dist=0`。
- `thought_follow_test.py`：用户上翻不被拉回（stayedUp=true）；滚回底部与后续增量最终 `dist3=0`（`dist1=86`、`dist2=115` 为极端突发仍在展开时的瞬时采样，同前说明）。
- `stream_scroll_thought_settled_test.py`：`initialDist=0`、`distAfterBackBottom=0`、`finalDist=0`；THOUGHT replace 行 `xyz!`、count 3、chars 10、最终 `dist=0`、0 长任务。
- `quick_chat_evidence.py after`：资源版本 `20270101-15`、quick harness、THOUGHT 行 2、无可见工具卡片、答案正确；仅已知 mock 503 与 Service Worker 注册噪声。
- 本地 8081 与公网均验证 `20270101-15`，公网 CSS 与线上字节一致；`node --check model/ChatUI.js` 通过（本轮无 JS 改动）；未改 Agentmaster。

## 5. 限制与说明

- 白色发光效果依赖 `::-webkit-scrollbar`（Chromium / Edge / Safari 等 WebKit 内核）；Firefox 通过标准属性得到细白色滚动条与透明轨道，但没有外发光。
- 滚动条仅在内容溢出时可滚动，未溢出时不显示；本轮证据场景特意让内容溢出（12×130 字）以展示滚动条。
- 全局通用滚动条样式仍作用于其它区域，仅 THOUGHT STREAM 的 `.agent-thought-body` 被改为白色发光细条。
- 视觉证据为真实页面 + 真实 DOM/CSS 的 mock 流；无真实 DeepSeek 网络内容。
- PR 分支同步了同样的滚动条样式（含 `::-webkit-scrollbar*` 与 Firefox 回退）；PR 基线差异同前几节说明。
