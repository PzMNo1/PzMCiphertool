# API 中转站手机端适配验证记录

- 基线：线上部署前 `apizhongzhuanzhan/apizhongzhuanzhan.css`（`index.html` 引用 `apizhongzhuanzhan.css?v=20261026-01`）。
- 本次部署资源版本：`apizhongzhuanzhan.css?v=20261216-11`（仅 CSS 与 `index.html` 查询版本更新；模块 JS 未改动，桌面端样式规则未改动）。
- 修改文件：
  - `frontendciphertool/apizhongzhuanzhan/apizhongzhuanzhan.css`：新增按 `#apizhongzhuanzhan-container` 限定的手机端适配补强规则（不改动加密实验室/联系我们等共用 `.apizz-*` 类的其他模块）。
  - `frontendciphertool/index.html`：`apizhongzhuanzhan.css` 版本更新为 `20261216-11`。
- 线上部署：已更新 `https://www.paomian233.com` 对应站点文件。本 PR 仅作变更记录，无需审阅合并。

## 修复内容

- 顶部标题下移避让左上角品牌胶囊，不再与「By泡面的面」重叠。
- 仪表盘/返利/运营/管理员指标卡在手机端改为两列紧凑卡片（保留图标+数值横排），并进一步缩小图标、标签、数值和卡片高度，不再单列堆到数千像素高。
- 页面卡片、命令操作区、充值/套餐切换、邀请返利卡片、接入信息与弹窗按小屏压缩内边距并改为单列/两列自适应。
- 底部 6 个导航入口（含管理员后台/运营配置）缩小并保持水平居中，全部入口可见。
- 修复邀请返利页横向溢出（原 `docW = 842px`，现所有页面 `docW = 390px`）。
- 表格统一限制在卡片内横向滚动（keys/orders/ops/admin 表格 min-width 下调），账单/邀请返利不再撑开整页。
- 手机端底部预留安全滚动空间，内容不会被固定导航遮挡。

## Before / After

- 仪表盘：`before-after-apizz-mobile-overview.jpg`（左 Before / 右 After）。
- 邀请返利：`before-after-apizz-mobile-billing.jpg`（左 Before / 右 After）。
- API Keys：`before-after-apizz-mobile-keys.jpg`（左 Before / 右 After）。

截图使用相同的 Mock 仪表盘数据（公开测试占位数据）在 390×844 CSS / DPR 2 手机触屏上下文下采集。

## 自动化验证

使用 Playwright（Chromium headless shell）在本地与公网线上（Mock `/api/api-router/*` 响应）执行：

- 6 个页面（仪表盘 / API Keys / 充值套餐 / 邀请返利 / 管理员后台 / 运营配置）均无横向溢出：`documentElement.scrollWidth = 390`，`#apizz-root` 宽高自适应。
- 顶部标题 `titleTop = 80px`，位于品牌胶囊下方。
- 底部导航 6 个入口水平居中（`x≈25..363`，中心约 194px 对齐视口中心 195px），完整位于视口内（底部最大 `y=838px < 844px`）。
- 指标网格为两列（`166px 166px`）；账单页横向溢出已修复（`docW` 390）。
- 桌面端 1440×900 保持原布局：root 宽度 1360、侧栏导航 166×60、无溢出、无 JS 异常。
- 线上确认：`https://www.paomian233.com/index.html` 返回 `apizhongzhuanzhan.css?v=20261216-11`，对应 CSS 200 且包含新规则；公网页面 6 个页面验证结果与本地一致。
