# 把下载 App 按钮移到自定义面板：验证记录

## 范围

- 「下载 App」入口从 Agent 欢迎卡片标题右侧移到侧边栏「自定义面板」标题右侧。
- 链接目标保持不变：`/downloads/M-Agent.apk`（`download="M-Agent.apk"`）。
- 不改下载接口、不新增面板交互逻辑。

## 基线 / 对比版本

| 项目 | 版本 |
| --- | --- |
| Before（线上真实页面） | `https://www.paomian233.com/index.html`，`CIPHERTOOL_ASSET_VERSION = 20261229-04` |
| After（部署后线上真实页面） | `https://www.paomian233.com/index.html`，`CIPHERTOOL_ASSET_VERSION = 20261229-05` |

同一套 Playwright 脚本/视口/操作/主题分别采集 Before 与 After；全新浏览器上下文、禁用 Service Worker。截图与原始数据见：

- `before-after-desktop-panel-open.png`、`before-after-desktop-closeup.png`、`before-after-desktop-welcome-head.png`
- `before-after-mobile-panel-open.png`、`before-after-mobile-closeup.png`、`before-after-mobile-welcome.png`
- 原始截图：`before-*.png`、`after-*.png`
- 状态采集：`before-capture.json`、`after-capture.json`
- 完整检查结果：`verify-live.json`

## 截图场景

- 桌面 1440×900：Agent 首页；面板关闭（侧边栏收起）截欢迎区；悬停侧边栏展开 → 点击自定义按钮打开面板 → 鼠标移开，再截全页与近景。
- 手机 390×844 @2x（`is_mobile + has_touch`）：Agent 首页；先截收起状态的欢迎区；悬停展开侧边栏 → 触摸点按自定义按钮打开面板，再截全页与面板近景。
- 同一页面深色主题；欢迎卡片里的「换一批」引导文案为随机内容，Before/After 文案不同属正常。

## 实测结果（线上 `20261229-05`，Playwright Chromium）

- 页面无 `pageerror`，无失败请求；`index.html`、`0_zhuyeyangshi.css?v=20261229-05`、`model/2_damoxing.css?v=20261229-05`、`modules.js?v=20261229-05`、`model/ChatUI.js?v=20261229-05`、`0_sidebar_funtion.js?v=20261229-05`、`background/background-effects.js?v=20261229-05` 均返回 200。
- 入口位置：全页唯一下载链接在 `#custom-panel` 内（`panelDownloadCount = 1`）；`.agent-welcome-download` 与 `.agent-welcome-head` 在图片/视频/研究欢迎模式下数量均为 0；链接 `href="/downloads/M-Agent.apk"`、`download="M-Agent.apk"`。
- 面板位置与入口坐标（面板打开）：桌面面板 `(232, 64, 280, 124)`，链接 `(433, 77, 62, 24)`；手机面板 `(12, 64, 300, 124)`，链接 `(235, 77, 61, 24)`；链接位于面板内、与面板标题不重叠，`elementFromPoint` 命中 `A.custom-panel-download`。
- 下载：桌面点击链接、手机点按链接、键盘 Tab 聚焦后按 Enter 均触发下载，建议文件名 `M-Agent.apk`，下载无失败；点击后面板保持打开。`curl -I https://www.paomian233.com/downloads/M-Agent.apk` 返回 200、`Content-Disposition: attachment`、`Content-Length: 1150017`。
- 键盘：打开面板后按 Tab 可依次经过侧边栏搜索框、各菜单项，到达 `a.custom-panel-download`（第 11 个焦点），Enter 触发下载。
- 面板既有交互不受影响：背景遮罩复选框开/关同步遮罩 `display` 且面板保持打开；`Escape` 关闭面板。
- 响应式 320/360/390/430/768/1024/1440：面板与链接均在视口内、不重叠、无横向溢出（`scrollWidth == innerWidth`），加载无 `pageerror`。
- 样式：链接字号 `11.52px`（0.72rem）、字距 `0.6px`、颜色 `rgba(142, 231, 255, 0.72)`，hover 变亮为 `rgba(142, 231, 255, 0.98)`，沿用原欢迎区入口配色；焦点可见时显示绿色描边。
- `node --check` 通过（`model/ChatUI.js`、`modules.js`、`0_sidebar_funtion.js`、`background/background-effects.js`）。

