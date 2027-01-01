# 流式正文：Gemini 式渐进模糊 / 高帧感过渡 — 验证记录

日期：2027-01-02；视口：1280×900，深色主题；修复前资源版本 `20270101-05`，修复后 `20270101-06`。
同一段长 Markdown 回答由真实 `ChatUI.updateContent(streaming=true)` 驱动（浏览器网络层固定 mock，25ms 追加 4 字），分别在流式进行到第 620 字时截图；页面代码与 DOM 为真实版本。

## 1. 用户诉求

用户记得一种「像 Gemini 一样」的流式外观：新出现的文字带渐进模糊，滚动/刷新时高频、连续、丝滑；确认历史与当前版本都没有该效果后，本轮新增。

## 2. 实现（仅 `frontendciphertool/model/2_damoxing.css`）

- 在 `.message-content.is-streaming` 上增加一个底部 `::before` 覆盖层：
  - `backdrop-filter: blur(6px) saturate(125%)`；
  - `mask-image: linear-gradient(to top, #000, ... transparent)`，让模糊从底部最强向上渐弱，形成「渐进模糊→清晰」的过渡；
  - 叠加极淡的青蓝渐变和 2.2s 的缓慢明暗呼吸（`streamFocus`，只用 `opacity`，可走合成层）；
  - 保留原有底部扫光（`::after` / `streamSweep`），新增效果只作用于流式中的答案正文。
- `prefers-reduced-motion: reduce` 时关闭呼吸/扫光动画。
- 不改 JS/DOM、不改排版、不改 THOUGHT STREAM 结构，也不改 Agentmaster 的任何样式（遵循 `agentmaster/Agents.md` 的样式禁令）。
- 流式结束后 `is-streaming` 被移除，覆盖层消失：修复前后「最终态」截图逐像素一致（SHA-256 `4834087aab7fc02ad913900b710f5364e0f7116e640e02c8e0fd320c24829bbf`）。

## 3. 视觉对比

- `before-mid.png`：`20270101-05` 流式中（底部无明显模糊，仅原有扫光）。
- `after-mid.png`：`20270101-06` 同一场景（底部新行带渐进模糊与淡青蓝辉光，上方已生成的文字保持清晰）。
- `compare-crop.png`：同一区域的上下对照（Before / After，标注版本）；`before-crop.png` / `after-crop.png` 为原尺寸裁剪。

## 4. 性能与回归

- 移动视口 390×844 DPR2 + CPU 4×，主正文与 THOUGHT STREAM 同时流式 12s：
  - 加模糊后：正文渲染平均 2.04ms，长任务 2 次 / 117ms（最长 59ms），帧间隔 P50 21.4ms / P95 33.9ms。
  - 无模糊的同机制基线：正文平均 2.06ms，长任务 3 次 / 163ms（最长 60ms），P50 22.2ms / P95 38.4ms。
- 主正文单独（CPU 4×，25ms/4 字，6s）：平均 1.85ms，0 次长任务。
- 滚动跟随回归：用户上翻不拉回、滚回底部恢复跟随、完成后贴底（distance 0），无页面异常。
- 最终态截图（含完整回答）与修复前逐像素一致，说明模糊覆盖层不会残留到完成态。

## 5. 文件范围

- 本轮 PR 提交：`frontendciphertool/model/2_damoxing.css`、`docs/pr-assets/streaming-blur/`。
- 线上同轮（`20270101-05`）的 ChatUI/Agentmaster 性能优化已在上一提交 `8ede4f9` 中；本提交只加流式正文的视觉过渡，不改变其渲染调度。
