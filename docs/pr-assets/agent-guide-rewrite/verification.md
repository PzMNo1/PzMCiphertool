# Agent / 工程模式使用说明重做 — 验证记录

Ticket: 4b49411b7f6743bcf996a5c9aa050657
时间：2026-12-19 21:5x (Asia/Hong_Kong)

## 用户要求

Agent 模块使用说明只保留五个定位标注，工程模式使用说明同样如此：

1. 定位 AgentMaster 悬浮球：长按可以切换其他模块；**说明第一步自动展示长按后的模块展开效果**
2. 定位左上角 M 侧边栏收缩胶囊：点击展开侧边栏，切换其他模块、查看登录状态、搜索知识图谱
3. 定位中间顶上箭头：点击进入工程模式，可做 PPT、表格、建模、游戏等
4. 定位插件切换按钮：导入 Agent 插件
5. 定位聊天记录面板：预览和查看聊天记录；手机端自动展开聊天记录面板

用户补充反馈：

- 第二步、第三步原先有两个框——外层大定位框错位，内层贴合目标的定位框位置正确；要求**只去掉错位的外层框，保留贴合目标的定位框与高亮**。
- 第一步要像第五步手机端展开聊天记录那样，自动展示长按后的模块展开效果。
- 每次进入页面第一次点「使用说明」时，第一步面板不要先在顶部闪一下再跳走。

## 线上部署

