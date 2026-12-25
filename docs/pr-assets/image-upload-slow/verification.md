# 生图模式大 JPG 上传慢 / 未参考原图 / 气泡图片点不开

## 根因（线上版本 `20261222-09`）

1. **上传后「读取中」很久**：`frontendciphertool/model/main.js` 的 `prepareAttachmentsForModel()` 对大于 5 MB 的图片先调用
   `deepseekUploadAttachment()` 上传 DeepSeek Files API（`POST /api/crawler/deepseek/files`）。该 `await` 发生在用户消息显示、输入框清空之前，
   所以 8.4 MB 的 JPG 在移动网络上传期间按钮一直是「读取中」。作图模式并不需要这条上传链路。
2. **生成图没有参考上传图片**：作图模式只通过 `findAttachmentReferenceImage(preparedAttachments.imageParts)` 取参考图；
   8.4 MB 图片走 Files API 后只产生 `fileParts`（`file_id`），`imageParts` 为空，生图请求的 `referenceImage` 为空，只带上了文字附件清单。
   另外参考图优先级是「上一轮生成图 → 本轮上传图」，会话里已有生成图时新上传的图片也会被旧图盖过。
3. **消息气泡里的图片点不开**：`ChatUI.appendAttachmentSummary()` 只渲染不可点击的 `<span class="message-attachment-chip">`，
   历史附件对象（`HistoryManager.compactAttachment`）也只保存名称/大小/类型，没有预览地址。

## 改动

- `model/main.js`
  - 作图模式下的大图（>5 MB）改为浏览器本地压缩为有界 JPEG data URL（长边 ≤2048、≤4 MB 字符）作为生图参考图，
    不再等待 DeepSeek Files API 上传；同时跳过作图模式无用的 OCR 调用。
  - 本轮上传的参考图优先于本会话旧生成图；参考图来自新上传附件时，提示词不再误写“参考图来自上一轮用户要求”。
  - 为图片附件生成本地缩略预览（长边 ≤960、≤260 KB 字符），当前会话额外保留原图 blob URL 供“显示原图”。
- `model/ChatUI.js`
  - 气泡图片附件渲染为可点击按钮：显示缩略图 + 原文件名/大小，点击复用已有 `openLightbox()` 大图预览与“显示原图”。
  - 复用事件委托 `handleMediaClick()`，不改动其它消息媒体交互。
- `model/HistoryManager.js`
  - 附件持久化保留轻量 `previewUrl`（仅 base64 图片 data URL，≤420 KB 字符），不持久化临时 `viewUrl`；
    本地存储配额不足时按时间裁剪预览，避免历史写不进去。
- `model/2_damoxing.css`：新增气泡图片缩略图/按钮样式。
- `index.html`、`modules.js`：资源版本 `20261222-09` → `20261226-01`，并同步 `2_damoxing.css` 版本。

## 验证（真实线上页面，外部 AI 接口 mock）

测试物料：`IMG_20261226_030724.jpg`，8,735,913 bytes（页面显示 8.3 MB），与用户 8.4 MB 原图同量级；提示词
“给这个图的背景换个风格，建筑不变。要求层次突出。”；作图模式；手机 430×932 / DPR 2，桌面 1280×800 / DPR 1；
深色主题。`/api/crawler/deepseek/files` 以固定 2.5s 延迟模拟线上上传耗时，`/api/images/generations` 返回固定 mock 图片。

| 检查项 | Before 20261222-09 | After 20261226-01 |
| --- | --- | --- |
| `deepseek_files` 上传次数 | 1 | 0 |
| 点击后到用户消息出现（含 2.5s mock 上传延迟） | 3.50s 手机 / 3.35s 桌面 | 1.29s 手机 / 1.39s 桌面 |
| 生图请求 `referenceImage` | 无（false） | `data:image/jpeg;base64,...`，707,019 字符 |
| 生图 `size` | `auto`（默认 3:4 文本推断） | `2480x3312`（沿用参考图 3:4） |
| 消息气泡附件 | `SPAN`、无缩略图、不可点 | `BUTTON`、有缩略图、可点 |
| 点击气泡附件 | 无反应（无弹层） | 打开大图弹层，含「显示原图」 |
| 刷新后在历史中重新打开会话 | 仍为不可点纯文本 chip | 缩略图与点击预览保留 |

附加回归：

