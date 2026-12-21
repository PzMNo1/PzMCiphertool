# 工程模式接入 super-agent 全架构（工单 / 评估 / 延续）验证记录

## 变更概述
- 控制面（后端 `AgentJobServiceImpl` + 新增 `EngineeringOrchestrator`）：每条工程模式用户消息先进入主控评估（Orchestrator），由模型基于当前消息、最近对话、附件上下文和该账号已有工单摘要做决策：
  - `continue`：延续已有工单（支持同对话与跨对话），复用该工单的工作区与 DSH 会话；
  - `new`：新建工单与独立工作区；
  - `ignore`：纯确认/感谢/闲聊不建工单，直接给出简短回复。
- 持久工单：`agent-jobs/tickets/<ticketId>/ticket.json`（标题、目标、所属对话、评估决策记录、执行历史、最近结果摘要）；旧版工程任务在启动时按对话迁移为历史工单，继续复用原 `chat-workspaces/<hash>` 工作区与会话；`ignore` 任务不建工单。
- 执行队列：同一工单串行执行（同对话也串行）；排队任务在工单/对话空闲后自动开始，重启后恢复。
- API：新增 `GET /api/agent-jobs/tickets`（当前账号工单列表，含状态、执行次数、最近一次评估决策与原因、当前进度）；任务视图新增 `ticketId/ticketTitle/decision/decisionReason`。
- Worker：`run-engineering-job.js` 提示词带工单标题与第几次执行，说明当前为工单工作区/会话延续；工作区由后端传入的工单目录决定。
- 前端：状态面板切换为工单视图（进行中 / 待继续 / 失败取消 / 总工单，行内显示第 N 次执行、延续/新建、评估原因）；工程消息显示「新建工单 / 延续工单」标识并随历史保存；资源版本 `20261221-01`。后端未更新时面板自动回退任务列表。

## 端到端验证（隔离测试账号 + 测试后端 127.0.0.1:18090，真实模型 + Docker 沙箱执行）
使用 Redis 中临时测试会话 `eng_arch_test`（不触碰真实用户账号），测试后端使用独立状态目录与 H2 临时库，真实 `.env` 模型密钥与生产同款 DSH/Docker 运行时。

1. 新任务（chat A，`m1`）：`在当前工作区创建文件 deliverables/hello.txt，内容写 hello-from-ticket...`
   - 决策：`new`，新工单 `tkt_afa825573c1c4012`「创建工作区 hello.txt 文件」；任务完成，交付 `hello.txt`（17 B）。
2. 同对话紧接补充（chat A，`m2`）：`再补充一个文件 deliverables/second.txt...`
   - 决策：`continue` → 同一工单（评估原因：同一对话内紧接补充，属于同一交付物追加修改）；任务因同工单串行先排队，待 m1 结束后自动执行；复用同一工作区/会话，只交付新增 `second.txt`（24 B），工单第 2 次执行。
3. 同对话全新任务（chat A，`m3`）：`另外请做一个全新的任务：编写一份 deliverables/plan.md 项目计划...`
   - 决策：`new` → 新工单 `tkt_08b177daaee94767`「编写项目计划 plan.md」；交付 `plan.md`（612 B）。
4. 纯致谢（chat A，`m4`）：`谢谢，辛苦了！`
   - 决策：`ignore`（原因：仅致谢，无修改或新任务意图）；任务完成且不建工单，回复「不客气，有需要随时叫我。」。
5. 跨对话延续（新对话 chat B，`m5`）：`继续之前那个 hello.txt 工单：把 hello.txt 的内容改成 hello-continued，并新增 deliverables/cross.txt 写 cross-ok。`
   - 决策：`continue` → 工单 `tkt_afa825573c1c4012`（同一工单第 3 次执行，chatIds 加入 chat B）；复用原工单工作区/会话：模型确认并修改 `hello.txt`（17 B → 15 B）、新增 `cross.txt`（8 B）、原 `second.txt` 保持不动。
