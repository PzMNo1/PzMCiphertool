# Harness 隔离、后台运行与界面恢复验证（2027-01-01）

> 历史记录：本文件记录 2027-01-01 补充（三）完成时（资源版本 `20270101-03`）的验证；随后补充（四）已按用户要求移除独立工具卡，工具调用统一在 THOUGHT STREAM 中展示。当前行为与对比见 `docs/pr-assets/streaming-thought/`。

## 场景

在「深度研究Pro」下发送「帮我做一个深度研究分析，比较两个方向。」，分别在修复前（线上资源版本 `20270101-02` 的快照）与修复后（线上 `20270101-03`）执行：

1. 选中深度研究Pro并发送；检查后台任务提交载荷、AGENT RUN 状态条、工具卡与 THOUGHT STREAM。
2. 刷新页面回到同一会话；检查当前 Harness 与恢复出来的 AGENT RUN 面板、状态条、工具卡和 THOUGHT STREAM。
3. （修复后）在「快速回答」下发送；确认它仍在页面内执行（后台任务 POST 0 次）。

模型、路由、搜索与后台任务响应在 Playwright 网络层固定 mock；页面脚本、AgentRuntime、ChatUI、AgentJobClient（线上）与 DOM 为真实线上版本。未使用真实模型、搜索、账号或用户数据。

## 结果

| 检查 | 修复前（20270101-02） | 修复后（20270101-03） |
| --- | --- | --- |
| 后台任务载荷中的 Harness | 无 `harness` 字段 | `deep` |
| 刷新后的当前 Harness | `quick`（快速回答，选择丢失） | `deep`（深度研究Pro，保留） |
| 刷新后 Harness 面板高亮 | 快速回答 | 深度研究Pro |
| 刷新后 AGENT RUN 面板 | 有 | 有 |
| 刷新后 AGENT RUN 状态条 | 有 | 有 |
| 刷新后可见工具卡 | 0（卡片被隐藏） | 1 |
| 刷新后 THOUGHT STREAM 行数 | 1 | 4（PLAN/ACT 行） |
| 快速回答提交后台任务 | — | 0 次（仍在页面执行） |

截图：`before-*` 为修复前，`after-*` 为修复后；同一 1440×950 桌面视口、深色主题、同一测试提示词。

## 变更要点

- 每个会话独立记忆 Harness（`localStorage`，按账号作用域分键）；打开会话时从会话记录或历史 `agent_run.harness` 恢复；旧版本没有 `harness` 记录的会话默认回到「深度研究」，新会话仍默认「快速回答」。
- 非对话 Harness（深度研究、深度研究Pro）一律提交后台任务（`/api/agent-jobs`），载荷携带所选 Harness；后台进程 `run-job.js` 按该 Harness 执行，旧客户端未带 Harness 时回退「深度研究」。
- 后台进程新增 THOUGHT STREAM 事件（`appendAgentThought`，按流式 key 合并并节流写入 `state.json`）；前端 `AgentJobClient` 回放并写入 THOUGHT STREAM。
- 深度研究/深度研究Pro 的 AGENT RUN 面板中工具卡不再隐藏；刷新和回来后继续显示。
- 快速回答保持在页面内执行；THOUGHT STREAM 面板在无思考内容时仍显示（占位文案「本次运行没有记录思考过程」）。

## 说明与限制

- `frontendciphertool/modules.js`、`AgentJobClient.js` 和 `backendcipher/agentworker/run-job.js` 是线上运行版本中存在、但本 PR 分支基线 main 尚未包含的文件；本次后台任务与 THOUGHT STREAM 的改动已在线上文件完成并验证，未加入本 PR 分支，以免把整套后台任务基础设施带进本 PR。
- 旧会话没有保存 `harness` 记录时无法区分原先的「深度研究」与「深度研究Pro」，统一回退到「深度研究」；用户重新选择一次「深度研究Pro」后，该会话会记住选择。
