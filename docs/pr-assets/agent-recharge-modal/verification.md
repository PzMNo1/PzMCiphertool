# Agent 充值面板手机端精简验证记录

- 基线：线上部署前 `model/RechargeModal.js`（v23 逻辑）与 `model/2_damoxing.css?v=20261216-01`。
- 本次线上资源版本：`modules.js?v=20261216-24`（加载更新后的 `RechargeModal.js`）、`model/2_damoxing.css?v=20261216-26`。
- 修改文件：
  - 线上 `frontendciphertool/model/RechargeModal.js`：
    - 移除弹窗内层大面板的标题区（充值标题、副标题）与底部提示文案；关闭按钮移出大面板、固定在右上角。
    - 保留两个套餐小面板与「支付审核」按钮（管理员权限时显示），底部仅在存在支付审核入口时渲染。
  - 线上 `frontendciphertool/model/2_damoxing.css`：
    - `.agent-recharge-modal__panel.result` 去掉背景、边框、圆角、阴影与模糊，仅保留透明滚动容器（去掉大面板视觉）。
    - `.agent-recharge-plan__items` 的额度格子由 2×2 改为 1×4 单行排列（桌面与手机均生效），缩小内边距与字号，减少纵向高度。
    - 关闭按钮固定在右上角绿色发光透明样式；「支付审核」改为绿色发光透明按钮样式；提高弹窗层级到 1005 避免被左上角全局胶囊遮挡；手机端顶部预留关闭按钮空间。
  - 仓库：同步新增 `frontendciphertool/model/RechargeModal.js`、在 `2_damoxing.css` 追加充值弹窗样式、`modules.js` 加载该脚本；版本更新。
  - 线上旧文件备份：`live-backup-20261216-recharge-modal/`。
- 交互说明：充值弹窗现在只保留两个套餐小面板与支付审核按钮；关闭按钮固定在右上角，点击遮罩仍可关闭。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题，Mock 两档套餐数据与支付审核权限。

- Before：外层大面板（背景、边框、模糊、标题/提示）+ 额度 2×2 排列；套餐卡片高度约 338px。
- After：外层大面板视觉移除；额度 1×4 单行排列；套餐卡片高度约 263px；只留两档套餐小面板、右上角关闭按钮与支付审核按钮。

对比图：`before-after-agent-recharge-modal.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）公网线上 390×844 手机触屏上下文执行（Mock `/api/agent-recharge/plans` 与管理员接口）：

- 外层 `.agent-recharge-modal__panel` 计算样式：背景 `rgba(0,0,0,0)`、边框 0px、无阴影；标题区不存在；footer 文本仅 `支付审核`（原额度提示已移除）。
- 额度格子计算列：`78.4px × 4`（单行 1×4，8 个格子在两档套餐中各占一行）；套餐卡片高度从约 338px 降到 263px。
- 关闭按钮固定在右上角（`position: fixed`，top 12px）；弹窗层级 1005；页面无横向溢出（docW=390）；无 JS 异常。
- 公网已确认加载 `modules.js?v=20261216-24`、`model/2_damoxing.css?v=20261216-26`。
