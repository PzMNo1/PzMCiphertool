# 自定义面板调整：验证记录

## 范围

- 去掉自定义面板右上角的关闭 `X`。
- 自定义面板整体下移：桌面与手机 `top: 12px → 64px`，手机端打开后顶部侧边栏圆形按钮保持可见、可点按。
- 说明文字：`控制页面背景上的暗色遮罩层` → `通过遮罩层切换白天/夜间模式`。
- 仅动自定义面板相关标记、样式、交互；背景遮罩逻辑不变。

## 基线 / 对比版本

| 项目 | 版本 |
| --- | --- |
| Before（线上真实页面） | `https://www.paomian233.com/index.html`，`CIPHERTOOL_ASSET_VERSION = 20261229-03` |
| After（部署后线上真实页面） | `https://www.paomian233.com/index.html`，`CIPHERTOOL_ASSET_VERSION = 20261229-04` |

同一套 Playwright 脚本/视口/操作/主题分别采集 Before 与 After；全新浏览器上下文、禁用 Service Worker。截图与原始数据见：

- `before-after-desktop-closeup.png`、`before-after-desktop-full.png`、`before-after-mobile-panel-open.png`
- 原始截图：`before-*.png`、`after-*.png`
- 状态采集：`before-capture.json`、`after-capture.json`
- 完整检查结果：`verify-live.json`

## 截图场景

- 桌面 1440×900：悬停侧边栏展开 → 点击自定义按钮打开面板 → 鼠标移开。
- 手机 390×844 @2x（`is_mobile + has_touch`）：侧边栏展开 → 点按自定义按钮打开面板。

## 实测结果（线上 `20261229-04`，Playwright Chromium）

- 页面无 `pageerror`，无失败请求；`index.html`、`0_zhuyeyangshi.css?v=20261229-04`、`0_sidebar_funtion.js?v=20261229-04`、`background/background-effects.js?v=20261229-04`、`modules.js?v=20261229-04` 均返回 200。
- 关闭 X：DOM 中 `#custom-panel-close` / `.custom-panel-close` 数量为 0；`.custom-panel-close` 样式已删除。
- 面板位置：桌面 `(232, 64, 280, 123)`，手机 `(12, 64, 300, 123)`；Before 为桌面 `(232, 12, 280, 124)`、手机 `(12, 12, 300, 124)`。
- 文案：标题 `自定义面板`、选项标题 `背景遮罩`、说明 `通过遮罩层切换白天/夜间模式`。
- 自定义按钮开关（桌面鼠标）：点击打开 → 再点关闭 → 再点重新打开，`aria-expanded` 与面板 `.open`/`aria-hidden` 同步。
- 自定义按钮开关（手机触摸）：打开面板后移开指针，按钮中心点命中自定义按钮（`elementFromPoint` 为按钮内 SVG 路径）；点按后关闭，面板 `.open=false`、侧边栏恢复收起；重新展开侧边栏并点按可再次打开。
- 键盘：聚焦自定义按钮按 `Enter` 打开，再按 `Enter` 关闭；`Escape` 关闭并把焦点留在自定义按钮。
- 外部点击关闭、点击侧边栏菜单先关闭面板再切换模块、置顶侧边栏状态下按钮开关均正常。
- 背景遮罩开关：桌面与手机点按复选框均可在开启/关闭间切换，面板保持打开，遮罩 `display` 与 `localStorage.CIPHERTOOL_BG_MASK_V2` 同步；手机无横向溢出（`scrollWidth == innerWidth == 390`）。
- `node --check` 通过（`0_sidebar_funtion.js`、`modules.js`）。

## 变更文件

- `frontendciphertool/index.html`：移除 `#custom-panel-close` 按钮及 SVG；更新说明文字；版本 `20261229-03 → 20261229-04`。
- `frontendciphertool/0_zhuyeyangshi.css`：`.custom-panel` 桌面/手机 `top: 12px → 64px`；删除 `.custom-panel-close` 样式；简化 `.custom-panel-head`。
- `frontendciphertool/0_sidebar_funtion.js`：移除关闭按钮引用、事件与键盘打开时的焦点转移。
- `frontendciphertool/modules.js`：`loadVersion` fallback `20261229-03 → 20261229-04`。

## 部署

- 线上目录：`/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`
- 部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/panel-toggle-tweak-20261229-035413/`（含 `SHA256SUMS`）
- 部署版本：`20261229-03 → 20261229-04`
- 线上四个文件 sha256：
  - `index.html` `d00c25a86f30aeef84e42e2ace5777d8a5f363aab04aab789d38fa893d2985ca`
  - `0_sidebar_funtion.js` `55e4c70bb0b0c5098806e29ed4c8bdc383499a2d04ea78e220878890094a3286`
  - `0_zhuyeyangshi.css` `4f63fd8c0e1b50a4f15bf3ff92113c275aa14feafa0f6e659f735cdfeaf4e731`
  - `modules.js` `2cc9a94db288cf99dd58226298ba97a03a3ab9b3d7971300be90d896ce8f0b19`

## 说明 / 限制

- 本 PR 以 `agent/custom-panel-button-0d8b9401baab`（PR #95）为基线；线上基线 `20261229-03` 同时包含 PR #96 已部署到线上的空间类修复（该 PR 不改版本引用文件），本分支只改自定义面板相关文件与版本。
- 保留既有的点击面板外 / `Escape` / 点击菜单项关闭面板行为；顶部关闭 `X` 已按需求移除。
- 手机端验证为 Chromium 移动端模拟；触摸点按与按钮命中均已用真实触摸事件验证，未在实体手机上实测。
- 本环境未配置自动合并 CLI，请人工审查后合并 PR。
