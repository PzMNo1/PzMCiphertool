# 自定义面板圆形按钮 + 背景遮罩开关：验证记录

## 结论

- 侧边栏原空白圆形按钮（`#sidebar-extra-btn`）改为「自定义面板」入口：按钮显示滑杆图标，悬停/置顶展开侧边栏时可见；点击开/关面板，键盘可操作。
- 自定义面板沿用侧边栏的视觉样式：`backdrop-filter: blur(6px)` 模糊遮罩 + `box-shadow: 5px 0 15px rgba(12, 153, 134, 0.719)` 绿色发光 + 圆角半透明深色底。
- 面板内新增「背景遮罩」复选框，**默认开启**：首次访问（无本地偏好）遮罩显示、复选框默认勾选；取消勾选后 `.bg-fx-mask` 暗色渐变遮罩隐藏、背景更亮，选择持久化到 `localStorage`（`CIPHERTOOL_BG_MASK_V2` = `on`/`off`），刷新页面后保持。
- 后续调整（`20261229-01` → `20261229-02`）：背景遮罩偏好键升级为 `CIPHERTOOL_BG_MASK_V2`，旧键 `CIPHERTOOL_BG_MASK` 的关闭记录不再生效并在页面加载时清理，确保升级后所有浏览器都回到「默认开启」；升级后手动取消勾选仍会被记住。
- 面板打开期间侧边栏保持展开（`.sidebar-custom-open`）；点击面板/入口按钮以外区域、`Esc`、右上角关闭按钮均可关闭面板；点击侧边栏菜单项会先关闭面板再切换模块。
- 已直接部署线上，资源版本 `20261229-01` → `20261229-02`（首版 `20261228-08` → `20261229-01`），刷新页面即可看到。

## 基线（Before）与修改后（After）

| 项 | Before | After |
| --- | --- | --- |
| 线上资源版本 | `20261228-08` | `20261229-02` |
| 圆形按钮 | 空内容，`aria-label="更多"`，无点击行为 | 滑杆图标，`aria-label="自定义面板"`，`aria-haspopup="dialog"`、`aria-expanded`、`aria-controls="custom-panel"` |
| 自定义面板 | 无 | `#custom-panel`，含「自定义面板」标题、关闭按钮、「背景遮罩」复选框（默认勾选） |
| 背景遮罩偏好键 | 无 | `CIPHERTOOL_BG_MASK_V2`（旧键 `CIPHERTOOL_BG_MASK` 清理） |
| `index.html` SHA-256 | `8decca4cd0281bc8472ccd5713d155b960fedb5f9dac1da268447f97c279b0d6` | `8919a0eb903d5e729d20665d9cc6d4eb1fef371ecc96b86330e3b63fbec20c5f` |
| `0_zhuyeyangshi.css` SHA-256 | `8be05416ab0c9009b80f4252a7fa4be2635646d4178c7085f132e1d819b78c32` | `23dbacaa8cff08c3fe26dec0095ae8dc7035a843e63b50e07d036cee361756fd` |
| `0_sidebar_funtion.js` SHA-256 | `c5da4731c848781abfed2f95fd9f65d380c33bb2c24ac20ea0de230e7879c8be` | `5366c93e9382a4f3fd99fb76196ac9592eaebb88d4009ed70d3fb8cedf7af43d` |
| `background/background-effects.js` SHA-256 | `a20323dc8d78c7d0d5569e615097d21b37bd085ffd997df91884a8927c9fcd0d` | `29140fe3799b31e431fef4016b559de7aec68697c7f0eb2f2b8aa773218c1591` |
| `modules.js` SHA-256 | `a70a213190c05107a3de10e7a45c7ee718039656b79d9ac227fe4150ffe4bd28` | `02e3df94642a0d736aa7533e39ba718537d98bf17f715ccacf1e84509bb7646f` |

部署前备份：
- 首版：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/custom-panel-button-20261229-000640/`
- 默认开启调整（当前）：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/custom-panel-mask-default-20261229-011928/`（部署前为 `20261229-01`）

工单目录 `live-backup/`（首版前）、`live-backup-v2/`（默认开启调整前）、`deploy-stage/`、`deploy-stage-v2/` 分别保存基线/部署文件；`*_SHA256SUMS` 记录在 `before-SHA256SUMS.txt` 与 `after-SHA256SUMS.txt`。

## 截图场景（真实线上页面 `https://www.paomian233.com/index.html`）

统一采集：全新浏览器上下文、`service_workers=block`、`locale=zh-CN`。Before 于首版部署前（`20261228-08`）采集，After 于当前部署后（`20261229-02`）用同一脚本、同一视口与操作采集；`20261229-02` 相对 `20261229-01` 仅重置偏好键与版本号，界面视觉无变化。