6. 重启持久化：重启测试后端（保留状态目录）后，日志 `Loaded 5 agent jobs`、`Loaded 2 engineering tickets`；工单列表仍为 2 个工单（3 次 / 1 次执行），忽略消息任务无 ticketId 且 `decision=ignore`，任务视图的 `ticketId/ticketTitle/decision` 均保留。
7. 迁移缺陷修复：首次重启时发现 `ignore` 任务被旧任务迁移逻辑误归为历史工单；修正为忽略 `decision=ignore` 与已有 ticketId 的任务后，删除误建工单并重启验证仅加载 2 个工单、忽略任务不再建单。

测试记录文件：`test-tickets-after-tests.json`、`test-history.json`、`test-job-views.json`、`test-tickets.json`。

## 界面 Before/After
同一场景数据（上述真实测试后端快照：2 个工单对应 5 条消息任务）、同一深色主题、同视口（手机 430×932 @2x、桌面 1280×800 @2x）：
- Before：改动前工程模式前端（`before/` 基线文件 `index.html/modules.js/AgentJobClient.js/EngineeringStatusPanel.js/ChatUI.js/HistoryManager.js/engineering-mode.css`，线上基线资源版本 `20261220-01`）。状态面板以每轮任务为「工单」：显示 5 个已完成任务、总工单 5（同一 hello 项目 3 条消息各占一行，另含「谢谢，辛苦了！」）；消息无工单归属标识。
- After：改动后线上工程模式前端（资源版本 `20261221-01`）。状态面板按工单聚合：总工单 2；行显示「创建工作区 hello.txt 文件｜第 3 次执行 · 延续」与「编写项目计划 plan.md｜第 1 次执行 · 新建」，并展示最近评估原因；消息顶部出现「新建工单/延续工单」标识（见 chat-*.png）。

截图：
- `evidence/before/status-panel-{mobile,desktop}.png` vs `evidence/after/status-panel-{mobile,desktop}.png`
- `evidence/before/chat-{mobile,desktop}.png` vs `evidence/after/chat-{mobile,desktop}.png`

## 线上部署与实际验证
- 后端 jar 重新构建并部署到 `/home/ubuntu/10_Leochad/08_Ciphertool/backendcipher/target/ciphertool-backend-1.0.0.jar`；前端静态文件直接更新到 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`（资源版本 `20261221-01`）。
- 为不中断用户当时正在运行的工程任务（`job_71d18bf8cdc14aed8e51`，02:41 启动），部署 watcher 等所有活动任务结束后于 03:42:56 重启 `ciphertool.service`；新 PID 403886，`/api/auth/health` 返回 200，站点首页 200。
- 启动日志：`Loaded 35 agent jobs`、`Loaded 0 engineering tickets`、`Migrated 10 legacy engineering chat(s) into tickets`、`Agent job store ready ... tickets=10`，无错误；旧工程对话按对话迁移为历史工单并继续复用原 `chat-workspaces/<hash>` 工作区/会话。
- 线上 API 实测（隔离测试账号 `eng_arch_test`，真实模型 + 生产 Docker 沙箱，结果见 `prod_verify_result.json` / `prod_verify_live.log`）：
  1. `live_m1`「创建 deliverables/live-check.txt，内容写 live-ok」→ 决策 `new`，新工单 `tkt_e38295d785934204`「创建 live-check.txt」，任务完成，交付 `live-check.txt`（8 B）。
  2. `live_m2`「再新增 deliverables/live-check2.txt，内容写 live-ok-2」→ 决策 `continue`（同一对话/同一交付物延续），沿用同一工单与工作区，只交付新增 `live-check2.txt`（10 B），原 `live-check.txt` 保持不变；工单 `assignmentCount=2`、`lastDecision=continue`。
  3. `live_m3`「谢谢！」→ 决策 `ignore`，不建工单，回复简短致谢。
  4. `GET /api/agent-jobs/tickets` 返回 1 个工单（含 2 次已完成 assignment 与评估原因）。
- 部署前用线上 nginx 静态页面（`127.0.0.1:8081`，资源版本 `20261221-01`）兼容性冒烟：旧后端无 `/tickets` 时面板自动回退任务列表、无 pageerror。
- 验证结束后已停止隔离测试后端、清理临时目录与测试账号的相关任务/工单数据及 Redis 测试会话。

PR：https://github.com/PzMNo1/PzMCiphertool/pull/75
