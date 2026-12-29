# 工程模式去掉每轮必交付文件硬格式 — 验证记录

## 用户可见变化
- 工程模式不再要求 super-agent 每轮对话都交付文件：普通问答、解释、资料查询直接用中文正文回复，不再出现「交付文件」区，也不再在回复末尾追加「（本轮未检测到 ./deliverables/ 下新增或修改的交付文件；历史文件仍保存在工作区中。）」。
- 需要文件的任务仍正常生成并交付：正文正常回复，交付文件在回复下方独立的「交付文件」区展示（预览/下载），仅有文件时显示。
- 主控评估器对问答类消息正常建单执行（不再因「无交付物」而忽略），纯社交消息仍直接忽略。
- 群内「生文件（工程模式）」一次性任务、前端界面与下载/预览逻辑未改。

## 改动文件
- `backendcipher/agentworker/run-engineering-job.js`
  - 删除未使用的 `TASK_TYPE_HINTS` 硬格式提示表（原含「无论格式如何，最终文件必须放在 ./deliverables/ 下」等）。
  - 重写 Worker 提示词：默认直接中文正常回答；仅在需要时把主交付物放 `./deliverables/`；3D / HTML 约束改为「仅在需要交付 3D 模型 / 网页前端产物时」；删除「最终用中文给 1-2 句简短摘要，只说明文件名与完成情况」的硬性回复格式；删除「本轮未检测到交付文件」固定追加文案，无文件时兜底文案改为「任务已完成。」。
- `backendcipher/src/main/java/com/ciphertool/service/impl/EngineeringOrchestrator.java`
  - 主控评估器系统提示词：`new` 包含普通新问题；`ignore` 仅限纯社交/确认/感谢/问候或没有实质内容的闲聊，需要回答/查询/解释/建议/执行任务的都不要忽略；`objective` 从「要交付什么」改为「要完成或回答什么」。
- 前端未改（`AgentJobClient.js` 原本就是 `files` 非空才渲染「交付文件」，正文与文件分离；资源版本仍为 `20261226-09`）。

## 离线 stub 验证（`node tests/run-worker-stub-test.js`）
用假的 DSH 可执行脚本捕获真实 Worker 拼出的提示词与终态输出，覆盖 4 个场景：

| 场景 | 终态 | files | 结果 |
| --- | --- | --- | --- |
| 普通问答（不含关键词） | completed | `[]` | 正文原样输出，无「未检测到」追加文案 |
| 显式文件任务（stub 在 `./deliverables/demo.txt` 写文件） | completed | `[demo.txt (15 B)]` | 文件正常收集交付 |
| 含「网页」关键词的问答 | completed | `[]` | 未生成文件，提示词带「前端/HTML 任务约束（仅在需要交付网页/前端产物时）」 |
| 群内任务（`source=wechat_group`） | completed | `[demo.txt (15 B)]` | 仍要求并收集交付文件 |

同时 `node --check backendcipher/agentworker/run-engineering-job.js` 通过。

## 真实模型端到端验证（隔离测试后端 127.0.0.1:18090）
测试后端使用本次重新构建的 jar、更新后的 Worker 脚本、独立 jobs 目录与 H2 数据库、真实模型与生产同款 Docker 沙箱；测试账号 `eng_delivery_test`（临时 Redis 会话，验证后删除）。

1. 普通问答（chat `eng_delivery_test_qa`）：`请用两三句话解释一下什么是 Transformer，不需要生成任何文件。`
   - 主控评估：`decision=new`，工单「解释 Transformer 概念」，原因「当前是一个独立的知识解释类新问题，需要回答，不能忽略」。
   - 终态：`completed`，`files=[]`，正文为正常 Transformer 解释，无「未检测到交付文件」文案。
2. 文件任务（chat `eng_delivery_test_file`）：`请生成一个 Markdown 文件 deliverables/note.md，内容写「工程模式测试」，完成后简要说明。`
   - 主控评估：`decision=new`，工单「创建工程模式测试文件」。
   - 终态：`completed`，`files=[{name: note.md, size: 19}]`，正文「已在 `deliverables/note.md` 生成一个 Markdown 文件，内容为「工程模式测试」。」。
3. 纯社交（延续 chat `eng_delivery_test_qa`）：`谢谢！`
   - 主控评估：`decision=ignore`，不建工单，回复「不客气！有问题随时说。」。

原始记录：`docs/pr-assets/remove-delivery-format/worker-stub-result.json`；隔离测试与线上测试原始 JSON 保存在工单目录 `evidence/`，其中线上结果同 `docs/pr-assets/remove-delivery-format/prod-test-result.json`。

## 构建验证
- `mvn -o -q -DskipTests -Dmaven.repo.local=/home/ubuntu/.m2/repository package` 在临时目录基于当前源码 + 更新后的 `EngineeringOrchestrator.java` 构建通过，产物 `ciphertool-backend-1.0.0.jar`。

## 线上部署与实际验证
- 线上更新：
  - `/home/ubuntu/10_Leochad/08_Ciphertool/backendcipher/agentworker/run-engineering-job.js`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/backendcipher/src/main/java/com/ciphertool/service/impl/EngineeringOrchestrator.java`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/backendcipher/target/ciphertool-backend-1.0.0.jar`
- 重启 `ciphertool.service`：old_pid=2341879 → new_pid=2497607，`/api/auth/health` 200，启动日志 `Loaded 101 agent jobs`、`Loaded 20 engineering tickets`、`Agent job store ready ... tickets=20`，无错误。
- 生产 API 验证（账号 `eng_delivery_test`，验证后清理测试任务/工单/Redis 会话）：
  1. 问答「请用两三句话解释一下什么是 Transformer，不需要生成任何文件。」→ 主控 `decision=new`、工单「解释 Transformer 概念」，原因「需要回答但无需交付文件，属于新任务」；终态 `completed`，`files=[]`，正文为正常 Transformer 解释，无「未检测到交付文件」提示。
  2. 文件任务「请生成一个 Markdown 文件 deliverables/note.md，内容写「工程模式测试」，完成后简要说明。」→ 主控 `decision=new`、工单「生成 note.md 测试文件」；终态 `completed`，`files=[note.md 21B]`，正文「已生成 Markdown 文件 `deliverables/note.md`，文件内容为“工程模式测试”。」。
  3. 「谢谢！」→ 主控 `decision=ignore`，不建工单，直接回复「不客气，有问题随时找我。」。
- 线上验证原始记录：`docs/pr-assets/remove-delivery-format/prod-test-result.json`。
