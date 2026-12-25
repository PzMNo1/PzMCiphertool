# Agent / Agentmaster 输入框已有文字时不再激活语音 — 验证记录

日期：2026-12-26 HKT
线上站点：https://www.paomian233.com/index.html#damoxing

## 用户可见结果

- Agent 模块输入框（`#user-input`）已有文字时，长按不再激活语音（不出现语音 HUD、不进入录音、不请求 ASR、输入内容不变）；空输入或只有空白字符时，长按语音仍按原逻辑录音并在松手后转写。
- 用户追加反馈「agentmaster也需要改」后，Agentmaster 输入框（`#agent-textarea`）也应用同样的空内容守卫：已有文字时长按不激活语音，空输入/纯空格仍可正常录音转写。

## 原因与改动

两处输入框的长按语音实现都在 `pointerdown` 无条件启动 550ms 长按计时器，启动录音函数也未检查输入内容，因此已有文字时仍会进入语音流程。

`frontendciphertool/model/main.js`（Agent）与 `frontendciphertool/agentmaster/agentmaster.js`（Agentmaster）分别在三处补充 `value.trim()` 判断：

- `pointerdown`：已有文字时直接返回，不启动计时器，不阻止原生的光标定位、选词与右键菜单；
- 长按计时器触发时：若按住期间已出现文字则放弃；
- `beginAgentVoiceInput()` / `beginVoiceInput()` 入口：再次兜底，已有文字不创建录音客户端。

资源版本分两步更新：

- 20261226-03 → 20261226-04：修复 Agent 输入框；
- 20261226-04 → 20261226-05：追加修复 Agentmaster 输入框，`index.html` 与 `modules.js` fallback 版本同步更新。

## Before / After 证据

### Agent 输入框

场景：线上手机视口 430×932 CSS / DPR 2、深色主题；先在 Agent 输入框输入「已有文字」，再用 CDP 触摸事件长按 1.3 秒后松手。mock 麦克风与 `/api/speech/asr` 返回固定文本「语音测试文本」。

- **Before（线上 `20261226-03`，首次部署前）**：`before-hold-text.png`、`before-released-text.png`
  - 长按中：`#voice-gesture-layer` 为 `voice-gesture is-open is-recording`，`#user-input.readOnly === true`，placeholder 被清空，开始录音；
  - 松手后：发出 1 次 `/api/speech/asr` 请求，输入框值变为「已有文字 语音测试文本」。
- **After（线上 `20261226-04`，首次部署）**：`after-hold-text.png`、`after-released-text.png`
  - 长按中：无 `#voice-gesture-layer`，`#user-input.readOnly === false`，输入框保留「已有文字」，无 ASR 请求；
  - 松手后：输入框仍为「已有文字」。
- 对比图：`before-after-mobile.png`。

### Agentmaster 输入框

场景：同一线上页面、手机 430×932 CSS / DPR 2、深色主题；点击悬浮球打开 Agentmaster，在输入框输入「已有文字」后长按 1.3 秒再松手；ASR mock 同上。

- **Before（线上 `20261226-04`，Agentmaster 修复前）**：`before-agentmaster-hold-text.png`、`before-agentmaster-released-text.png`
  - 长按中：出现语音 HUD，`#agent-textarea.readOnly === true`，开始录音；
  - 松手后：发出 1 次 `/api/speech/asr` 请求，输入框变为「已有文字 语音测试文本」，并出现「语音已转为文字。登录后才能发送给 Agentmaster。」提示。
- **After（线上 `20261226-05`，本次部署）**：`after-agentmaster-hold-text.png`、`after-agentmaster-released-text.png`
  - 长按中：无语音 HUD，`readOnly === false`，输入框保留「已有文字」，无 ASR 请求；
  - 松手后：输入框仍为「已有文字」，聊天区无新增提示。
- 对比图：`before-after-agentmaster-mobile.png`。

## 自动化回归（最终线上 `20261226-05`）

环境：Playwright Chromium（`/srv/wxbot/tools/shotvenv`），手机 430×932 / DPR 2 / touch 与桌面 1280×800；`service_workers=block`；fake mic；`/api/speech/asr` 固定返回「语音测试文本」。两组脚本各 7 项，全部通过；所有用例无 `pageerror`，请求到的脚本带 `?v=20261226-05`。

### Agent 输入框（`evidence/after/verify-05/results.json`）

