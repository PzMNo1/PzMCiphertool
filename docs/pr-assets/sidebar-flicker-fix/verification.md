# 侧边栏自定义面板：登录状态消失 / 收缩展开闪烁修复验证

- 基线（Before）：线上 `https://www.paomian233.com/index.html`，资源版本 `20261229-10`。
- 修复后（After）：同站线上，资源版本 `20261229-11`（本次热部署）。
- 采集环境：Playwright Chromium（无头），每次全新浏览器上下文、禁用 Service Worker；登录态使用测试账号 `133****0000`（localStorage `cipher_toolbox_user`，无真实凭据）。
- 视口：桌面 `1440×900`；手机 `390×844 @2x`（`is_mobile + has_touch`，Android UA）。
- 同一脚本、同一操作顺序分别跑 Before / After；原始状态见 `states-before-live.json`、`states-after-live.json`。

## 1. 点按自定义面板文字后（登录状态消失 / 悬浮球出现 / 标题字号变化）

场景：侧边栏展开（悬停或已打开面板）→ 打开「自定义面板」→ 点按面板标题文字（指针离开侧边栏，`sidebar:hover` 不再成立）→ 等待 450ms。

| 状态项 | Before 20261229-10 | After 20261229-11 |
| --- | --- | --- |
| 侧边栏展开态 class | `sidebar sidebar-custom-open` | `sidebar sidebar-custom-open` |
| 登录按钮 opacity / visibility / pointer-events | `0` / `hidden` / `none` | `1` / `visible` / `auto` |
| AgentMaster 悬浮球 `#agent-master-wrapper` display | `flex`（出现，压在登录位置） | `none`（收起） |
| 侧边栏标题 `M AGENT` 字号 | `25.6px`（1.6rem） | `22.4px`（1.4rem，与悬停/固定态一致） |

桌面与手机结果一致；截图对比：

- `before-after-panel-text-mobile.png`
- `before-after-panel-text-desktop.png`

另验证固定态（点固定按钮后鼠标移出侧边栏）：

| 状态项 | Before | After |
| --- | --- | --- |
| 登录按钮 opacity / visibility | `0` / `hidden` | `1` / `visible` |
| 侧边栏宽度 | `220px` | `220px` |

截图：`before-after-pinned-desktop.png`。

## 2. 点回侧边栏时的瞬间收缩又展开（闪烁）

原因：触屏点按侧边栏关闭面板时，`pointerdown` 先移除 `sidebar-custom-open` 触发 0.3s 收缩过渡；浏览器随后才把粘滞 `:hover` 落到侧边栏上，再次触发展开过渡，形成可见的收缩再展开。修复后在触屏点按侧边栏关闭面板时，先把 `sidebar-custom-open` 保持 480ms，等 `:hover` 接管；若 480ms 内重新打开面板会取消移除；点面板外内容仍会立即收起侧边栏。

采集方式：面板打开且侧边栏仅由 `sidebar-custom-open` 保持展开（`hover=false`）时，在侧边栏 `(100,20)` 派发 `pointerType=touch` 的 `pointerdown` 关闭面板；160ms 后用 CDP `CSS.forcePseudoState` 给侧边栏加上 `:hover`（模拟真实手机上 `:hover` 晚于 `pointerdown` 到达的时序，见下方限制说明）。

- 逐帧宽度时间线（rAF 采样）：
  - Before：`sidebar-custom-open` 在 `pointerdown` 时移除，宽度从 220px 收缩，采样最低 **75.7px**（过渡中途），`:hover` 到达后再展开回 220px。
  - After：`sidebar-custom-open` 保持到约 506ms（此时 `:hover` 已生效），全程宽度恒为 **220px**（采样最低 220px），无收缩。
- 触摸 `pointerdown` 后 160ms 截图：Before 侧边栏宽度 **104.3px**；After **220px**。
- 截图对比：`before-after-flash-mobile.png`

真实触摸回归（无头 Chromium 不保留粘滞 `:hover`）：`touchscreen.tap` 侧边栏后，Before 100ms 时宽度 166px（已开始收缩），After 100ms 时宽度 220px（保持在展开态），面板均关闭；750ms 后两者都回落为 64px 收起态。真实安卓浏览器的粘滞 `:hover` 会接管展开态。

## 3. 回归检查

- 面板打开时点按面板外内容：面板关闭，侧边栏进入 `sidebar-suppressed` 并收起（桌面与手机）。
- 面板内「背景遮罩」复选框：桌面/手机均可切换，`checked false` 时 `.bg-fx-mask` 为 `none`，恢复勾选后为 `block`；切换时面板保持打开，侧边栏保持展开。
- 桌面悬停展开/关闭、点击侧边栏关闭面板、置顶/取消置顶、Esc 关闭、登录按钮仍可见并可点击（`pointer-events: auto`）。
- 无 `pageerror`；资源版本 `20261229-11` 加载正常。

## 限制与说明

- Playwright 无头 Chromium 的触摸点按不会像真实 Android Chrome 那样稳定保留粘滞 `:hover`（点按后 `:hover` 很快消失），因此闪烁场景使用「触摸 `pointerdown` + 160ms 后强制 `:hover`」模拟真实手机上的事件时序；该时序与用户录屏中观察到的收缩再展开一致。未在实体手机上实测。
- 闪帧截图中的推荐语卡片为页面随机内容，Before/After 可能不同，与本次修复无关。
- 验证登录态为本地测试数据，未使用真实手机号或凭据。
