# 电子实验室 PCB 布局替换为 ZiroEDA · 验证记录

## 场景与基线

- 页面：`https://www.paomian233.com/index.html`（线上站点）
- 操作路径：侧边栏打开「电子实验室」→ 点击右上角子模块按钮（Before 为「电路板布局」，After 为「ZiroEDA」）
- 环境：全新浏览器上下文、zh-CN、禁用 Service Worker；桌面 1440×900（`device_scale_factor=1`）；手机 390×844 @2x（`is_mobile + has_touch`）
- **Before 基线**：线上资源版本 `20261229-05`（2026-12-29 08:55:34 +0800 采集），子模块为旧 tscircuit `electronic/PCBLayout`
- **After 变更版**：线上资源版本 `20261229-06`（2026-12-29 08:57:17 +0800 采集），子模块为内嵌开源 ZiroEDA

截图对比：

- [before-after-desktop.png](./before-after-desktop.png)（Before：旧电路板布局；After：ZiroEDA）
- [before-after-mobile.png](./before-after-mobile.png)（Before：旧移动端 TSX 工作台；After：ZiroEDA 上游的移动端提示）
- 原始截图：`before-desktop-pcb.png` / `after-desktop-ziroeda.png` / `before-mobile-pcb.png` / `after-mobile-ziroeda.png`
- 采集数据：`before-capture.json` / `after-capture.json`（脚本见工单 `scripts/verify_live.py`）

## Before 基线采集结果（20261229-05）

```json
{
  "version": "20261229-05",
  "buttons": ["电路模拟", "电路板布局"],
  "activePanel": "electronic-submodule-pcb",
  "pcbSrc": "./electronic/PCBLayout/index.html?v=20261027-16&prewarm=1",
  "mask": false,
  "pageerrors": [],
  "failed_requests": []
}
```

## After 线上验证结果（20261229-06）

采集数据见 [after-capture.json](./after-capture.json)，关键检查项：

- 资源版本：`window.CIPHERTOOL_ASSET_VERSION === "20261229-06"`；`index.html`、`modules.js`、`electronic_lab.js`、`electionic_lab.css`、`agentmaster.js` 均返回 200。
- 子模块按钮：`电路模拟`（`data-panel="simulation"`）与 `ZiroEDA`（`data-panel="ziroeda"`, `data-mode="EDA"`）；页面不再出现「电路板布局」按钮。
- 旧工作台已移除：`#pcb-frame` / `#electronic-submodule-pcb` 数量为 0；`window.electronicLabWritePcbCode` / `electronicLabReadPcbCode` / `PzmaPcbEditor` 均为 `undefined`；全程无 `PCBLayout` 请求。
- ZiroEDA iframe：`#ziroeda-frame` 的 `src=https://designer.ziroeda.com/`，在 1440×900 下铺满内容区（`[0,109,1440,791]`）；iframe 内加载出 ZiroEDA 工程管理器（含「原理图编辑器」「PCB 编辑器」「封装编辑器」等入口）。在 iframe 内点击「PCB 编辑器 → 新建工程...」可正常打开新建工程/模板对话框。
- 加载遮罩：进入电子实验室约 900ms 后后台预热 ZiroEDA；预热完成后点击 ZiroEDA 遮罩立即收起（实测 0.04s）。在预热前（进入后 80ms）立即点击 ZiroEDA，遮罩保持显示（`active=true`），iframe 加载完成后收起。遮罩内提供「在新标签页打开 ZiroEDA ↗」兜底链接（`https://designer.ziroeda.com/`）。
- 子模块切换：从 ZiroEDA 切回「电路模拟」正常（CircuitJS iframe 正常加载）；再次切回 ZiroEDA 不重新加载 iframe、无遮罩；`window.electronicLabShowSubmodule('ziroeda')` 可正确切换到 ZiroEDA 面板（供 Agentmaster `switch_submodule` 使用）。
- 手机 390×844 @2x：点击悬浮胶囊中的 `ZiroEDA` 后 iframe 铺满（`[0,66,390,778]`），无横向溢出；ZiroEDA 自身显示「ZiroEDA 需要更大的屏幕」（上游对移动端的正式提示）；悬浮胶囊按钮仍可点回「电路模拟」。
- 页面无 `pageerror`，无失败请求（快速点击上下文中关闭页面时 CircuitJS 自身的 `circuitjs1.nocache.js` 请求被浏览器中止，属既有的关闭清理行为）。
- 测试环境禁用 Service Worker 时，CircuitJS iframe 会打印既有的 `Service Worker registration failed` 控制台错误；不涉及 ZiroEDA 或本次改动。正常放行 Service Worker 时，无本次改动引入的页面错误和失败请求。

## 代码检查

- `node --check` 通过：`modules.js`、`electronic/electronic_lab.js`、`agentmaster/agentmaster.js`。
- 仓库内全量搜索确认：`PCBLayout`、`edit_pcb_code`、`read_pcb_code`、`PzmaPcbEditor`、`tscircuit`、`pcb-frame` 仅保留在说明「已移除」的文档条目中；`electronic/PCBLayout/` 目录已删除（含 14MB vendor 资源）。
- `agentmaster.js` 移除：`edit_pcb_code` / `read_pcb_code` 工具声明、提示词、`<pcb_code>` 解析、参数别名、意图识别与实现函数；新增 `switch_submodule` 的 `ziroeda` 目标支持（同时兼容 `pcb`/`eda`），提示词说明 ZiroEDA 为跨源外部页面、工具不可读写其工程。

## 部署

- 线上备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/ziroeda-replace-20261229-085643/`（包含改动前 7 个文件与旧 `electronic/PCBLayout` 目录）。
- 已更新线上 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`：
  - `index.html`（资源版本 `20261229-05 → 20261229-06`，`electionic_lab.css` 引用版本 `20261216-29 → 20261229-06`）
  - `modules.js`、`electronic/electronic_lab.js`、`electronic/electionic_lab.css`
  - `agentmaster/agentmaster.js`、`agentmaster/Agents.md`、`electronic/Agents.md`
  - 删除 `electronic/PCBLayout/`
- 说明：Nginx 对不存在的路径会回退到站点 `index.html`（因此旧 `PCBLayout/index.html` URL 仍返回 200 的首页 HTML），但站点已无任何引用，且页面不会再发起该请求。

## 限制与说明

- ZiroEDA 以官方开源站点 iframe 方式内嵌（<https://designer.ziroeda.com/>，源码 <https://github.com/ZiroEDA/ziro-designer>，GPL-3.0-or-later），需要访问外网；未把完整 ZiroEDA 构建产物和 GPL 源码打包进本仓库。若上游站点不可用，用户可通过遮罩中的新标签页链接直接打开，或在后续改为自托管构建。
- ZiroEDA 官方不提供手机版，窄屏下会显示其「需要更大的屏幕」提示；旧版自研 PCB 移动端编辑能力随本次替换一并移除。
- ZiroEDA 是跨源 iframe，Agentmaster 无法再像旧版那样读写 PCB 代码；只保留打开 ZiroEDA 子模块的能力。
- 线上文件的所有权/换行符：`index.html` 保持 CRLF，`modules.js` 部署时规范为 LF，`electionic_lab.css` 保持线上 CRLF。
