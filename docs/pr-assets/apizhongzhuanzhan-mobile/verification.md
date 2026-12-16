# API 中转站手机端适配验证记录

- 基线：线上部署前 `apizhongzhuanzhan/*`（`index.html` 引用 `apizhongzhuanzhan.css?v=20261026-01`、`modules.js?v=20261216-09`）。
- 本次部署资源版本：`20261216-12`（`index.html` 的 `modules.js`、`apizhongzhuanzhan.css`、`modules.js` 的 `loadVersion`、`apizhongzhuanzhan/apizhongzhuanzhan.js` 同步更新）。
- 修改文件：
  - `frontendciphertool/apizhongzhuanzhan/apizhongzhuanzhan.css`：新增按 `#apizhongzhuanzhan-container` 限定的手机端适配与紧凑化规则，覆盖仪表盘、API Keys、充值/套餐、我的订单、邀请返利、管理员后台、运营配置、弹窗与表格。
  - `frontendciphertool/apizhongzhuanzhan/apizhongzhuanzhan.js`：新增 `decorateTable/decorateTables/observeTables`，为表格单元格补充 `data-label` 并包一层 `.apizz-cell-value`，供手机端将表格渲染成卡片列表；MutationObserver 兼容弹窗/异步渲染的表格。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本更新为 `20261216-12`。
- 线上部署：已更新 `https://www.paomian233.com` 对应站点文件。本 PR 仅作变更记录，无需审阅合并。

## 修复内容

- 顶部标题下移避让左上角品牌胶囊；头部与账户胶囊缩小。
- 手机端底部子模块切换栏恢复到底部并水平居中（6 个入口完整显示）。
- 仪表盘/返利/运营/管理员指标卡缩小：图标 22px、标签 0.62rem、数值 0.82rem、说明 0.56rem，保持两列排列。
- 所有子模块面板统一紧凑化：卡片内边距 0.7rem、面板 0.75rem、标题 0.86rem，表单控件/按钮高度与字号整体缩小。
- API Keys：创建 Key 命令卡与接入信息字段压缩；密钥列表、订单列表、管理后台/运营配置/邀请返利表格在手机端自动变为带字段标签的卡片列表，不再需要横向滚动；桌面端仍为表格。
- 充值/套餐：充值面额 2×2 排列并缩小；余额摘要、自定义金额、支付方式、套餐卡片、开始支付/刷新按钮均缩小；套餐价格/按钮/标签同步缩小。
- 邀请返利、管理后台、运营配置、弹窗等面板与筛选/表单项统一缩小，并修复横向溢出。
- 删除手机端不再使用的 16px 强制输入字号，统一为紧凑表单字号。

## Before / After

- 仪表盘：`before-after-apizz-mobile-overview.jpg`（左 Before / 右 After）。
- 邀请返利：`before-after-apizz-mobile-billing.jpg`（左 Before / 右 After）。
- API Keys：`before-after-apizz-mobile-keys.jpg`（左 Before / 右 After）。
- 充值/套餐：`before-after-apizz-mobile-usage.jpg`（左 Before / 右 After）。

截图使用相同的 Mock 仪表盘数据（公开测试占位数据）在 390×844 CSS / DPR 2 手机触屏上下文下采集。

## 自动化验证

使用 Playwright（Chromium headless shell）在本地与公网线上（Mock `/api/api-router/*` 响应）执行：

- 6 个页面（仪表盘 / API Keys / 充值套餐 / 邀请返利 / 管理员后台 / 运营配置）均无横向溢出：`documentElement.scrollWidth = 390`，无越界元素。
- 手机端 6 个页面中所有 `.apizz-table` 均添加 `.apizz-table-cards`（仪表盘 1、Keys 1、充值/订单 1、返利 1、管理员 2、运营 4），`tableDisplay = block` 并以卡片行展示；桌面端 `tableDisplay = table`，表格结构保持原样。
- 底部导航 6 个入口水平居中（容器 `6..384`，中心 195px）。
- 仅 JS/CSS 更新后无页面异常；线上已确认 `modules.js?v=20261216-12`、`apizhongzhuanzhan.css?v=20261216-12`、`apizhongzhuanzhan.js?v=20261216-12` 生效。
- 桌面端 1440×900 保持原布局（root 1360、表格仍为 table、无横向溢出）。
