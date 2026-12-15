# 世界模型工作台整理与全局预览验证记录

- 基线：线上部署前 `worldmodel/*` 与 `modelinglab/*`（资源版本 `20261216-08`）。
- 本次部署资源版本：`20261216-09`（`index.html` 的 `modules.js`、`modules.js` 的 `loadVersion`、`worldmodel.html` 内 `worldmodel.css` / `worldmodel.js` / `worldmodel-client.js` / `splat-view.html`、`modelinglab.js` 中世界模型 iframe 地址同步更新）。
- 修改文件：
  - `frontendciphertool/worldmodel/worldmodel.html`：移除独立顶部按钮条 `.wm-stage-head`，将「高斯溅射 3D / 全景图 / 作品库」以及新增「全局预览」按钮移入工作台 `.wm-stage-view` 内；动作按钮区域同步移入。
  - `frontendciphertool/worldmodel/worldmodel.css`：去除 `.wm-body` 10px 留白与 `.wm-stage` 绝对定位内缩，工作台填满四边；不再保留双重面板外观；按钮条改为工作台内悬浮；移动端为全局 Agent 悬浮球预留底部空间，避免遮挡输入框/生成按钮；增加全局预览态样式。
  - `frontendciphertool/worldmodel/worldmodel.js`：新增全局预览切换（支持全屏 API，失败时退回工作台内铺满预览）、退出按钮文案与 Esc 退出、全屏状态同步。
  - `frontendciphertool/worldmodel/splat-view.html`：移除底部「地面高度」「模型比例」滑块及其交互代码，仅保留精度与统计信息。
  - `frontendciphertool/modelinglab/modelinglab.js`、`modelinglab.css`：世界模型页签下外层壳透明化，只保留工作台面板；更新 iframe 资源版本。
  - `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本更新至 `20261216-09`。
- 线上部署：已更新 `https://www.paomian233.com` 对应站点文件。本 PR 仅作变更记录，无需审阅合并。

## Before / After

- 手机端 390×844：`before-after-worldmodel-mobile.jpg`（左 Before / 右 After）。
- 电脑端 1440×900：`before-after-worldmodel-desktop.jpg`（左 Before / 右 After）。

## 自动化验证

使用 Playwright（Chromium headless shell）在本地与公网线上执行：

- 工作台结构：`.wm-stage-head` 已不存在；`.wm-stage` 四边 `inset: 0px`、无外层 10px 留白；`modelinglab-shell` 在世界模型页签带 `is-world-view` 且背景透明；工作台内按钮为「高斯溅射 3D / 全景图 / 作品库 / 全局预览」。
- 输入框遮挡：手机端 390×844 下生成坞底部位于页面 y=747，全局 Agent 悬浮球顶部 y=762，留出 15px 间距；桌面 1440×900 生成坞右侧 x=1150，悬浮球左侧 x=1358，无重叠。
- 全局预览：选择作品后点击「全局预览」，`wm-shell` 增加 `is-global-preview`，工作台生成坞隐藏，按钮切换为「退出预览」；再次点击可退出；移动端支持进入浏览器全屏，失败时仍有工作台内铺满预览。
- splat 视口：底部栏不再包含「地面高度」「模型比例」控件，仅保留「精度」与统计信息；相关滑块代码已移除，页面无 JS 异常。
- 线上确认：`https://www.paomian233.com` 已加载 `modules.js?v=20261216-09`、`worldmodel.html?v=20261216-09`，iframe 内资源版本均为 `20261216-09`；桌面/手机端结构与上述验证一致，无 JS 异常。