| # | 场景 | 结果 |
|---|---|---|
| 1 | 手机：键盘真实输入「已有文字」后长按 1.3s | 通过：无 HUD、非只读、值不变、ASR 0 次 |
| 2 | 手机：空输入长按 1.3s 后松手 | 通过：HUD 进入 `is-recording`、只读；ASR 1 次；值变为「语音测试文本」 |
| 3 | 手机：纯空格输入长按 1.3s 后松手 | 通过：按空输入处理，ASR 1 次，值变为「语音测试文本」 |
| 4 | 手机：已有文字短按/右键 contextmenu | 通过：不触发语音，输入框可编辑，`contextmenu` 未被 `preventDefault()` |
| 5 | 手机：按下时为空，长按计时器触发前出现文字 | 通过：不启动语音，无 HUD、ASR 0 次、值不变 |
| 6 | 桌面：鼠标长按已有文字的输入框 1.3s | 通过：无 HUD、非只读、值不变、ASR 0 次 |
| 7 | 桌面：鼠标长按空输入 1.3s 后松开 | 通过：HUD 录音、ASR 1 次、值变为「语音测试文本」 |

### Agentmaster 输入框（`evidence/after/agentmaster-verify/results.json`）

| # | 场景 | 结果 |
|---|---|---|
| 1 | 手机：键盘真实输入「已有文字」后长按 1.3s | 通过：无 HUD、非只读、值不变、ASR 0 次、无发送/登录提示 |
| 2 | 手机：空输入长按 1.3s 后松手 | 通过：HUD `is-recording`、只读；ASR 1 次；值变为「语音测试文本」并出现未登录提示 |
| 3 | 手机：纯空格输入长按 1.3s 后松手 | 通过：按空输入处理，ASR 1 次，值变为「语音测试文本」 |
| 4 | 手机：已有文字短按/右键 contextmenu | 通过：不触发语音，输入框可编辑，`contextmenu` 未被 `preventDefault()` |
| 5 | 手机：按下时为空，计时器触发前出现文字 | 通过：不启动语音，无 HUD、ASR 0 次、值不变 |
| 6 | 桌面：鼠标长按已有文字的输入框 1.3s | 通过：无 HUD、非只读、值不变、ASR 0 次 |
| 7 | 桌面：鼠标长按空输入 1.3s 后松开 | 通过：HUD 录音、ASR 1 次、值变为「语音测试文本」 |

## 改动文件与部署

本工单实际改动：

- `frontendciphertool/model/main.js`：Agent 输入框三处空内容守卫；
- `frontendciphertool/agentmaster/agentmaster.js`：Agentmaster 输入框三处空内容守卫；
- `frontendciphertool/index.html`：资源版本 `20261226-03` → `20261226-04` → `20261226-05`（最终 05）；
- `frontendciphertool/modules.js`：fallback `loadVersion` 同步更新到 `20261226-05`。

线上目录 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool` 已更新 `model/main.js`、`agentmaster/agentmaster.js`、`index.html`、`modules.js`。备份：

- `live-backup/`：20261226-03 的 `index.html`、`modules.js`、`model/main.js`；
- `live-backup/20261226-04/`：追加 Agentmaster 修改前的 `index.html`、`modules.js`、`model/main.js`、`agentmaster/agentmaster.js`。

`node --check` 通过（`model/main.js`、`agentmaster/agentmaster.js`、`modules.js`）。线上与本分支文件逐字节一致（sha256）：

- `model/main.js`：`c4a600c781a9cb93897b8978d8acd02ee64e2cd0ae7b8950c4237b04a390b8c9`
- `agentmaster/agentmaster.js`：`b92bc975b5f47ccd18126a1d5edef94b68314726d0dfd25a5afbb9410762f48a`
- `index.html`：`2c873ceccadc250f199b4cab1fb5a0a7da1ec6c9f6d1e101f32c37ffcdeed526`
- `modules.js`：`fe48e8e9de8e826b14c6191628fc52212b18f9d7c1ddfe2960f47f69a6039afc`

## 说明 / 限制

- 仓库 `main` 尚未包含线上已有的许多前端改动；本分支文件以当前线上版本为基线，因此与 `main` 的 diff 会包含线上已有但尚未合并进 `main` 的改动。
- 当前线上 `index.html` 同时包含另一项并行的背景样式更新（`0_zhuyeyangshi.css?v=20261226-05`）；本分支已保留该引用，没有修改背景样式文件。
- 本次 ASR 使用固定 mock 验证交互，未依赖真实麦克风/ASR 服务。Agentmaster 未登录时的转写回填与登录提示沿用原行为；已登录时松手自动发送的行为未改动。
