# 工程模式运行中处理提示：验证记录

## 场景

工程模式会话中，用户发送任务后助手回答仍在后台运行、正文为空。此前工程模式隐藏了普通模式的
「正在分析问题」状态栏（含计时与加载点），因此运行期间只显示一个空的绿色小气泡。

对比同一会话、同一布局、同一深色主题与同一运行状态（mock `/api/agent-jobs/*` 返回运行中）：

- **Before**：线上基线资产版本 `20261216-03`（部署前，2026-12-16 05:02 HKT 采集），运行中的助手消息只有一个空的小气泡。
- **After**：本次修改并直接部署线上，资产版本 `20261216-04`（2026-12-16 05:05 HKT 采集），助手消息内显示白色发光呼吸指示灯 +「正在处理中，您可以随时退出且不影响当前任务」。

视口：手机 430×932 CSS / DPR 2，桌面 1280×800 CSS / DPR 2；截图使用 Playwright 打开真实线上站点，
只回放一条工程模式会话消息并模拟 `/api/agent-jobs/*` 响应，其余页面代码、样式与交互均为线上真实版本。
Before 与 After 使用同一份采集脚本 `scripts/capture_state.py`。

![Before / After mobile zoom](before-after-mobile-zoom.jpg)

![Before / After mobile](before-after-mobile.jpg)

![Before / After desktop zoom](before-after-desktop-zoom.jpg)

![Before / After desktop](before-after-desktop.jpg)

## 行为

- 工程模式运行中且助手正文为空时显示：白色发光呼吸圆点（白色背景 + 白色光晕脉冲动画）+「正在处理中，您可以随时退出且不影响当前任务」。
- 触发路径：
  - 当前页新发送工程任务：提交后台任务前立即显示；
  - 重新进入页面/历史列表恢复运行中的工程任务：渲染历史消息时显示；
  - 从 active/history 接回运行中的工程任务：接回时显示。
- 消失时机：任务完成（正文出现）、失败、被取消/清理、回退到前端执行、或正文已出现时自动移除；多个并发任务各自独立，完成一个只移除该条消息的提示。
- 重新进入页面时若本地 durable checkpoint 把运行中工程消息渲染成了「运行已恢复到本地检查点」占位，接回后台任务时会清掉占位并显示处理提示；任务完成后正常显示结果。
- 非工程模式完全不受影响：仍显示原有的「正在分析问题」状态栏（含加载点、计时与绿色状态点），不会出现新提示元素。
- `prefers-reduced-motion: reduce` 下关闭呼吸动画，保留白色发光圆点与文案。

## 改动

- `frontendciphertool/model/AgentJobClient.js`
  - 新增 `ensureEngineeringProcessingIndicator` / `clearEngineeringProcessingIndicator`，使用 `role="status"`、`aria-live="polite"`，文案为「正在处理中，您可以随时退出且不影响当前任务」。
  - 在工程任务提交、历史消息渲染/接回后台任务时显示；在任务终态、正文更新、提交失败回退与任务不存在时清理。
  - 接回工程任务时清理 durable checkpoint 的恢复占位文案，避免覆盖运行中提示。
- `frontendciphertool/model/engineering-mode.css`
  - 新增 `.agent-engineering-processing`、白色发光指示灯 `.agent-engineering-processing-light` 及 `engineeringProcessingLightPulse` 呼吸动画、移动端字号与 reduced-motion 处理。
- `frontendciphertool/index.html`、`frontendciphertool/modules.js`
  - 资源版本 `20261216-03` → `20261216-04`，强制刷新 `modules.js`、`AgentJobClient.js` 与 `engineering-mode.css` 缓存。

未改动后端接口与数据结构。

## 验证

- `node --check frontendciphertool/model/AgentJobClient.js` 通过。
- 本地静态服务加载与线上一致的 `frontendciphertool`（含本次修改），Playwright 自动化验证：
  - 历史中两个并发运行中工程任务：两条消息各显示一个提示，文案一致；指示灯计算样式为 `rgb(255, 255, 255)`、`border-radius: 50%`、`animation-name: engineeringProcessingLightPulse`，光晕为白色 `box-shadow`。
  - 将其中一个任务置为 completed：只移除该消息的提示并渲染正文，另一条仍显示提示；两个都完成后提示数量归零。
  - 工程模式新发送任务：提交后立即出现提示，跨轮询保持，完成后提示消失并显示正文。
  - 任务失败：提示消失，消息显示错误正文。
  - 本地 durable checkpoint 恢复占位场景：重新进入后占位文案被清除并显示处理提示，任务完成后提示消失并显示结果。
  - 非工程模式：不出现新提示，原 `.agent-run-status` 仍为 `display: flex`。
- 线上部署后校验：
  - `https://www.paomian233.com/index.html` 资源版本为 `20261216-04`；`AgentJobClient.js`（含新文案）与 `engineering-mode.css`（含新样式）HTTP 200 可访问。
  - 使用同一份自动化脚本对真实线上站点复跑上述历史并发、完成、新发送、失败、非工程模式用例，全部通过。
  - 线上 durable checkpoint 恢复用例通过。
  - 线上 After 截图见上。
