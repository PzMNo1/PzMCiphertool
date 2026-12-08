# 恢复 Agent 充值入口 — 验证记录

## 修订

| 角色 | 版本 |
| --- | --- |
| Before 基线 | 线上前端 `v20261208-15`（充值入口缺失；与仓库 `main` 同源的前端结构） |
| After 改动 | 线上前端 `v20261208-17`（本 PR 分支，充值入口恢复） |
| 仓库基线 | `main@d183769` + 本 PR 的充值实现 |

Before 截图：同一份线上前端 `v20261208-15` 的副本（本地 8085 端口静态服务，页面调用线上后端），桌面 1440×900、手机 430×932。
After 截图：`https://www.paomian233.com/#damoxing` 桌面 1440×900、手机 430×932，同一测试账号与同一登录状态。

## 验证项

### 前端语法

- `node --check frontendciphertool/modules.js`：通过
- `node --check frontendciphertool/model/main.js`：通过

### 后端单元测试

`mvn -Dmaven.repo.local=/tmp/m2repo test`：26 个测试全部通过，0 失败 / 0 错误。

- `AgentRechargeServiceTest`：5（套餐金额与额度、重复入账、回调重放、取消不入账、幂等下单）
- `UsageQuotaServiceTest`：7（免费 + 已购扣减、失败退回等）
- `McpLabControllerTest`：6、`McpLabCheckServiceTest`：7、`ApiRouterServicePaymentTest`：1

### 线上 Playwright 验证（Chromium headless）

- 登录态、手机 430×932：侧边栏用量行显示「本账号剩余使用次数：2 次」+「充值」，一行 40px 高；「充值」可见，「登录」隐藏。
- 点击「充值」：弹窗打开，展示「体验包 ¥9.9」「进阶包 ¥19.9」两档，套餐内容与线上 `GET /api/agent-recharge/plans` 返回一致；无 `pageerror`。
- 登录态、桌面 1440×900：弹窗宽度 820px，两档套餐并排展示。
- 未登录：隐藏「充值」、显示「登录」；点击「登录」打开登录弹窗。
- 已购额度文案换行检查：把用量文案设为「2 次 · 已购 15 次」时，用量行变为两行、充值入口仍完整可见，不出现把「剩余使用次数」拆字的挤压。
- 登录态读取 `GET /api/usage/summary`：返回 `agent.remaining=2`、`credits=0`，与页面显示一致。

## 线上部署

本次已按最小范围更新线上前端文件，部署前备份到工单目录 `live-backup/`：

- `modules.js`（用量行入口、加载 `RechargeModal.js`、资源版本）
- `model/main.js`（登录态同步显示/隐藏充值入口、已购额度文案）
- `model/2_damoxing.css`（窄屏用量行换行，避免充值入口挤压文字）
- `index.html`（资源版本 `20261208-17`）

未改动后端（线上后端已包含 `/api/agent-recharge/**` 与已购额度逻辑）。

## 已知限制

- 本次只恢复入口与展示；充值支付仍走「二维码 + 人工审核」，需要配置支付审核人才能确认到账。
- 仓库 `main` 与线上前端仍有其他未合并改动，合并/部署本 PR 时不要整站覆盖线上。
- 「已购次数」在窄屏上会换到第二行显示，这是为了避免挤压「本账号剩余使用次数」文案。
