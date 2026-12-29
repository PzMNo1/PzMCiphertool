# 电子实验室 PCB 布局替换为 ZiroEDA · 验证记录（20261230-10）

## 场景与基线

- 页面：`https://www.paomian233.com/index.html`（线上站点）
- 操作路径：侧边栏打开「电子实验室」→ 点击右上角子模块按钮（Before 为「电路板布局」，After 为「ZiroEDA」）
- 环境：全新浏览器上下文、zh-CN、禁用 Service Worker；桌面 1440×900；手机 390×844 @2x（`is_mobile + has_touch`）
- **Before 基线**：线上资源版本 `20261229-05`（2026-12-29 08:55:34 +0800 采集），子模块为旧 tscircuit `electronic/PCBLayout`，默认显示 DFX 参考板预览
- **After 变更版**：线上资源版本 `20261229-14`（2026-12-29 23:36 +0800 采集），子模块为本地部署的开源 ZiroEDA，默认显示模板工程 `ecc83` 的 PCB 预览；界面为站内暗蓝 + 青色霓虹玻璃拟态主题，界面语言固定简体中文

截图对比：

- [before-after-desktop.png](./before-after-desktop.png)
- [before-after-mobile.png](./before-after-mobile.png)
- 原始截图：`before-desktop-pcb.png` / `after-desktop-ziroeda.png` / `before-mobile-pcb.png` / `after-mobile-ziroeda.png`
- 手机双指缩放验证截图：`after-mobile-pinch-in.png` / `after-mobile-pinch-out.png`
- 采集数据：`before-capture.json` / `after-capture.json` / `after-lang-capture.json`（脚本见工单 `scripts/verify_live_final.py`、`scripts/verify_live_lang.py`）
- 语言修复截图（浏览器 locale=it-IT）：`after-desktop-lang-it.png` / `after-mobile-lang-it.png`

## 本轮用户反馈对应的改动

1. **默认是模板预览**：ZiroEDA 子模块默认入口为 `./electronic/ZiroEDA/demo/ecc83/pcb/`，打开即显示模板工程 ecc83 的 PCB 布局预览（带「保存副本」入口）。
2. **手机端可用**：本地构建通过 `pzma-prelude.js` 解除上游屏幕/触控设备门禁；外层 `electronicLabUpdateZiroedaScale()` 在 `<1024px` 视口下以 1024px 虚拟桌面宽度渲染并缩放适配，无「需要更大的屏幕」。
3. **顶部栏与菜单**：按要求隐藏 ZiroEDA 顶部标题栏 `.ze-titlebar`；**保留**「文件 / 编辑 / 视图 / 放置 / 布线 / 检查 / 工具 / 偏好设置」菜单栏，仅隐藏菜单栏里的「帮助」菜单（`pzma-prelude.js` 给文字为 帮助/Help 的 `.ze-menu` 加 `data-pzma-help="1"`，`pzma-overrides.css` 隐藏）。
4. **去掉顶部提示**：构建未设置 `VITE_LEARN_URL`，欢迎提示不渲染，并用 `.ze-home-center > .ze-infobar { display:none }` 兜底；首页 `welcomeVisible=false`。
5. **科幻玻璃拟态主题**：`pzma-overrides.css` 追加主题层，改写 ZiroEDA 的 CSS 变量（`--chrome-bg`、`--panel-bg`、`--content-bg`、`--ctl-face`、`--selection-bg` 等为半透明深蓝，青色 `#40e0ff` 为强调色），并为顶栏菜单、下拉菜单、工具栏、面板、按钮、输入框/下拉框、标签页、列表/树、模板卡片、弹窗（含模糊遮罩）、提示框、滚动条等加透明模糊（`backdrop-filter`）、青色发光边框与悬停发光；预览画布本身保持原样。
6. **手机双指缩放**：`pzma-prelude.js` 捕获双指触摸，把双指距离变化换算为 ZiroEDA 画布已有的 Ctrl+滚轮缩放事件（`WheelEvent` 发到触摸点的 canvas，锚点在中点）；用 Chromium CDP 双指触摸模拟验证，放大/缩小前后画布截图明显变化（`pinch_zoomed_visual_change=true`）。
   7. **修复菜单点不开**：主题里给 `.ze-framechrome` 加了 `backdrop-filter` 后形成独立层叠上下文，下拉菜单被后面的画布/工具栏盖住；已给 `.ze-framechrome` 设置 `position:relative; z-index:50`，下拉菜单恢复在最上层（桌面/手机点击命中测试 `hitInsideDropdown=true`）。手机端（含线上 mobile-lab-layout 改动）在 `max-width:1024px and min-height:720px` 下菜单栏 64px / 菜单字号 30px / 下拉项 64px，横屏矮视口仅保留菜单栏/下拉项放大；实机触摸点击可正常展开。
   8. **隐藏左侧空属性面板**：`pzma-prelude.js` 监听 `.ze-leftdock`，当唯一面板为「未选择对象」且 `.ze-pgrid` 为空时给 dock 标记 `data-pzma-empty="1"`，`pzma-overrides.css` 将其与相邻 `.ze-dock-sash` 隐藏，画布左移扩展；选中对象后属性表出现即自动恢复。
   9. **去掉在线客服挂件**：本地构建 `main-*.js` 中客服组件不再渲染且默认客服地址置空，`pzma-overrides.css` 兜底隐藏 `.ze-chat-frame/.ze-chat-handle/.ze-chat-close`；实测 `chatEls=0`、无外部 `ziroeda.com/chat-widget` 子 frame，底部不再出现蓝色客服气泡。
