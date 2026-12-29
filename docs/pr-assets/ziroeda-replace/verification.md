# 电子实验室 PCB 布局替换为 ZiroEDA · 验证记录（20261229-07）

## 场景与基线

- 页面：`https://www.paomian233.com/index.html`（线上站点）
- 操作路径：侧边栏打开「电子实验室」→ 点击右上角子模块按钮（Before 为「电路板布局」，After 为「ZiroEDA」）
- 环境：全新浏览器上下文、zh-CN、禁用 Service Worker；桌面 1440×900；手机 390×844 @2x（`is_mobile + has_touch`）
- **Before 基线**：线上资源版本 `20261229-05`（2026-12-29 08:55:34 +0800 采集），子模块为旧 tscircuit `electronic/PCBLayout`，默认显示 DFX 参考板预览
- **After 变更版**：线上资源版本 `20261229-07`（2026-12-29 10:30:00 +0800 采集），子模块为本地部署的开源 ZiroEDA，默认显示模板工程 `ecc83` 的 PCB 预览

截图对比：

- [before-after-desktop.png](./before-after-desktop.png)
- [before-after-mobile.png](./before-after-mobile.png)
- 原始截图：`before-desktop-pcb.png` / `after-desktop-ziroeda.png` / `before-mobile-pcb.png` / `after-mobile-ziroeda.png`
- 采集数据：`before-capture.json` / `after-capture.json`（脚本见工单 `scripts/verify_live_local.py`）

## 本轮用户反馈对应的改动

1. **默认是模板预览，不是新建文件面板**：ZiroEDA 子模块默认入口改为 `./electronic/ZiroEDA/demo/ecc83/pcb/`，打开即显示模板工程 ecc83 的 PCB 布局预览（带「保存副本」入口）；不再停在空工程管理器/新建工程面板。
2. **手机端可用**：本地构建中通过 `pzma-prelude.js` 移除上游的屏幕/触控门禁；外层 `electronicLabUpdateZiroedaScale()` 在 `<1024px` 视口下让 iframe 以 1024px 虚拟桌面宽度渲染并等比缩放适配。手机不再出现「ZiroEDA 需要更大的屏幕」。
3. **去掉 ZiroEDA 顶部栏与帮助**：`pzma-overrides.css` 隐藏 `.ze-framechrome`（ZiroEDA 自带标题栏 + 菜单栏，帮助菜单随之消失）；所有窗口的可见 `.ze-titlebar` / `.ze-menubar` 数量为 0。
4. **去掉顶部提示**：构建未设置 `VITE_LEARN_URL`，上游「New here? Build your first board... Start building」欢迎条不渲染；同时用 `.ze-home-center > .ze-infobar { display:none }` 兜底。首页实测 `welcomeVisible=false`。
5. **本地化、不登录**：ZiroEDA 构建产物放进 `frontendciphertool/electronic/ZiroEDA/`（上游 commit `b973edb75927d5352fde3c4b574c5815a11ec34d`，GPL-3.0-or-later）；构建未配置 Supabase / Sentry / 聊天 / Learn，账号登录与云同步关闭。首页与 PCB 预览直接可用，无登录墙（`bodyHasLogin=false`）；内部不再跳转 `designer.ziroeda.com`。构建与本地修改见 `electronic/ZiroEDA/PZMA-README.md`。
6. **不再自动请求外部应用脚本**：应用入口、样式、字体、模板预览均从本地 `/electronic/ZiroEDA/` 加载；页面响应中 `index.html`、`modules.js`、`electronic_lab.js`、`electionic_lab.css`、`agentmaster.js`、`pzma-prelude.js`、`pzma-overrides.css` 均 200。KiCad 完整元件库仍按需从 ZiroEDA 公共库主机加载（本地随包 subset 兜底）。
7. **AGENTS.md / PR 证据同步更新**：`electronic/Agents.md`、`agentmaster/Agents.md`、`agentmaster.js` 提示词改为本地 ZiroEDA 与模板预览描述。

## After 线上验证结果（20261229-07）

关键检查项（完整数据见 [after-capture.json](./after-capture.json)）：

