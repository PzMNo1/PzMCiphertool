# THOUGHT STREAM：去掉两个叠加遮罩，改为文字到底部逐渐透明的无缝渐隐（含隐藏滚动条） — 验证记录

日期：2027-01-02（HKT）；视觉视口 1440×950，深色主题；修改前线上资源版本 `20270101-11`，最终 `20270101-13`（`20270101-12` 是中间版本：已改为文字渐隐但仍显示滚动条，`13` 追加隐藏 THOUGHT STREAM 滚动条）。
基线文件备份：`.deploy-backups/thought-mask-textfade-20270102-0534/frontendciphertool/`（`11` 的 `model/ChatUI.js`、`model/2_damoxing.css`、`index.html`）。

## 1. 用户反馈与纠正

- 用户先发来 1220×818 截图（当前 THOUGHT STREAM 面板底部渐隐状态），随后文字纠正：
  - “更丑了啊，而且还是两个遮罩”（触发 `3ccddf226670a645cfa7ed49fc5cfa7a`）
  - “把这两个遮罩去掉”（触发 `8c465f3573d5f400bed997b64093fb3a`）
  - “我要的是，文字到边框底部那里，有一种被虚化的感觉，像是被无缝衔接那样”（触发 `a970dc80b439c7940729deab9176048b`）
  - “就是文字逐渐过渡到透明的无缝过渡的一个过程”（触发 `84e67ffe2a2b623fc115392c946ca57b`）
  - 又发来 THOUGHT STREAM 滚动条特写图（触发 `c965615fc3f3dac035cd47491d79e0ad`），要求把滚动条也去掉。

## 2. 两个遮罩的来源（核查）

1. `20270101-11` 给 THOUGHT STREAM 加的底部深色渐隐覆盖层：`.agent-thought-panel.is-live[open]::after`（`linear-gradient(to top, rgba(10,18,26,0.92), transparent)`）。
2. 主正文流式遮罩：`.message-content.is-streaming::before`（`backdrop-filter: blur(6px)` + 青色渐变 + `streamFocus`）。快速回答在把已输出草稿转入 THOUGHT STREAM 后会执行 `AgentRuntime.js` 中 `this.ui.updateContent(container, '', { streaming: true })`，此时空的 `.message-content` 高度为 0，其绝对定位、`bottom: 0`、高度 `3.4em` 的 `::before` 会向上溢出并叠加在 THOUGHT STREAM 面板底部，形成用户看到的“两个遮罩”。主正文流式的装饰扫光 `.message-content.is-streaming::after`（`streamSweep`）一并移除，避免与文字渐隐冲突。

## 3. 最终实现（仅 `frontendciphertool/model/2_damoxing.css`，无 JS 改动）

**文字自身的透明渐隐（mask-image，不再有任何覆盖层）：**

```css
/* 主正文流式：文字接近底部时逐渐淡出为透明 */
.message-content.is-streaming {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 3.4em), transparent 100%);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 3.4em), transparent 100%);
}

/* THOUGHT STREAM 运行中：文字到面板底部逐渐淡出为透明 */
.agent-thought-panel.is-live .agent-thought-body {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 2.2rem), transparent 100%);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 2.2rem), transparent 100%);
}
```

- 删除 `.message-content.is-streaming::before`（模糊/青色覆盖层）、`.message-content.is-streaming::after`（底部扫光）、`@keyframes streamFocus`、`@keyframes streamSweep` 以及对应的 `prefers-reduced-motion` 规则。
- 删除 `.agent-thought-panel.is-live[open]::after` 与 `.agent-thought-panel.is-live { position: relative; }` 的深色覆盖层。
- 遮罩只作用在文字上：文字 alpha 逐渐降到 0，页面背景自然透出，没有深色块、模糊层或青色发光。
- 流式结束后（`is-streaming` / `is-live` 移除）遮罩消失，完整文字可见。
- 同时删除 `.agent-thought-row` 的 `border-bottom: 1px dashed …` 与 `:last-child` 规则（此前用户提到的“小线框”/行间虚线）。
- 面板保持透明、无边框、无阴影、无标题分隔线（前几轮改动保持不变）。

**隐藏 THOUGHT STREAM 滚动条（响应滚动条特写图）：**

```css
.agent-thought-body {
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.agent-thought-body::-webkit-scrollbar {
  display: none;
}
```
`overflow-y: auto` 保留，滚轮/触摸/键盘滚动仍然可用，只是不显示滚动条。计算样式验证：`scrollbarWidth = "none"`。

## 4. Before / After 视觉证据

场景：真实页面、真实 `ChatUI` DOM/CSS；mock 初始 SSE 进入会话后，先加两条短思考（“思考：用户想先看今天的新闻…”、“搜索：已搜索网页（50 个来源）…”），再以 150ms 间隔推送 5 批 ×130 字累计替换（缩短流式行以便三行同时可见），并在主正文内容区调用 `updateContent(container, '', { streaming: true })` 复现“正文空态遮罩叠加”的真实状态。同一 1440×950 深色视口、同一时刻（可见 576 字 / 目标 520 字，`is-live`、`open`、距底 0）。Before 为线上 `20270101-11`（修改前实时采集），After 为线上 `20270101-13`。