10. **本地化、不登录**：ZiroEDA 构建产物在 `frontendciphertool/electronic/ZiroEDA/`（上游 commit `b973edb75927d5352fde3c4b574c5815a11ec34d`，GPL-3.0-or-later）；未配置 Supabase / Sentry / 聊天 / Learn，账号登录与云同步关闭；内部不再跳转 `designer.ziroeda.com`。说明见 `electronic/ZiroEDA/PZMA-README.md`。
11. **AGENTS.md / PR 证据同步更新**：`electronic/Agents.md` 等文档同步菜单、主题、双指缩放与本地化说明。
12. **界面固定简体中文**：用户反馈在浏览器语言为意大利语时整个 ZiroEDA 界面显示意大利语。原因是 ZiroEDA 的 `system.language` 默认 `Default`，会从 `navigator.languages` 选首个有翻译的语言（`designer/src/pgm_language.ts` → `common/pgm_base.ts`）。`pzma-prelude.js` 在应用启动前把 `navigator.language` / `navigator.languages` 覆写为 `zh-CN` / `['zh-CN','zh']`，并把已存的 `ziroeda.common` 里 `system.language` 改写为「简体中文」；不跟随浏览器/系统语言。同时同步线上 `20261229-13` 基线（含 mobile-lab-layout 对 `pzma-overrides.css`、`electionic_lab.css`、`Agents.md` 等修改），资源版本 bump 到 `20261229-14`。

## After 线上验证结果（20261229-14）

关键检查项（完整数据见 [after-capture.json](./after-capture.json)）：