- 桌面：1440×900、DPR 1、深色主题；侧边栏悬停展开态、置顶态、面板打开态、取消勾选背景遮罩态。
- 手机：390×844、DPR 2、`is_mobile + has_touch`；侧边栏展开态、面板打开态。
- 无头 Chromium 的 `touchscreen.tap` 不会保持 `:hover`，因此手机截图的「侧边栏展开态」与 After 面板打开入口通过 `mouse.move` 触发 CSS `:hover` 展开（与触屏点按展开后的视觉状态一致）；面板打开后的复选框点按、外部点按关闭均使用真实 `touchscreen.tap` 验证。

### 同场景 Before / After 对比图

1. 桌面侧边栏悬停展开 · 按钮特写：`before-after-buttons.png`

   ![桌面按钮 Before/After](before-after-buttons.png)

2. 桌面侧边栏悬停展开 · 整页：`before-after-sidebar-desktop.png`

   ![桌面侧边栏 Before/After](before-after-sidebar-desktop.png)

3. 手机侧边栏展开 Before/After，以及 After 面板打开：`before-after-mobile.png`

   ![手机 Before/After](before-after-mobile.png)

### After 功能状态图

4. 桌面自定义面板打开（按钮特写）：`after-panel-open-desktop.png`

   ![桌面自定义面板](after-panel-open-desktop.png)

5. 背景遮罩 勾选（默认） vs 取消勾选：`mask-on-vs-off.png`

   ![背景遮罩开关](mask-on-vs-off.png)

6. 原始截图：`before-desktop-sidebar-hover.png`、`after-desktop-sidebar-hover.png`、`after-desktop-panel-open.png`、`after-desktop-panel-mask-off.png`、`before-mobile-sidebar-expanded.png`、`after-mobile-panel-open-full.png`。

## 实测结果（Playwright Chromium，线上最终版 `20261229-02`）

完整数据见 `verify-live.json` 与 `verify-mask-default-live.json`。

- 请求：线上加载 `0_zhuyeyangshi.css?v=20261229-02`、`0_sidebar_funtion.js?v=20261229-02`、`background/background-effects.js?v=20261229-02`、`modules.js?v=20261229-02` 均返回 200/304；`window.CIPHERTOOL_ASSET_VERSION === '20261229-02'`。页面 `pageerror` 0；2 个失败请求为电子实验室 iframe 既有脚本 `lz-string.min.js`、`circuitjs1.nocache.js` 的 `net::ERR_ABORTED`（与本次改动无关，首版验证时未出现，属加载时机差异）。
- 默认开启与偏好重置（`verify-mask-default-live.json`）：
  - 全新上下文首次访问：`pref=true`、`mask display=block`、复选框 `checked=true`、两个偏好键均为 `null`；打开面板后仍为默认勾选。
  - 模拟旧版（`20261229-01`）曾取消勾选：设置 `CIPHERTOOL_BG_MASK='off'` 后刷新 → 旧键被清理为 `null`、`pref=true`、遮罩 `block`、复选框 `true`。
  - 新版取消勾选：`CIPHERTOOL_BG_MASK_V2='off'`、遮罩 `none`、复选框 `false`；刷新后保持关闭。
  - 再次勾选：`CIPHERTOOL_BG_MASK_V2='on'`、遮罩 `block`、复选框 `true`。
- 按钮与面板样式：
  - `#sidebar-extra-btn`：位置 `(46, 8, 32, 32)`、透明底、绿色发光 `box-shadow: 0 0 16px rgba(12, 153, 134, 0.72), 0 0 32px rgba(12, 153, 134, 0.35)`（与置顶按钮一致），内嵌 16×16 滑杆 SVG；面板打开时 `aria-expanded="true"` 且按钮高亮绿色光晕。
  - `#custom-panel`：`backdrop-filter: blur(6px)`、`box-shadow: rgba(12, 153, 134, 0.718) 5px 0 15px, rgba(0, 0, 0, 0.35) 0 16px 36px`、`border-radius: 18px`、桌面位置 `(232, 12, 280, 124)`；手机 `(12, 12, 300, 124)`，视口 390 无横向溢出（`scrollWidth == innerWidth`）。