- 小图（113.8 KB JPG）作图模式：不调用 Files API，`referenceImage` 为原图 data URL（155,355 字符），气泡预览/恢复/点击均正常。
- 已有上一轮生成图的会话里再上传 8.3 MB JPG：生图请求使用新上传图（707,019 字符 JPEG），而不是上一轮生成图，Files API 0 次。
- 普通（非作图）模式 8.3 MB JPG：仍按既有逻辑调用 Files API 1 次，气泡缩略图可点开预览。
- `node --check` 通过：`model/main.js`、`model/ChatUI.js`、`model/HistoryManager.js`、`modules.js`。

## 视觉证据

- 手机：`before-after-mobile.jpg`
- 桌面：`before-after-desktop.jpg`

同一场景、同一测试 JPG、同一提示词；Before 为线上基线 `20261222-09`，After 为本次部署 `20261226-01`。

## 已知限制

- 修复前已经发出去的旧消息没有保存预览数据，仍只显示原有附件文本 chip；新发送的图片附件才有缩略图与点击预览。
- 大于 5 MB 的透明 PNG 在作图参考图/预览压缩时会铺白底并转 JPEG。
- 本次验证 mock 了 DeepSeek Files API、生图接口与后台任务接口，未消耗线上真实生图额度，也未实际验证上游模型对参考图的编辑效果；
  已确认前端发出的生图请求携带了参考图 data URL。

## 后续调整（2026-12-26 04:44 用户反馈）

用户查看提示词后明确要求“去掉参考图模板规则与附件清单模板，只保留用户原始要求和参考图”，不要额外的一堆提示词和规则。

- 参考图模式（含本轮上传附件）下生图提示词不再拼接：“参考图做局部精调/本轮修改”模板、附件清单 `<attachment_manifest>`/`<attachment_images>`、`【规则】` 段落，也不再向 prompt 追加 `【画幅】` 说明。
- 生图请求的 `prompt` 现在就是用户输入的原始文本；画幅仍通过 `size` 参数按参考图比例选择，模型/质量档参数不变（`gpt-image-2.6-sunburst`、`max`）。
- 线上资产版本 `20261226-01` → `20261226-02`。
- 复验（staging 与线上 `20261226-02`，同一 8.3 MB JPG、同一提示词）：生图请求 `prompt` 与用户输入完全一致（无模板/规则/附件清单/画幅说明），`referenceImage` 仍为 707,019 字符 data URL，`size` 仍为 `2480x3312`（按 3:4 测试图推导），`quality=max`；气泡预览、点击大图、刷新恢复仍正常，无 `pageerror`。

## 后续修复：第二次续图失败（2026-12-26 04:57）

现象：同一会话第二次生图（无新上传附件）在约 11 秒后报「图片生成失败: 图片生成接口没有返回图片」，线上任务
`job_2c8140163ee54371891f`、`job_210347dd627b4ed9b31b`、`job_acabe385b4d942ef86fb` 均为该错误；首轮上传图生图正常。

原因：续图时参考图是上一张生成图 `/api/images/generated/img_*.png`（2160×3840 PNG，约 9–10MB）。后端
`ImageGenerationServiceImpl.generatedImageDataUrl()` 会把原 PNG 整张转成 base64 data URL（约 13MB 字符）塞进上游
`/images/edits` 的 `images[].image_url`；上游在约 11 秒后返回 200 但不含图片，后端 `parseImages()` 为空抛出
「图片生成接口没有返回图片」。首轮上传的参考图是本地压缩后的 JPEG（~707KB 字符），所以正常。

修复：`main.js` 新增 `prepareGenerationReferenceImage()`，在发送前把任意参考图（上一轮生成图 URL、blob、大 data URL、http(s) URL）
在浏览器内压成有界 JPEG data URL（长边 ≤2048、≤4M 字符）；对 `/api/images/generated/` 优先走服务端 1600px JPEG 预览
（`?preview=1`），失败再回退原图。`ImageGenerationClient.prepareRequest()` 与 `generateImage()` 都使用压缩后的参考图。

- 线上资源版本 `20261226-02` → `20261226-03`。
- staging mock 验证：第二轮请求命中 `?preview=1` 1 次；生图 payload `prompt="建筑整体换成玻璃拟态"`（原始输入）、
  `size=2160x3840`、`quality=max`，`referenceImage` 为 JPEG data URL（83,559 字符），不再是生成图相对 URL。
- 线上实时验证（seed 使用真实生成图 `/api/images/generated/img_55d45602fbab41109194827af5b740ab.png`，生图接口 mock）：
  真实 9.8MB PNG 经服务端 1600px 预览在浏览器压成 487,607 字符 JPEG data URL；`prompt` 仍为原始输入，
  `size=2160x3840`，`quality=max`，无 pageerror。
- 本次未消耗线上真实生成额度，第二次续图的真实上游结果需要用户实际再试确认。
