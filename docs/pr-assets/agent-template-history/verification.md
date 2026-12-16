# Agent 未登录示例会话恢复为完整 txt 模板验证记录

- 基线：上一版（`20261216-21`）把未登录示例会话写成了三条两句话的摘要占位内容，用户记忆中带研报、表格、图表和图片的历史记录丢失。
- 本次线上资源版本：`modules.js?v=20261216-23`，`model/main.js?v=20261216-23`；模板资产版本参数 `20261216-01`。
- 修改文件：
  - 线上 `frontendciphertool/model/main.js`：
    - 恢复从 `./model/agent/agent-template-nobel-chemistry.txt`、`agent-template-esports-hotel.txt`、`agent-template-stm32-shuttle.txt` 读取完整导出文件的逻辑，使用已有 `parseChatExportText` 解析全部消息（含表格、图表、引用、Agent Run、`[生成图片]` 数据）。
    - 恢复首页历史列表直接展示三条模板会话（标题/时间来自 txt），点击后通过 `displayMessageFromHistory` 渲染完整对话；搜索框可按标题或正文过滤模板。
    - 清理旧版本写入 `chatHistory::guest` 的三条摘要占位记录；不再把模板写入 localStorage（模板仅从 txt 读取）。
    - 适配手机端历史面板/系统返回键层级（打开模板会替换为会话层并关闭侧栏）。
  - 仓库 `frontendciphertool/model/main.js`：同步移植完整模板加载/渲染逻辑；新增三个模板 txt 文件。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本更新为 `20261216-23`。
  - 线上旧文件备份：`live-backup-20261216-template-restore/`。
- 交互说明：未登录时展示三条完整示例会话，不再显示摘要占位回复；示例内容与 `model/agent/agent-template-*.txt` 导出文档一致。

## Before / After

同一场景：未登录状态点击历史侧栏「今年诺贝尔化学奖的获奖工作」。

- Before：摘要占位回复「示例会话梳理今年诺贝尔化学奖的获奖工作……」。
- After：完整研报正文、10 个表格、12 个图表/可视化、引用角标与 Agent Run 面板。
- 附加截图：`agent-template-stm32-image.png`（STM32 时空穿梭机爆炸图真实图片）、`agent-template-history-list.png`（历史侧栏三条模板）。

对比图：`before-after-agent-template-history.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390×844 手机触屏上下文执行：

- 打开历史侧栏后显示 3 条完整模板会话标题（来自 txt），点击切换三条均可正常加载。
- 诺贝尔化学奖模板：2 条消息，正文约 2.45 万字符，10 个表格、12 个图表/可视化。
- STM32 时空穿梭机模板：2 条消息，包含 1 张真实生成图片（data:image/jpeg 渲染成功）。
- 电竞酒店模板：2 条消息，正文约 2.25 万字符，6 个表格、12 个图表/可视化。
- 模板点击后自动关闭侧栏、写入会话历史层级；无 JS 异常；搜索过滤与返回首页面板正常。
