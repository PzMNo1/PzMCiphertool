# 电子实验室 PCB 布局替换为 ZiroEDA · 验证记录（20261229-09）

## 场景与基线

- 页面：`https://www.paomian233.com/index.html`（线上站点）
- 操作路径：侧边栏打开「电子实验室」→ 点击右上角子模块按钮（Before 为「电路板布局」，After 为「ZiroEDA」）
- 环境：全新浏览器上下文、zh-CN、禁用 Service Worker；桌面 1440×900；手机 390×844 @2x（`is_mobile + has_touch`）
- **Before 基线**：线上资源版本 `20261229-05`（2026-12-29 08:55:34 +0800 采集），子模块为旧 tscircuit `electronic/PCBLayout`，默认显示 DFX 参考板预览
- **After 变更版**：线上资源版本 `20261229-09`（2026-12-29 13:06 +0800 采集），子模块为本地部署的开源 ZiroEDA，默认显示模板工程 `ecc83` 的 PCB 预览；界面为站内暗蓝 + 青色霓虹玻璃拟态主题

截图对比：

- [before-after-desktop.png](./before-after-desktop.png)
- [before-after-mobile.png](./before-after-mobile.png)
- 原始截图：`before-desktop-pcb.png` / `after-desktop-ziroeda.png` / `before-mobile-pcb.png` / `after-mobile-ziroeda.png`
- 手机双指缩放验证截图：`after-mobile-pinch-in.png` / `after-mobile-pinch-out.png`
- 采集数据：`before-capture.json` / `after-capture.json`（脚本见工单 `scripts/verify_live_theme.py`）

## 本轮用户反馈对应的改动

1. **默认是模板预览**：ZiroEDA 子模块默认入口为 `./electronic/ZiroEDA/demo/ecc83/pcb/`，打开即显示模板工程 ecc83 的 PCB 布局预览（带「保存副本」入口）。
2. **手机端可用**：本地构建通过 `pzma-prelude.js` 解除上游屏幕/触控设备门禁；外层 `electronicLabUpdateZiroedaScale()` 在 `<1024px` 视口下以 1024px 虚拟桌面宽度渲染并缩放适配，无「需要更大的屏幕」。
3. **顶部栏与菜单**：按要求隐藏 ZiroEDA 顶部标题栏 `.ze-titlebar`；**保留**「文件 / 编辑 / 视图 / 放置 / 布线 / 检查 / 工具 / 偏好设置」菜单栏，仅隐藏菜单栏里的「帮助」菜单（`pzma-prelude.js` 给文字为 帮助/Help 的 `.ze-menu` 加 `data-pzma-help="1"`，`pzma-overrides.css` 隐藏）。
4. **去掉顶部提示**：构建未设置 `VITE_LEARN_URL`，欢迎提示不渲染，并用 `.ze-home-center > .ze-infobar { display:none }` 兜底；首页 `welcomeVisible=false`。
5. **科幻玻璃拟态主题**：`pzma-overrides.css` 追加主题层，改写 ZiroEDA 的 CSS 变量（`--chrome-bg`、`--panel-bg`、`--content-bg`、`--ctl-face`、`--selection-bg` 等为半透明深蓝，青色 `#40e0ff` 为强调色），并为顶栏菜单、下拉菜单、工具栏、面板、按钮、输入框/下拉框、标签页、列表/树、模板卡片、弹窗（含模糊遮罩）、提示框、滚动条等加透明模糊（`backdrop-filter`）、青色发光边框与悬停发光；预览画布本身保持原样。
6. **手机双指缩放**：`pzma-prelude.js` 捕获双指触摸，把双指距离变化换算为 ZiroEDA 画布已有的 Ctrl+滚轮缩放事件（`WheelEvent` 发到触摸点的 canvas，锚点在中点）；用 Chromium CDP 双指触摸模拟验证，放大/缩小前后画布截图明显变化（`pinch_zoomed_visual_change=true`）。
7. **本地化、不登录**：ZiroEDA 构建产物在 `frontendciphertool/electronic/ZiroEDA/`（上游 commit `b973edb75927d5352fde3c4b574c5815a11ec34d`，GPL-3.0-or-later）；未配置 Supabase / Sentry / 聊天 / Learn，账号登录与云同步关闭；内部不再跳转 `designer.ziroeda.com`。说明见 `electronic/ZiroEDA/PZMA-README.md`。
8. **AGENTS.md / PR 证据同步更新**：`electronic/Agents.md` 等文档同步菜单、主题、双指缩放与本地化说明。

## After 线上验证结果（20261229-09）

