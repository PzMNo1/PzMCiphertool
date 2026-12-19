# Agent / 工程模式使用说明重做 — 验证记录

Ticket: 4b49411b7f6743bcf996a5c9aa050657
时间：2026-12-19 21:4x (Asia/Hong_Kong)

## 用户要求

Agent 模块使用说明只保留五个定位标注，工程模式使用说明同样如此：

1. 定位 AgentMaster 悬浮球：长按可以切换其他模块
2. 定位左上角 M 侧边栏收缩胶囊：点击展开侧边栏，切换其他模块、查看登录状态、搜索知识图谱
3. 定位中间顶上箭头：点击进入工程模式，可做 PPT、表格、建模、游戏等
4. 定位插件切换按钮：导入 Agent 插件
5. 定位聊天记录面板：预览和查看聊天记录

用户补充反馈：第二步、第三步原先有两个框——外层大定位框错位，内层贴合目标的定位框位置正确；要求**只去掉错位的外层框，保留贴合目标的定位框与高亮**。

## 线上部署

- 基线版本（Before）：`20261219-01`
- 最终部署版本（After）：`20261219-06`
- 已按用户要求直接线上部署，改动文件：
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.js`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/index.html`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/modules.js`
- 线上基线备份：`live-backup/20261219-212612/`（基线 01）；后续中间版本备份依次在 `live-backup/*-20261219-03/`、`*-20261219-04/`、`*-20261219-05/`
- 部署后（20261219-06）sha256：
  - `index.html` `366de52eed83c2183c331f7fabf44c893ba15f48875833946207e15cf276343b`
  - `modules.js` `f4ab5148ce01f0104485fe688e52690a5156998b27db45c59f8d5f36a263f1c1`
  - `shiyongshuoming.js` `d026315d5e50451a9501fd94bf89e52aa333cbe96dce5271f39cf86092313343`
- 线上校验：`index.html` 中 `CIPHERTOOL_ASSET_VERSION = '20261219-06'`；`shiyongshuoming.js?v=20261219-06` 返回新五步内容与 `hideBox` 配置。

## 采集条件

- 真实线上站点 `https://www.paomian233.com/index.html#damoxing`
- 未登录会话，欢迎页点击「使用说明」；`/api/*` 统一返回空成功响应；Service Worker 禁用
- 手机 430×932 CSS / DPR 2，桌面 1280×800 CSS / DPR 2
- 普通模式与工程模式分别采集；Before 与 After 使用同一脚本 `capture_guide.py`

## Before / After 状态对比

| 项目 | Before（20261219-01） | After（20261219-06） |
| --- | --- | --- |
| 说明步数（普通模式） | 6 步（交付物/风格/质量档/材料/输入/发送） | 5 步 |
| 说明步数（工程模式） | 6 步（同一旧集合） | 5 步（同一新集合） |
| 第 1 步 | 无目标（旧 `#agent-deliverable-select` 不存在） | 高亮 `#agent-orb`（AgentMaster 悬浮球） |
| 第 2 步 | 无目标（旧 `#agent-style-select` 不存在） | 说明 M 侧边栏胶囊；保留贴合胶囊的定位框与聚光高亮，隐藏错位的外层大框（透明边框、无外发光） |
| 第 3 步 | 无目标（旧 `.agent-segmented` 不存在） | 说明进入工程模式箭头；保留贴合箭头的定位框与聚光高亮，隐藏错位的外层大框 |
| 第 4 步 | `#attachment-add-btn`（旧内容） | 高亮 `#agent-plugin-btn`（插件切换） |
| 第 5 步 | `#user-input`（旧内容） | 高亮 `.chat-sidebar`（聊天记录面板） |
| 第 6 步 | `#send-message`（旧内容） | 无（说明只有五步） |
| 手机端聊天记录面板 | 目标在屏幕外，无法高亮；旧说明滚动导致 `chat-interface` 横向滚动 168px，隐藏面板被露出 | 第 5 步临时展开面板（`active`，x=170 / w=260）并高亮；关闭或切步后收起 |
| 手机端横向滚动 | 6/6 时 `chat-interface.scrollLeft=168` | 所有步骤 `scrollLeft=0` |
| 说明面板与高亮框 | 面板可能压住高亮框（第二步、第三步错位明显） | 高亮框完整包住目标且不被视口裁切；面板与高亮框留 14px 间距；整高目标（桌面聊天记录面板）面板改放左侧 |
| 说明面板内点击 | 会冒泡到全局点击监听 | 阻止冒泡，避免临时展开的聊天记录面板被“点击外部关闭”收起 |

## 部署后采集结果（20261219-06）

- 手机普通/工程模式：均为 5 步；第 2/3 步目标 `outline` 定位框存在且不会裁切，外层 spotlight 边框为 `rgba(0, 0, 0, 0)`（透明），外层 `box-shadow` 仅保留 9999px 遮罩（无外框/发光）；面板位于目标下方不重叠；第 5 步聊天记录面板展开（x=170、w=260），关闭后 `historyActive=false`、`historyToggleActive=false`、`chatInterfaceScrollLeft=0`。
- 桌面普通/工程模式：均为 5 步；第 2/3 步同上；第 1/4/5 步定位框与目标一致；第 5 步聊天记录面板（x=930、w=350）高亮，说明面板位于其左侧（x=548），不遮挡目标；`scrollLeft=0`。
- 页面无 JS 异常；经典区、知识图谱使用说明冒烟通过（见 `scripts/smoke_other_guides.py` 输出）。
- 悬浮球长按：手机触摸模拟（`Input.dispatchTouchEvent`）长按 700ms，普通页面与说明打开时均出现模块切换环（`.agent-orb-radial.is-open`）；长按阈值为 400ms，需按住后滑到目标模块松手。

## 代码改动

- `frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.js`
  - `GUIDE_SETS.agent.steps` 改为上述 5 个定位标注；工程模式复用同一说明集。
  - 第 2、3 步增加 `hideBox: true`：隐藏错位的外层大定位框（spotlight 边框与发光），保留目标自身的定位框（`.cipher-guide-active-target`）与聚光高亮（外部遮罩）。
  - `positionGuide` 调整：高亮框贴边目标不再被 16px 视口边距裁掉；说明面板与高亮框留 14px 间距，不遮挡目标；整高目标（如桌面聊天记录面板）面板改放左侧。
  - `syncChatHistoryReveal` / `hideRevealedChatHistory`：手机端聊天记录面板在对应步骤临时展开、离开或关闭时收起；仅在说明主动展开时收起。
  - 步骤滚动由 `block:center, inline:center` 改为 `block:nearest, inline:nearest`，避免隐藏面板/元素被横向滚动带出。
  - 说明面板点击 `stopPropagation`，避免触发全局“点击外部关闭聊天记录面板”监听。
- `frontendciphertool/index.html`、`frontendciphertool/modules.js`
  - 资源版本 `20261219-01` → `20261219-06`，确保刷新后加载新的 `shiyongshuoming.js`。
  - 这两个文件基于当前线上版本修改，因此与 `main` 的 diff 包含线上已有但尚未合并的改动。
- 未改动后端、接口与数据结构。

## 证据图片（After 均为 20261219-06）

- `before-after-mobile.jpg`：手机普通/工程模式第 1 步 Before vs After
- `before-after-desktop.jpg`：桌面普通/工程模式第 1 步 Before vs After
- `after-steps-mobile.jpg`：手机普通/工程模式五步全览
- `after-steps-desktop.jpg`：桌面普通/工程模式五步全览