- 资源版本：`window.CIPHERTOOL_ASSET_VERSION === "20261229-14"`；`index.html`、`modules.js`、`electronic_lab.js`、`pzma-prelude.js?v=20261229-14`、`pzma-overrides.css?v=20261229-14`、`assets/main-C8a3pg8b.js?v=20261229-14` 均返回 200。
- 子模块按钮：`电路模拟`、`ZiroEDA`；旧 `#pcb-frame` / `#electronic-submodule-pcb` / 旧全局不存在，无 `PCBLayout` 请求。
- 默认预览：`#ziroeda-frame` 加载 `./electronic/ZiroEDA/demo/ecc83/pcb/?v=20261229-14`，iframe 标题为 `ecc83-pp.kicad_pcb [ecc83-pp], PCB 编辑器 · ZiroEDA`，含 `top_cu` / `ecc83` 等 PCB 预览内容。
- 顶部栏/菜单：桌面可见菜单为「文件 编辑 视图 放置 检查 工具 偏好设置」「文件 编辑 视图 放置 布线 检查 工具 偏好设置」；`titlebarVisible=0`、`menubarVisible=2`、`helpVisible=false`。点击「文件」后下拉框 rect `[0,30,251,356]`，命中测试 `hitInsideDropdown=true`（在画布之上可见）。首页可见「文件 编辑 视图 工具 偏好设置」等菜单且无帮助。
- 主题生效：`framechromeBg` 为 `linear-gradient(rgba(4, 20, 40, 0.86)...)`，`framechromeBorder=rgba(64, 224, 255, 0.22)`，`panelBg` 为半透明深蓝渐变，`primaryBtnBg` 为青色/蓝紫渐变，`rootBg` 为暗蓝 + 青色/紫色径向渐变。
- 空属性面板：桌面与手机 `.ze-leftdock[data-pzma-empty="1"]` 均为 `display:none`，画布向左扩展；左侧仍保留垂直工具栏。`chatEls=0`、`chatFrames=[]`，无外部客服挂件与同源递归 frame。
- 手机 390×844 @2x：iframe `width:1024px; height:2042.75px; transform:scale(0.380859)` 铺满 `[0,66,390,778]`，无横向溢出、无门禁页、无登录墙，菜单栏 56px 虚拟高度（放大点击区）可见且无「帮助」；真实触摸点击「文件」可展开下拉（`hitInsideDropdown=true`、项高 56px）；CDP 双指放大/缩小后画布截图差异明显（`pinch_diff_in=295.358`、`pinch_zoomed_visual_change=true`）。
- 首页（`/electronic/ZiroEDA/`）：无门禁、无登录墙、标题栏隐藏、菜单栏可见且无「帮助」、欢迎提示不显示。
- 错误/失败请求：无 `pageerror`；仅 CircuitJS 既有 `Service Worker registration failed` 提示（测试禁用 Service Worker 时），以及切换标签/关闭测试上下文时 CircuitJS 脚本与 R2 库索引的请求中止（非功能失败，无 PCBLayout 请求）。

## 语言修复验证（`locale="it-IT"`，20261229-14）

完整数据见 [after-lang-capture.json](./after-lang-capture.json)。

- 桌面直接访问 `/electronic/ZiroEDA/demo/ecc83/pcb/?v=20261229-14`（Playwright locale `it-IT`）：`navigator.language` 被 prelude 覆写为 `zh-CN`、`navigator.languages=['zh-CN','zh']`；菜单为「文件 编辑 视图 放置 布线 检查 工具 偏好设置」，`helpVisible=false`、`titlebarVisible=0`、`html lang=zh-CN`、无门禁/登录墙；截图 `after-desktop-lang-it.png`。
- 手机入口（390×844@2x，locale `it-IT`，站点 → 电子实验室 → ZiroEDA）：iframe 内菜单同为中文，`helpVisible=false`，模板 PCB 预览正常；截图 `after-mobile-lang-it.png`。
- 已存偏好测试：把 `ziroeda.common` 的 `system.language` 设为 `Italiano` 后重载，prelude 将其改写为 `简体中文`，界面显示中文。
- 无新增 `pageerror`（手机端仅 CircuitJS 既有 Service Worker 提示）。

## 工程与许可

- 本地 ZiroEDA 目录约 158MB（1360+ 个文件）；包含上游 `LICENSE`、`NOTICE.md` 与本地说明 `PZMA-README.md`；未打包完整上游源码，构建来源、commit 与本地改动清单记录在 `PZMA-README.md`。
- 本地改动：`index.html`（注入 prelude/overrides、移除 PWA manifest/register 与 canonical/og）；修正构建产物中写死的 `/templates/`、`/fonts/`、`/models3d_catalog.json` 根路径；增加 `demo/ecc83[/pcb]/index.html` 深链副本；删除 `sw.js` / `workbox-*.js` / `registerSW.js` / `_headers` / `robots.txt` / `sitemap.xml` / `bridge.html`。
- `node --check` 通过：`modules.js`、`electronic_lab.js`、`pzma-prelude.js`、`assets/main-C8a3pg8b.js`。

## 部署