关键检查项（完整数据见 [after-capture.json](./after-capture.json)）：

- 资源版本：`window.CIPHERTOOL_ASSET_VERSION === "20261229-09"`；`index.html`、`modules.js`、`electronic_lab.js`、`pzma-prelude.js?v=20261229-09`、`pzma-overrides.css?v=20261229-09` 均返回 200。
- 子模块按钮：`电路模拟`、`ZiroEDA`；旧 `#pcb-frame` / `#electronic-submodule-pcb` / 旧全局不存在，无 `PCBLayout` 请求。
- 默认预览：`#ziroeda-frame` 加载 `./electronic/ZiroEDA/demo/ecc83/pcb/?v=20261229-09`，iframe 标题为 `ecc83-pp.kicad_pcb [ecc83-pp], PCB 编辑器 · ZiroEDA`，含 `top_cu` / `ecc83` 等 PCB 预览内容。
- 顶部栏/菜单：桌面可见菜单为「文件 编辑 视图 放置 检查 工具 偏好设置」「文件 编辑 视图 放置 布线 检查 工具 偏好设置」；`titlebarVisible=0`、`menubarVisible=2`、`helpVisible=false`。首页可见「文件 编辑 视图 工具 偏好设置」等菜单且无帮助。
- 主题生效：`framechromeBg` 为 `linear-gradient(rgba(4, 20, 40, 0.86)...)`，`framechromeBorder=rgba(64, 224, 255, 0.22)`，`panelBg` 为半透明深蓝渐变，`primaryBtnBg` 为青色/蓝紫渐变，`rootBg` 为暗蓝 + 青色/紫色径向渐变。
- 手机 390×844 @2x：iframe `width:1024px; height:2042.75px; transform:scale(0.380859)` 铺满 `[0,66,390,778]`，无横向溢出、无门禁页、无登录墙，菜单栏可见且无「帮助」；CDP 双指放大/缩小后画布截图差异明显。
- 首页（`/electronic/ZiroEDA/`）：无门禁、无登录墙、标题栏隐藏、菜单栏可见且无「帮助」、欢迎提示不显示。
- 错误/失败请求：无失败请求、无 `pageerror`；测试禁用 Service Worker 时仅 CircuitJS 既有 `Service Worker registration failed` 提示（与本次改动无关）。

## 工程与许可

- 本地 ZiroEDA 目录约 158MB（1360+ 个文件）；包含上游 `LICENSE`、`NOTICE.md` 与本地说明 `PZMA-README.md`；未打包完整上游源码，构建来源、commit 与本地改动清单记录在 `PZMA-README.md`。
- 本地改动：`index.html`（注入 prelude/overrides、移除 PWA manifest/register 与 canonical/og）；修正构建产物中写死的 `/templates/`、`/fonts/`、`/models3d_catalog.json` 根路径；增加 `demo/ecc83[/pcb]/index.html` 深链副本；删除 `sw.js` / `workbox-*.js` / `registerSW.js` / `_headers` / `robots.txt` / `sitemap.xml` / `bridge.html`。
- `node --check` 通过：`modules.js`、`electronic_lab.js`、`pzma-prelude.js`。

## 部署

- 本轮主题/双指缩放部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-theme-20261229-130534/`。
- 上一轮菜单修复备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-menu-fix-20261229-125852/`；更早本地化备份：`ziroeda-local-20261229-102938/`、旧 tscircuit 备份：`ziroeda-replace-20261229-085643/`。
- 已更新线上 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`：`index.html`（资源版本 `20261229-08 → 20261229-09`）、`modules.js`、`electronic/electronic_lab.js`、`electronic/Agents.md`、`electronic/ZiroEDA/{pzma-prelude.js,pzma-overrides.css,index.html,PZMA-README.md,demo/ecc83/index.html,demo/ecc83/pcb/index.html}`。

## 限制与说明

- 手机端是「1024px 虚拟桌面宽度整体缩放 + 双指缩放画布」方式，不是原生触控 UI；小字可双指放大画布或放大页面，复杂布线仍建议电脑端。
- ZiroEDA 内部菜单保留（帮助菜单按要求隐藏）；完整工程管理器可通过 `/electronic/ZiroEDA/` 访问。
- KiCad 完整符号/封装/3D 库仍按需从 ZiroEDA 公共库主机加载（本地 subset 兜底），离线时部分库不可用。
- 主题通过覆盖 CSS 变量与组件规则实现，预览画布与上游图层配色保持原样；升级 ZiroEDA 时需按 `PZMA-README.md` 重建并重放修改。
