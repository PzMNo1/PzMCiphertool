# 视频任务回退到检查点 — 验证记录

## 环境

- 线上站点：`https://www.paomian233.com/`（同源真实后端；测试账号 `18600000001`）
- 浏览器：Playwright Chromium，430×932 CSS、DPR 2、移动端 UI、深色主题
- 修复前：前端资源 `20261208-21`
- 修复后：前端资源 `20261209-01`（`index.html` / `modules.js` 版本号同步递增）

## 复现步骤（before / after 相同）

1. 移动视口打开站点，切到「视频创作」，提交「帮我生成一个 3 秒的海边日落视频，镜头缓慢推进，电影感」。
2. 后台任务提交成功后立即关闭页面（模拟用户退出网页/App）。
3. 不轮询页面，等后台任务 `completed`（服务端 `agent-jobs/<jobId>/state.json` 持结果）。
4. 在全新浏览器上下文重新进入：任务被接回，视频正常显示，服务端历史写入 `completed + videos`。
5. 回到最初那个页面上下文再次进入（本地 durable checkpoint 仍停在 running）：修复前显示检查点占位，修复后直接显示视频。

## 结果

### Before（`20261208-21`）

- 步骤 4：视频正常显示（`videoCount=1`，`checkpoint=false`），说明后台任务链路本身正常。
- 步骤 5：显示「运行已恢复到本地检查点。可以继续此任务，系统会带上上次的 AgentRun 状态。」+「继续此任务」，`videoCount=0`，`checkpoint=true`；服务端同一消息被改写成 `status=recoverable` 的占位文。
- 证据：`before-phase2-fresh-reentry.png`、`before-phase3-stale-device.png`、`before-repro.json`。

### After（`20261209-01`）

- 步骤 5：直接显示视频，`videoCount=1`，`checkpoint=false`，无「继续此任务」按钮；服务端消息仍是 `completed` 且保留 `videos`（未被占位文覆盖）。
- 额外：对一条已经损坏的旧占位会话，打开后自动从后台任务历史修复出视频（`phase4.repaired=true`，服务端消息变为 `completed + videos`）。
- 证据：`after-phase3-stale-device.png`、`after-phase4-old-placeholder-repaired.png`、`after-repro.json`。

## 线上部署后复验（`20261209-01`）

部署后从线上实际加载到的 `main.js` / `AgentJobClient.js` / `HistoryManager.js` 资源版本为 `20261209-01`，用同一套脚本在线上（未拦截资源）再跑一遍：

- 步骤 4：`videoCount=1`、`checkpoint=false`。
- 步骤 5：`videoCount=1`、`checkpoint=false`、无「继续此任务」按钮；服务端消息保持 `status=completed` 且 `videos=1`。
- 证据：`live-phase2-fresh-reentry.png`、`live-phase3-stale-device.png`、`live-repro.json`。

## 自动检查

- `node --check frontendciphertool/model/main.js`
- `node --check frontendciphertool/model/AgentJobClient.js`
- `node --check frontendciphertool/model/HistoryManager.js`
- `pickMoreCompleteMessage` 合并规则单测（Node）：
  - `completed` 带视频（更旧） vs `recoverable` 占位文（刚写入，更新）→ 保留 `completed` 带视频；
  - 参数顺序互换结果一致；
  - 同状态同完整度 → 仍按 `updated_at` 取新；
  - `running` 空正文 vs `recoverable` → 保留 `recoverable`。

## 根因

1. 后台任务结果写回历史后没有结束同一条消息的本地 durable checkpoint，记录永远停在 `running`。
2. 重新进入页面时先把本地 running 消息恢复成 `recoverable` 占位；随后整包历史合并只比较 `updated_at`，占位文（更新）压过远端 `completed + videos`，并推回后端，视频被永久覆盖。
3. 视频终态从轻量 active 视图应用时没有像图片一样补完整结果，可能在没有 `videos` 时认领任务。
4. 已经损坏的旧消息没有视频修复路径。

## 修复

- `AgentJobClient`：终态落历史后 `agentDurableStore.finish()`；视频 completed 无结果先取完整结果；新增按 `chatId + messageId` 从任务历史修复视频占位。
- `HistoryManager.pickMoreCompleteMessage`：按状态 + 结果完整度排序，最后才比时间。
- `main.js`（线上同版）：durable 恢复延后到首次远端历史同步之后执行。

## 限制

- 旧消息修复依赖后台任务目录/历史仍在保留期内；任务记录被清理后无法找回。
- 未在真机 Android APK 内复测；APK 是同一 URL 的 WebView 壳，已用 Chromium 移动视口覆盖同一场景。