- 交互（`verify-live.json`，21 项状态检查 + 手机检查）：
  - 悬停展开侧边栏点击按钮 → 面板打开，`aria-hidden="false"`，`aria-expanded="true"`，侧边栏带 `sidebar-custom-open` 保持展开；鼠标移出侧边栏后面板与侧边栏均保持展开。
  - 取消勾选「背景遮罩」→ 复选框 `checked=false`、`.bg-fx-mask` 计算样式 `display: none`、`PzBackgroundMask.isEnabled() === false`、`CIPHERTOOL_BG_MASK_V2 === 'off'`；面板保持打开；刷新后保持隐藏并同步未勾选；再次勾选恢复。
  - 关闭方式：`Esc`（焦点回到入口按钮）、点击面板外部、点击关闭按钮（焦点回到入口按钮）、再次点击入口按钮均关闭面板并重置 `aria-expanded="false"`/`aria-hidden="true"`；键盘 `Enter` 打开面板后焦点落到关闭按钮。
  - 置顶态：面板可打开/关闭，取消「背景遮罩」不影响 `sidebar-pinned`；关闭面板后侧边栏仍保持置顶。
  - 点击侧边栏「WorkFlow」菜单项：面板先关闭并正常切换模块，无报错。
  - 手机：点按入口按钮打开面板（`sidebar-custom-open`），点按「背景遮罩」取消勾选后遮罩隐藏且面板保持打开，点按面板外（350, 650）后关闭面板并收起侧边栏（`sidebar-suppressed`）。
- 联动：`background-effects.js` 读取已保存的开关状态（新键）并清理旧键，初始即按状态显示/隐藏遮罩，避免先显示再隐藏的闪烁；`modules.js` 的 `loadVersion` fallback 更新为 `20261229-02`。
- 语法检查：`node --check` 通过（`0_sidebar_funtion.js`、`background/background-effects.js`、`modules.js`）。
- 部署一致性：线上 4 个变更文件 sha256 与 `deploy-stage-v2/SHA256SUMS` 完全一致（`0_zhuyeyangshi.css` 本轮未改，仍为 `23dbacaa…`）。

## 变更明细

- `frontendciphertool/index.html`
  - 版本 `20261228-08` → `20261229-01`（首版）→ `20261229-02`（默认开启调整）：`CIPHERTOOL_ASSET_VERSION`、CSS/modules preload 与引用、`background-effects.js` 查询参数、`modules.js` fallback。
  - `#sidebar-extra-btn` 增加滑杆图标与 `aria-label="自定义面板"`、`title`、`aria-haspopup="dialog"`、`aria-expanded="false"`、`aria-controls="custom-panel"`。
  - `</aside>` 后新增 `#custom-panel`：标题、关闭按钮、带原生复选框的「背景遮罩」选项（默认 `checked`）。
- `frontendciphertool/0_zhuyeyangshi.css`
  - 新增 `.custom-panel*`、`.sidebar-extra-icon`、`.sidebar-extra-btn[aria-expanded="true"]` 样式；手机端面板宽度自适应。
  - 给侧边栏展开态选择器补充 `.sidebar.sidebar-custom-open`（含收起态反向 `:not(.sidebar-custom-open)` 与 `input-compact.css` 收起态标题规则覆盖），面板打开时保持展开外观。
- `frontendciphertool/0_sidebar_funtion.js`
  - 新增自定义面板逻辑：入口按钮开关（含触屏手势误触保护）、关闭按钮、`Esc`、点击外部关闭、广播 `aria-*`、打开时同步复选框、侧边栏 `sidebar-custom-open` 状态。
  - 触屏点击外部收起侧边栏的判断把面板内点按视为侧边栏内部，避免操作复选框时侧边栏被收起。
  - 背景遮罩偏好键更新为 `CIPHERTOOL_BG_MASK_V2`。
- `frontendciphertool/background/background-effects.js`
  - 读取/保存 `CIPHERTOOL_BG_MASK_V2`（默认开启），清理旧键 `CIPHERTOOL_BG_MASK`，暴露 `window.PzBackgroundMask = { isEnabled, setEnabled }`，初始按保存状态隐藏遮罩。
- `frontendciphertool/modules.js`
  - `loadVersion` fallback `20261226-09` → `20261229-01` → `20261229-02`。

## 说明 / 限制

- 仓库 `main` 尚未包含线上已有的其他前端改动；本分支的 5 个文件以当前线上版本为基线，因此与 `main` 的 diff 除本工单改动外还包含线上已有但尚未合并进 `main` 的改动（与本工单无关）。
- 行尾与 `main` 保持一致（`index.html` CRLF、`modules.js` CRLF、其余 LF）；部署到线上时 `0_sidebar_funtion.js`/`modules.js` 按线上现有行尾写回，功能无差异。
- `20261229-02` 一次性重置旧版背景遮罩偏好（清理 `CIPHERTOOL_BG_MASK`），之后用户手动取消勾选仍会被记住为关闭。
- 手机端验证使用 Chromium 移动端模拟（触摸点按 + `:hover` 模拟展开侧边栏），未在实体手机上验证；触摸手势误开面板的保护逻辑与既有置顶按钮相同。
- 本环境未配置自动合并 CLI，PR 需人工审查后合并；线上已直接部署。
