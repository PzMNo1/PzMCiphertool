# Agent 输入框已有文字时不再激活语音 — 验证记录

日期：2026-12-26 HKT
线上站点：https://www.paomian233.com/index.html#damoxing

## 用户可见结果

Agent 模块输入框（`#user-input`）已有文字时，长按不再激活语音（不出现语音 HUD、不进入录音、不请求 ASR，输入内容保持不变）；空输入或只有空白字符时，长按语音仍按原逻辑录音并在松手后转写。

## 原因

`frontendciphertool/model/main.js` 的 `setupAgentInputVoice()` 在 `pointerdown` 时无条件启动 550ms 长按计时器，`beginAgentVoiceInput()` 也没有检查输入框内容，所以已有文字时仍会进入语音流程。此次在以下三处都加了 `input.value.trim()` 判断：

- `pointerdown`：已有文字时直接返回，不启动计时器、不阻止原生的光标定位/选词/右键菜单；
- 长按计时器触发时：若按住期间已出现文字则放弃；
- `beginAgentVoiceInput()` 入口：再次兜底，已有文字不创建录音客户端。

## Before / After 证据

同一场景：线上手机视口 430×932 CSS / DPR 2、深色主题，先在 Agent 输入框输入「已有文字」，再通过 CDP 触摸事件长按输入框 1.3 秒，然后松手。mock 麦克风与 `/api/speech/asr` 返回固定文本「语音测试文本」。

- **Before（线上资源版本 `20261226-03`，本次部署前）**：
  - 截图：`before-hold-text.png`、`before-released-text.png`
  - 长按中：`#voice-gesture-layer` 为 `voice-gesture is-open is-recording`，`#user-input.readOnly === true`，placeholder 被清空，开始录音；
  - 松手后：发出 1 次 `/api/speech/asr` 请求，输入框值变为「已有文字 语音测试文本」，状态提示「语音已转为文字，发送前请先登录」。
- **After（线上资源版本 `20261226-04`，本次部署）**：
  - 截图：`after-hold-text.png`、`after-released-text.png`
  - 长按中：无 `#voice-gesture-layer`，`#user-input.readOnly === false`，输入框仍显示「已有文字」，无 ASR 请求；
  - 松手后：输入框保持「已有文字」，无 HUD，无 ASR 请求。

对比图：`before-after-mobile.png`。

## 自动化回归（线上 `20261226-04`，全部通过）

环境：Playwright Chromium（`/srv/wxbot/tools/shotvenv`），手机 430×932 / DPR 2 / touch 与桌面 1280×800；`service_workers=block`；fake mic；`/api/speech/asr` 固定返回「语音测试文本」。结果保存于工作目录 `evidence/after/verify/results.json`（运行日志 `run.log`）。

| # | 场景 | 结果 |
|---|---|---|
| 1 | 手机：键盘真实输入「已有文字」后长按 1.3s | 通过：无 HUD、非只读、值不变、ASR 0 次 |
| 2 | 手机：空输入长按 1.3s 后松手 | 通过：HUD 进入 `is-recording`、只读；ASR 1 次；值变为「语音测试文本」 |
| 3 | 手机：纯空格输入长按 1.3s 后松手 | 通过：按空输入处理，ASR 1 次，值变为「语音测试文本」 |
| 4 | 手机：已有文字短按/右键 contextmenu | 通过：不触发语音，输入框可编辑，`contextmenu` 未被 `preventDefault()` |
| 5 | 手机：按下时为空，长按计时器触发前出现文字 | 通过：计时器触发后不启动语音，无 HUD、ASR 0 次、值不变 |
| 6 | 桌面：鼠标长按已有文字的输入框 1.3s | 通过：无 HUD、非只读、值不变、ASR 0 次 |
| 7 | 桌面：鼠标长按空输入 1.3s 后松开 | 通过：HUD 录音、ASR 1 次、值变为「语音测试文本」 |

所有用例均无 `pageerror`；页面上请求到的脚本为 `modules.js?v=20261226-04` 与 `model/main.js?v=20261226-04`。

## 改动文件与部署

- `frontendciphertool/model/main.js`：三处空内容守卫（详见上）。
- `frontendciphertool/index.html`：资源版本 `20261226-03` → `20261226-04`（index 内 4 处）。
- `frontendciphertool/modules.js`：fallback `loadVersion` `20261226-03` → `20261226-04`。
- 线上目录 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool` 已更新以上三个文件；旧文件备份在工作目录 `live-backup/`（`index.html`、`modules.js`、`model/main.js`）。
- `node --check frontendciphertool/model/main.js` 通过。
- 线上与本分支文件逐字节一致（sha256）：
  - `model/main.js`：`c4a600c781a9cb93897b8978d8acd02ee64e2cd0ae7b8950c4237b04a390b8c9`
  - `index.html`：`81a484de0385d79f0eb44f3a737bbbc0045dc95f13370e102dd2fce10e869812`
  - `modules.js`：`f2392dc68bce1c055aa073adf7e0b054422963dffa80cb33ed00e4e3d27834eb`

## 说明 / 限制

- 本次仅改 Agent 模块（`model/main.js` 的 `#user-input`），未改 Agentmaster（`#agent-textarea`）；两者是不同输入框与状态机，符合 `model/Agents.md` 的“不混淆 agentmaster 和 model”约束。
- 仓库 `main` 尚未包含线上已有的许多前端改动；本分支的 `index.html`、`modules.js`、`model/main.js` 以当前线上版本为基线，因此与 `main` 的 diff 会包含线上已有但尚未合并进 `main` 的改动；本工单实际改动为上述三处空内容守卫与版本号。
- 本次 ASR 使用固定 mock 验证交互，未依赖真实麦克风/ASR 服务。