- `before-panel-crop.png` / `after-panel-crop.png`：同一视口区域（x 0..1000，y 100..520）裁切，保留真实页面背景。
- `before-viewport.png` / `after-viewport.png`：完整视口。
- `compare-panel-textfade.png`：上 Before / 下 After，标注版本与差异。
- `before-metrics.json` / `after-metrics.json`：逐帧采样与计算样式。

| 计算样式（采样时） | Before `11` | After `13` |
| --- | --- | --- |
| 面板 border / background / box-shadow | `0px none` / transparent / none | 不变 |
| 面板 `::after` | `content: ""`、absolute、高 35.19px、深色渐变覆盖层 | `content: none`、static |
| 主正文 `.message-content.is-streaming::before` | `content: ""`（模糊/青色覆盖层） | `content: none` |
| 主正文 `.message-content.is-streaming::after` | `content: ""`（扫光线） | `content: none` |
| 主正文 `.message-content.is-streaming` mask-image | `none` | `linear-gradient(rgb(0,0,0) calc(100% - 53.312px), rgba(0,0,0,0) 100%)` |
| THOUGHT `.agent-thought-body` mask-image | `none` | `linear-gradient(rgb(0,0,0) calc(100% - 35.2px), rgba(0,0,0,0) 100%)` |
| `.agent-thought-row` border-bottom | `1px dashed rgba(142,231,255,0.08)` | `0px none` |
| `.agent-thought-body` scrollbar-width | `thin`（实体滚动条可见） | `none`（`::-webkit-scrollbar` display none） |
| 采样时距底 / 完成后 | 0 / 完整且 `is-done` | 0 / 完整且 `is-done`（完成后遮罩消失） |

视觉对照：Before 面板底部先有一条深色遮罩带，同时还有主正文空态遮罩向上叠加，行间有虚线、右侧有滚动条；After 没有任何覆盖层，三行思考文字直接显示在页面背景上，最底部一行随着接近面板底部逐渐淡出为透明，背景无缝透出；行间虚线与滚动条均消失。

## 5. 回归（2027-01-02 05:36–05:37 HKT，线上 `20270101-13`，Playwright mock）

- 样式证据脚本 `thought_panel_textfade_evidence.py`：After 计算样式确认 `::after` none/static、主正文 `::before`/`::after` content none、主正文与 THOUGHT body 均有期望的 `mask-image`、行分隔 `0px none`、面板透明无边框；无页面异常。
- `thought_smooth_test.py`（CPU1）：168 帧、130 变化帧、最大跳字 16、60.3fps、P50 16.7 / P95 17.5ms、最终 `dist=0`（文字渐隐样式不影响逐帧展开）。
- `thought_follow_test.py`：初始 `dist1=0`、用户上翻后不被拉回（stayedUp=true）、滚回底部跟随恢复（`dist2=0`）、后续增量 `dist3=0`。
- `stream_scroll_thought_test.py`（原始 2-rAF 紧时序）：THOUGHT 部分全部正确（replace 行 `xyz!`、count 3、chars 10、最终 `dist=0`、0 长任务）；主正文部分因移除伪元素后 ResizeObserver 调度时点改变，紧贴 2 个 rAF 采样会看到瞬态未贴底（423/1131）。
  - 用同一序列、每步等待正常布局时机的 `stream_scroll_thought_settled_test.py`（以及独立 debug 序列）验证：`distAfterBackBottom=0`、`finalDist=0`，`_streamAutoFollow` 状态从 true→false→true 正常，随后 2400 字流式结束后仍 `dist=0`；确认是测试采样时机敏感而非滚动跟随功能回退。
- `stream_correctness.py`：Markdown 增量渲染 11 块、`finalHtmlMatches=true`、`streamingClass=false`。
- `quick_chat_evidence.py after`：资源版本 `20270101-13`、quick harness、THOUGHT STREAM 行 2、无可见工具卡片、答案正确；仅已知 mock 503 与 Service Worker 注册噪声。
- 滚动条隐藏计算样式检查：`getComputedStyle(.agent-thought-body).scrollbarWidth === "none"`、`overflowY === "auto"`；本地 8081 与公网均验证 `20270101-13`，公网 CSS 与线上字节一致。
- 本轮未改 JS；`node --check model/ChatUI.js` 通过；未改 Agentmaster 任何文件。

## 6. 限制与说明

- 文字渐隐只在流式/运行中（`is-streaming` / `is-live`）生效；完成后恢复完整显示。
- 使用 CSS `mask-image`（附 `-webkit-mask-image`），现代 Chromium/Safari/Firefox 支持；极老浏览器会退化为无渐隐、文字完整显示，不影响功能。
- 隐藏滚动条后仍可滚轮/触摸/键盘滚动 THOUGHT STREAM 内容，只是不显示滚动条（按用户要求）。
- 视觉证据仍是真实页面 + 真实 DOM/CSS 的 mock 流：按用户截图状态模拟了“正文空态 is-streaming”与多行思考；不是真实 DeepSeek 网络内容。
- 中间版本 `20270101-12` 在 05:34 HKT 上线过（文字渐隐但滚动条还在），`13` 在 05:36 HKT 追加隐藏滚动条并成为最终版本；Before 基线截图使用 `11`。
- 行间虚线与滚动条已按后续反馈去掉；若还需要把 THOUGHT STREAM 的文字改成“模糊+透明”而不是纯 alpha 渐隐，可再调（当前按用户描述“文字逐渐过渡到透明”实现为 mask-image）。