- 本轮（强制中文 + 同步线上 20261229-13 基线）部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-lang-20261229-233539/`。
- 上一轮（菜单层级/空面板/客服/手机菜单）部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-uifix-20261229-131412/`。
- 上一轮主题/双指缩放备份：`ziroeda-theme-20261229-130534/`。
- 上一轮菜单修复备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-menu-fix-20261229-125852/`；更早本地化备份：`ziroeda-local-20261229-102938/`、旧 tscircuit 备份：`ziroeda-replace-20261229-085643/`。
- 已更新线上 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`：`index.html`（资源版本 `20261229-13 → 20261229-14`）、`modules.js`、`electronic/electronic_lab.js`、`electronic/electionic_lab.css`、`electronic/Agents.md`、`electronic/ZiroEDA/{pzma-prelude.js,pzma-overrides.css,index.html,PZMA-README.md,demo/ecc83/index.html,demo/ecc83/pcb/index.html}`。

## 限制与说明

- 手机端是「1024px 虚拟桌面宽度整体缩放 + 双指缩放画布」方式，不是原生触控 UI；小字可双指放大画布或放大页面，复杂布线仍建议电脑端。
- ZiroEDA 内部菜单保留（帮助菜单按要求隐藏）；完整工程管理器可通过 `/electronic/ZiroEDA/` 访问。
- KiCad 完整符号/封装/3D 库仍按需从 ZiroEDA 公共库主机加载（本地 subset 兜底），离线时部分库不可用。
- 主题通过覆盖 CSS 变量与组件规则实现，预览画布与上游图层配色保持原样；升级 ZiroEDA 时需按 `PZMA-README.md` 重建并重放修改。


## 手机菜单切换修复（20261230-09 修复，20261230-10 复验）

用户反馈：在手机上「来回切换功能栏（顶部菜单）时面板闪退，还要重新再点一次」。原因：触摸点击会合成 `mouseover`/`mouseout` + `click`；React 的 `onMouseEnter` 会在悬停事件里先把当前打开的菜单切到被点的菜单，随后同一次点击的 `click` 又把该菜单切换为关闭，所以切换顶部菜单必须点两次（同一次点击实际只把菜单关掉）。桌面鼠标因为悬停即切换，不受影响。

修复：`ZiroEDA/pzma-prelude.js` 在触摸输入（`touchstart/touchend`、`sourceCapabilities.firesTouchEvents`）后拦截顶部菜单标题上的合成 `mouseover/mouseenter/mouseout`（`mouseout` 看 `relatedTarget`），让点击只走 `onClick` 一次：点另一个菜单直接切换、点当前菜单才关闭；下拉菜单项、桌面鼠标悬停/点击逻辑不变。

验证（Playwright Chromium，手机 390×844@2x + 真实触摸事件/ CDP touch；脚本 `scripts/verify_live_menu.py`）：

- **Before**（线上 `20261230-08`，修复前，2026-12-30 04:00:51 +0800 采集）：点「检查」打开后再点「放置」一次 → `open=[]`（菜单被关掉，需再点第二次）；截图 `before-menu-mobile-1-check-open.png` / `before-menu-mobile-2-after-one-tap-place.png`；数据 `menu-capture-before.json`。
- **After**（线上 `20261230-10`；修复随 `20261230-09` 于 04:01:40 上线，之后其他工单仅改了根 `index.html`/`modules.js` 的资源版本，未动 ZiroEDA 文件；2026-12-30 04:02:30 采集）：每次单击直接切换：`检查 → 放置 → 布线 → 视图`，再点已打开的 `视图` 关闭，`检查 → 布线`，再点已打开的 `布线` 关闭；`afterOneTapPlace.open=['放置']`；截图 `after-menu-mobile-1-check-open.png` / `after-menu-mobile-2-after-one-tap-place.png`；数据 `menu-capture-after.json`。
- 对比图：`before-after-menu-switch.png`（同一路径：电子实验室 → ZiroEDA 模板预览 → 先点「检查」→ 再点「放置」一次）。
- 桌面 1440×900 回归：鼠标点击「检查」打开、移到「放置」悬停切换为「放置」、点画布关闭，均正常（`menu-capture-after.json` 的 `desktop`）。
- 无 pageerror。
- 本轮部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-menu-touch-20261230-040140/`；部署文件：`index.html`（`20261230-08 → 20261230-09`）、`modules.js`、`electronic/electronic_lab.js`、`electronic/Agents.md`、`electronic/ZiroEDA/{index.html,demo/ecc83/index.html,demo/ecc83/pcb/index.html,PZMA-README.md,pzma-prelude.js}`。
