# 默认快速回答（DeepSeek 网页版式日常聊天）验证记录

## 场景与版本

- **日期**：2027-01-01（HKT）
- **场景**：M Agent 对话，输入「帮我看一下最近的科技新闻，用两点概括。」
- **视口 / 主题**：1440×950 桌面端，深色主题，全新浏览器上下文，Service Worker 禁用。
- **Before**：改动前线上资源版本 `20261231-10`；默认 Harness 为「交付链路」。为对比快速回答界面，基准截图是在插件切换中**手动选中**「快速回答」后采集的（见 `before-plugin-panel-desktop.png` 与 `before-quick-chat-desktop.png`）。
- **After**：本 PR 分支已部署线上，资源版本 `20270101-01`；默认 Harness 为「快速回答」，未手动切换（见 `after-plugin-panel-desktop.png` 与 `after-quick-chat-desktop.png`）。
- **说明**：仓库 `main` 的 `index.html` 尚无 `CIPHERTOOL_ASSET_VERSION` 字段，因此本 PR 不包含版本 bump；线上版本号在部署时单独维护。与上次逻辑区补充相同，本 PR 只包含代码与证据文件。

## 模型与搜索数据

为让 Before/After 场景和视觉结果可复现，测试在浏览器网络层固定了 `/api/chat/completions` 与 `/api/crawler/deepseek/search` 的响应；账号、历史、用量与后台任务接口也都使用本地 mock。**页面代码、模块加载、AgentRuntime、ChatUI 和 DOM 渲染执行的均为真实线上版本 / PR 分支代码**，没有使用真实模型、搜索、账号或用户数据。最终回答中的「示例」「模拟」字样即为此测试数据。

## 界面结果

### Before（`20261231-10`，手动选中快速回答）

- 插件面板默认激活「交付链路」。
- 快速回答仍会先调用路由 + 计划（工具候选 14 个），然后显示 **AGENT RUN** 面板、运行状态条和 THOUGHT STREAM；正文下方是最终回答。
- DOM 快照：`agentRunPanels=1`，`agentRunStatus` 可见（「运行完成」），THOUGHT STREAM 13 行，工具调用卡 0 张（此时卡片在 AGENT RUN 面板内部，处于隐藏状态）。

### After（`20270101-01`，默认快速回答）

- 插件面板默认激活「快速回答」，副标题改为「日常聊天：先思考，必要时联网搜索」。
- 不再调用路由与计划模型，也跳过研究交付契约/专家面板；工具只提供 `deepseek_search` 与 `read_webpage`（共 2 个）。
- 不再创建 AGENT RUN 面板、状态条与独立工具卡片；内部思考和工具调用只进入 **THOUGHT STREAM**，正文只显示最终回答。本轮模型请求共 2 次（工具调用 + 最终回答），路由请求 0 次。
- DOM 快照：`agentRunPanels=0`，无 `.agent-run-status`，THOUGHT STREAM 7 行，工具卡 0 张。

## 其他检查

- 刷新页面后历史消息恢复：`agent_run.harness` 保存为 `{id:"quick", chat:true, allowedTools:["deepseek_search","read_webpage"]}`；恢复后无 AGENT RUN 面板/状态条/独立工具卡，THOUGHT STREAM 7 行（见 `after-quick-chat-history-desktop.png`）。
- 切回「交付链路」：AGENT RUN 面板与状态条仍正常出现，路由请求正常发起（无回归）。
- 快速回答下 `AgentRuntime.decideContract()` 直接返回 `tier:"chat"` 且不调用模型客户端；后台任务客户端路径在 `/api/agent-jobs` 可用时也不会提交快速回答任务（发送 0 次 POST）。
- 直接回答且没有思考/工具调用时，正文正常输出，无多余 AGENT RUN；`node --check` 通过全部 6 个改动文件。
- 至少覆盖一次「思考 → 搜索工具 → 工具结果 → 最终回答」的快速回答完整流程，以及一次绕过工具的直接回答流程。

## 证据文件

- `before-plugin-panel-desktop.png` / `after-plugin-panel-desktop.png`
- `before-quick-chat-desktop.png` / `after-quick-chat-desktop.png`
- `after-quick-chat-history-desktop.png`
- `capture.json`