- 资源版本：`window.CIPHERTOOL_ASSET_VERSION === "20261229-07"`。
- 子模块按钮：`电路模拟`（`data-panel="simulation"`）与 `ZiroEDA`（`data-panel="ziroeda"`, `data-mode="EDA"`）；旧 `#pcb-frame` / `#electronic-submodule-pcb` 与 `electronicLabWritePcbCode` / `electronicLabReadPcbCode` / `PzmaPcbEditor` 均不存在，无 `PCBLayout` 请求。
- 默认预览：`#ziroeda-frame` 的 `src=./electronic/ZiroEDA/demo/ecc83/pcb/`，iframe 内标题为 `ecc83-pp.kicad_pcb [ecc83-pp], PCB 编辑器 · ZiroEDA`，正文包含 `top_cu`、`ecc83` 等 PCB 预览内容，`has_pcb_preview=true`；`has_gate=false`。
- 顶部栏/帮助/欢迎条：iframe 内 `.ze-framechrome` 计算样式 `display:none`、高度 0；可见 `.ze-titlebar` 与 `.ze-menubar` 数量均为 0；欢迎提示不可见。
- 加载遮罩：后台预热后切换 ZiroEDA 遮罩 0.33s 收起；预热前（进入后 80ms）点击时遮罩先显示（active），iframe 加载完成后自动收起；遮罩外链指向本地 `./electronic/ZiroEDA/demo/ecc83/pcb/`。
- 交互：切回「电路模拟」正常；再切回 ZiroEDA 不重新加载、无遮罩；`window.electronicLabShowSubmodule('ziroeda')` 正常（Agentmaster `switch_submodule` 路径）。
- 手机 390×844 @2x：`#ziroeda-frame` 以 `width:1024px; height:2042.75px; transform:scale(0.380859)` 缩放铺满 `[0,66,390,778]`，无横向溢出；iframe 内容加载出 PCB 模板预览（非门禁页）；悬浮胶囊按钮可正常切回电路模拟。等待预览渲染完成后手机端截图见 `after-mobile-ziroeda.png`。
- 首页（`/electronic/ZiroEDA/`）：无门禁、无登录墙、无可见顶部栏/菜单栏、欢迎提示不显示；显示编辑器入口列表。
- 错误/失败请求：无失败请求、无 `pageerror`；测试禁用 Service Worker 时仅 CircuitJS 既有 `Service Worker registration failed` 控制台提示（与本次改动无关）。

## 工程与许可

- 本地 ZiroEDA 目录约 158MB（1360 个文件）；包含上游 `LICENSE`、`NOTICE.md` 与本地说明 `PZMA-README.md`；未把完整上游源码打包进仓库，构建来源、commit 与本地改动清单已记录在 `PZMA-README.md`。
- 本地改动：`index.html`（注入 prelude/overrides、移除 PWA manifest/register 与 canonical/og）；`assets/main-*.js`、`assets/outline_fonts-*.js`、`assets/pcb_edit_frame-*.js` 中写死的根路径 `/templates/`、`/fonts/`、`/models3d_catalog.json` 改为 `/electronic/ZiroEDA/` 前缀；增加 `demo/ecc83[/pcb]/index.html` 深链副本；删除 `sw.js` / `workbox-*.js` / `registerSW.js` / `_headers` / `robots.txt` / `sitemap.xml` / `bridge.html`。
- 开发期验证：本地 `http://127.0.0.1:5512` 预览（与线上相同文件）同样验证了桌面/手机、无门禁、无顶部栏、默认模板 PCB 预览与无 404；`node --check` 通过：`modules.js`、`electronic_lab.js`、`agentmaster.js`。

## 部署

- 线上备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-local-20261229-102938/`（改动前 7 个文件；上一轮 tscircuit 备份仍在 `ziroeda-replace-20261229-085643/`）。
- 已更新线上 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`：
  - `index.html`（资源版本 `20261229-06 → 20261229-07`，`electionic_lab.css` 引用版本同步）
  - `modules.js`、`electronic/electronic_lab.js`、`agentmaster/agentmaster.js`、`agentmaster/Agents.md`、`electronic/Agents.md`
  - 新增 `electronic/ZiroEDA/`（本地构建产物 + 覆盖文件 + 模板预览深链入口）
  - 旧 `electronic/PCBLayout/` 已在上轮删除。

## 限制与说明

- 手机端是「桌面版 1024px 虚拟宽度整体缩放」的预览/操作方式，不是原生触控 UI；文字较小，可双指放大页面。ZiroEDA 上游本身没有手机版，本改动通过本地覆盖解除设备门禁并缩放，复杂布线操作仍建议用电脑。
- 顶部标题栏与整行菜单栏（含帮助菜单）均已隐藏，因此 ZiroEDA 内部的 File/Edit 等菜单入口不可见；默认模板预览带「保存副本」按钮，可继续编辑/另存，也可直接通过 URL 进入 `/electronic/ZiroEDA/` 工程管理器。
- KiCad 完整符号/封装/3D 库仍需联网从 ZiroEDA 公共库主机按需加载；离线时使用本地随包子集，部分库可能缺失。
- 本地副本为上游构建产物 + 少量受控覆盖，升级时需按 `PZMA-README.md` 重新构建并重放修改；GPL-3.0-or-later，来源与许可文件已随目录保留。