## 变更文件

- `frontendciphertool/index.html`：`#custom-panel .custom-panel-head` 标题右侧新增 `<a class="custom-panel-download" href="/downloads/M-Agent.apk" download="M-Agent.apk">下载 App</a>`；资源版本 `20261229-04 → 20261229-05`（含 `model/2_damoxing.css` 查询版本 `20261228-07 → 20261229-05`）。
- `frontendciphertool/0_zhuyeyangshi.css`：新增 `.custom-panel-download` 及 `:hover` / `:focus-visible` 样式。
- `frontendciphertool/model/ChatUI.js`：`createWelcomePanel()` 去掉 `.agent-welcome-head` 包裹与 `.agent-welcome-download` 链接，欢迎标题恢复直接展示。
- `frontendciphertool/model/2_damoxing.css`：删除 `.agent-welcome-head`、`.agent-welcome-head .agent-welcome-title`、`.agent-welcome-download` / `:hover` 样式，恢复原 `.agent-welcome-title` 间距。
- `frontendciphertool/modules.js`：`loadVersion` fallback `20261229-04 → 20261229-05`。

## 部署

- 线上目录：`/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`
- 部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/move-download-button-20261229-085418/`（含 `SHA256SUMS`）
- 部署版本：`20261229-04 → 20261229-05`
- 线上五个文件 sha256（与分支一致）：
  - `index.html` `69346117e5f5cdb56be9dd18a1db885b64460ed39ee456bcee3e701891f12503`
  - `0_zhuyeyangshi.css` `058e0245321f4a76079406db8e0daec875518a9de682ed86ed3910cd5b1e101b`
  - `modules.js` `23a6245d8525a2948f8ae2258e7b2718f6fd18f27757013e73fbed0e16bc73ce`
  - `model/ChatUI.js` `845d86951cdca6f5fe229697e0647d809f7c33aa2d63384226c8baa33cbb9b3c`
  - `model/2_damoxing.css` `6e938d479a38505736e79fbe780df971f5cc32bcc7c9cb9c7f6c12184fcf8652`

## 说明 / 限制

- 本 PR 以 `agent/panel-toggle-tweak-b9878e0a1753`（PR #97）为基线（stacked）。为移除线上欢迎区的下载入口并保持 `ChatUI.js` / `2_damoxing.css` 与线上一致，分支带入了 PR #93 分支中已部署的这两个文件的线上版本；相对基线的 diff 因此包含此前线上已部署但尚未合并进 `main` 的改动，本工单实际改动见上。
- 本 PR 合并后，PR #93 中“下载 App 在欢迎标题右侧”的摆放即被本 PR 取代。
- 部署后（2026-12-29 08:56）另一工单将线上资源版本升至 `20261229-06`；其线上 `index.html` / `modules.js` 保留本工单的 `.custom-panel-download` 入口与样式引用，`0_zhuyeyangshi.css`、`model/ChatUI.js`、`model/2_damoxing.css` 仍为本工单部署文件。08:58 在线上 `20261229-06` 复测（`verify-live-06.json`）：面板内入口存在且可点击下载 `M-Agent.apk`，欢迎区无下载入口，无 `pageerror`，相关资源均 200。
- 手机端为 Chromium 移动端模拟（触摸点按与命中已用真实触摸事件验证），未在实体手机上实测；App 内 WebView 的下载行为沿用原链接，未在真机上单独回归。
- 本环境未配置自动合并 CLI，请人工审查后合并 PR。