- 基线版本（Before）：`20261219-01`
- 最终部署版本（After）：`20261219-09`
- 已按用户要求直接线上部署，改动文件：
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.js`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.css`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/agentmaster/agentmaster.js`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/index.html`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/modules.js`
- 线上基线备份：`live-backup/20261219-212612/`（基线 01）；后续中间版本备份均在 `live-backup/*-20261219-0x/`
- 部署后（20261219-09）sha256：
  - `index.html` `e398a8575cf8ddd92c1c100821f9acdf0131fe21804b51117690ba32f56276ee`
  - `modules.js` `10535ca724566d19b454a92d275617dbfa2b2d53c99cdab2ffbcffae7d8107a6`
  - `cipher/shiyongshuoming/shiyongshuoming.js` `f261f7566d063abbbc4bd361fd409298b044ba4e89762fc27394c11c50fc8507`
  - `cipher/shiyongshuoming/shiyongshuoming.css` `1c9eb076d8d3189d4018ea949a444d682eb4e86abfd821384636c4ffa56eff2d`（z-index 13000）
  - `agentmaster/agentmaster.js` `2928de80657f8476f7906cae9089086de4c1dd9fc9b9b0cdba70cfc3234c742f`（新增 `pzm:orb-radial-demo` 事件）
- 线上校验：`index.html` 中 `CIPHERTOOL_ASSET_VERSION = '20261219-09'`；`shiyongshuoming.js?v=20261219-09` 返回新五步内容与 `hideBox` 配置；`agentmaster.js?v=20261219-09` 包含 `pzm:orb-radial-demo`；`shiyongshuoming.css?v=20261219-09` 中 `.cipher-guide` 为 `z-index: 13000`。

## 采集条件

- 真实线上站点 `https://www.paomian233.com/index.html#damoxing`
- 未登录会话，欢迎页点击「使用说明」；`/api/*` 统一返回空成功响应；Service Worker 禁用
- 手机 430×932 CSS / DPR 2，桌面 1280×800 CSS / DPR 2
- 普通模式与工程模式分别采集；Before 与 After 使用同一脚本 `capture_guide.py`

## Before / After 状态对比

| 项目 | Before（20261219-01） | After（20261219-08） |
| --- | --- | --- |
| 说明步数（普通模式） | 6 步（交付物/风格/质量档/材料/输入/发送） | 5 步 |
| 说明步数（工程模式） | 6 步（同一旧集合） | 5 步（同一新集合） |
| 第 1 步 | 无目标（旧 `#agent-deliverable-select` 不存在） | 自动展开径向模块菜单（长按效果），说明面板位于展开菜单上方且不遮挡菜单；下一步/关闭时自动收起 |
| 第 2 步 | 无目标（旧 `#agent-style-select` 不存在） | 说明 M 侧边栏胶囊；保留贴合胶囊的定位框与聚光高亮，隐藏错位的外层大框 |
| 第 3 步 | 无目标（旧 `.agent-segmented` 不存在） | 说明进入工程模式箭头；保留贴合箭头的定位框与聚光高亮，隐藏错位的外层大框 |
| 第 4 步 | `#attachment-add-btn`（旧内容） | 高亮 `#agent-plugin-btn`（插件切换） |
| 第 5 步 | `#user-input`（旧内容） | 高亮 `.chat-sidebar`（聊天记录面板）；手机端自动展开面板 |
| 第 6 步 | `#send-message`（旧内容） | 无（说明只有五步） |
| 手机端聊天记录面板 | 目标在屏幕外，无法高亮；旧说明滚动导致 `chat-interface` 横向滚动 168px，隐藏面板被露出 | 第 5 步临时展开面板（`active`，x=170 / w=260）并高亮；关闭或切步后收起 |
| 手机端横向滚动 | 6/6 时 `chat-interface.scrollLeft=168` | 所有步骤 `scrollLeft=0` |
| 首次打开说明 | 面板先在默认位置闪一下再跳到目标附近 | 同步调用 `positionGuide`，首次打开即处于最终位置，无跳动 |
| 说明面板与高亮框 | 面板可能压住高亮框（第二步、第三步错位明显） | 高亮框完整包住目标且不被视口裁切；面板与高亮框留 14px 间距；整高目标（桌面聊天记录面板）面板改放左侧 |

## 部署后采集结果（20261219-09）

- 第 1 步：`#agent-orb-radial.is-open` 为 true（普通/工程模式、手机/桌面）；说明面板位于展开菜单上方（手机 x=54 y=472、bottom=641，菜单 top=655；桌面 x=904 y=315、bottom=488，菜单 top=502），不重叠；`z-index=13000` 位于径向菜单之上；切到第 2 步和关闭说明后径向菜单关闭。
- 第 2/3 步：目标 outline 定位框存在；外层 spotlight 边框透明、box-shadow 仅保留 9999px 遮罩（无外框/发光）；面板位于目标下方不重叠。
- 第 4 步：`#agent-plugin-btn` 高亮框正常。
- 第 5 步：手机端聊天记录面板展开（x=170、w=260），说明面板位于顶部不遮挡菜单；关闭后 `historyActive=false`、`historyToggleActive=false`、`chatInterfaceScrollLeft=0`。桌面聊天记录面板高亮，说明面板位于其左侧（x=548），不遮挡目标。
- 首次打开无位置闪烁：点击后同一同步任务内面板已设置内联 `top/left` 到最终位置（`probe_flash.py`）。
- 页面无 JS 异常；经典区、知识图谱使用说明冒烟通过（见 `scripts/smoke_other_guides.py` 输出）。
- 悬浮球真实触摸长按：手机触摸模拟（`Input.dispatchTouchEvent`）长按 700ms，普通页面与说明打开时均出现模块切换环（`.agent-orb-radial.is-open`）；说明第一步的展开效果通过 `pzm:orb-radial-demo` 事件自动展示。

## 代码改动

- `frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.js`
  - `GUIDE_SETS.agent.steps` 改为上述 5 个定位标注；工程模式复用同一说明集。
  - 第一步通过 `pzm:orb-radial-demo` 自定义事件自动打开/关闭径向模块菜单；说明面板放在展开菜单上方（空间不足时改放左右侧），关闭或切换步骤时收起菜单。
  - 第二、三步配置 `hideBox: true`：隐藏错位的外层大定位框（spotlight 边框/发光），保留目标自身定位框（`.cipher-guide-active-target`）与聚光高亮。
  - `positionGuide`：高亮框贴边目标不再被 16px 视口边距裁切；说明面板与高亮框留 14px 间距；整高目标把面板改放左侧；`renderStep` 中先同步调用 `positionGuide`，修复首次打开时面板在默认位置闪一下的问题。
  - `syncChatHistoryReveal` / `hideRevealedChatHistory`：手机端聊天记录面板在对应步骤临时展开、离开或关闭时收起。
  - 步骤滚动由 `block:center, inline:center` 改为 `block:nearest, inline:nearest`。
  - 说明面板点击 `stopPropagation`，避免触发全局“点击外部关闭聊天记录面板”监听。
- `frontendciphertool/agentmaster/agentmaster.js`：新增 `pzm:orb-radial-demo` 事件监听，用于在使用说明第一步演示径向模块菜单；不影响真实长按行为。
- `frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.css`：`.cipher-guide` 的 `z-index` 由 10000 提升到 13000，使说明面板位于径向菜单（12000）之上。
- `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本 `20261219-01` → `20261219-08`；同步更新 `shiyongshuoming.css` 版本号。这些文件以当前线上版本为基线，因此与 `main` 的 diff 包含线上已有但尚未合并的改动。
- 未改动后端、接口与数据结构。

## 证据图片（After 均为 20261219-09）

- `before-after-mobile.jpg`：手机普通/工程模式第 1 步 Before vs After
- `before-after-desktop.jpg`：桌面普通/工程模式第 1 步 Before vs After
- `after-steps-mobile.jpg`：手机普通/工程模式五步全览
- `after-steps-desktop.jpg`：桌面普通/工程模式五步全览
