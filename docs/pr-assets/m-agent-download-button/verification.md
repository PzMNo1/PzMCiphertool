# M Agent 首页「下载 App」按钮：验证记录

日期：2026-12-28（HKT）

## 用户可见结果

- M Agent 首页欢迎卡片标题右侧空白处新增「下载 App」入口；在浏览器中点击即直接下载 `M-Agent.apk`（Android M Agent 1.0.13 / versionCode 14，1,150,133 字节）。
- 入口位置与标题同一行、靠内容区右边缘；文字颜色、字号、字距、字体、字重、无边框透明背景及 hover 变亮与同页「换一批」完全一致。
- 桌面端与手机端均显示；图片/视频模式切换、换一批后入口保持可见且链接不变。

## Before / After 基线

- **Before（线上基线）**：`CIPHERTOOL_ASSET_VERSION=20261228-06`，`model/2_damoxing.css?v=20261227-02`；首页欢迎标题右侧无入口（`download=None`）。抓取时间 2026-12-28 21:51 HKT。
- **After（本分支 + 线上已部署）**：`CIPHERTOOL_ASSET_VERSION=20261228-07`，`model/2_damoxing.css?v=20261228-07`；首页欢迎标题右侧出现「下载 App」，`href="/downloads/M-Agent.apk"`、`download="M-Agent.apk"`。抓取时间 2026-12-28 21:52 HKT。
- 场景：真实线上页面 `https://www.paomian233.com/index.html`，Agent 首页空会话欢迎卡片，深色主题，全新浏览器上下文，`service_workers=block`，固定 `Math.random` 种子 `20261226`，同一脚本/操作/等待时间。
- Viewport：手机 390×844 @2x、手机 430×932 @2x、桌面 1440×900 @1x。

### 手机 390×844 @2x

![before-after-agent-mobile](before-after-agent-mobile.jpg)

### 手机 430×932 @2x

![before-after-agent-mobile-large](before-after-agent-mobile-large.jpg)

### 桌面 1440×900

![before-after-agent-desktop](before-after-agent-desktop.jpg)

## 实现

- `frontendciphertool/model/ChatUI.js`：`createWelcomePanel()` 用 `.agent-welcome-head` 包住欢迎标题，并在同一行右侧新增 `<a class="agent-welcome-download" href="/downloads/M-Agent.apk" download="M-Agent.apk">下载 App</a>`。
- `frontendciphertool/model/2_damoxing.css`：新增 `.agent-welcome-head`（flex、两端对齐、基线对齐、间距 12px、底部间距 16px）、`.agent-welcome-head .agent-welcome-title { margin-bottom: 0 }` 与 `.agent-welcome-download` / `:hover`；下载入口的字体、字号 0.72rem、字距 0.6px、颜色 `rgba(142, 231, 255, 0.6)` / hover `0.95` 与 `.agent-welcome-shuffle`（换一批）一致，另加 `white-space: nowrap` 与 `text-decoration: none`。
- `frontendciphertool/index.html`：`CIPHERTOOL_ASSET_VERSION` 与 `modules.js` preload、内联 fallback 由 `20261228-06` 升至 `20261228-07`；`model/2_damoxing.css` 查询版本 `20261227-02` → `20261228-07`。
- APK 托管：沿用现有 nginx `/downloads/` → `/srv/wxbot/workspace/downloads/` 映射（`Content-Disposition: attachment`），将 `agent/m-launch-shrink-fix-d05f23081cdd` 分支构建的 1.0.13 APK（versionCode 14）复制为 `/srv/wxbot/workspace/downloads/M-Agent.apk`。该路径不在 Git 仓库内，部署时需保留。
- 线上部署文件：`/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/index.html`、`model/ChatUI.js`、`model/2_damoxing.css`；旧文件备份在 `/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/m-agent-download-20261228-215222/`。
- 本分支的上述 3 个前端文件采用部署前线上版本，因此相对 `main` 的 diff 包含线上已有但尚未合并进 `main` 的改动；本工单实际改动见上。

## 验证

- 真实线上 Playwright（Chromium headless）检查：
  - 390×844、430×932、1440×900 三个场景 `pageerror` 均为 0；唯一控制台错误为改动前后相同的 `circuitjs.html` iframe Service Worker 注册报错（与本次无关）。
  - 位置：390×844 下链接 rect `x=306, y=245, w=51, h=18`，标题 rect `x=34, y=237, w=238, h=29`，链接右边缘 356px 与内容区右边缘一致；桌面 1440×900 下链接 `x=799, right=851`，与内容区右边缘一致。
  - 样式逐项对比「换一批」（`getComputedStyle`）：`color`、`fontSize`、`letterSpacing`、`fontFamily`、`fontWeight`、`textDecorationLine`、`backgroundColor`、`borderTopWidth/Style`、`padding`、`cursor` 全部一致（均为 `rgba(142, 231, 255, 0.6)` / `11.52px` / `0.6px` / `"Segoe UI", system-ui` / `400` / `none` / 透明 / `0px` / `pointer`）。
  - 响应式矩阵 320×568、360×640、390×844、430×932、768×1024、1024×768、1440×900：入口均可见、不与标题重叠、位于内容区内且无边距溢出，`documentElement.scrollWidth` 等于视口宽度；320/360px 下标题折成两行，入口仍在右上同一行区域。
  - 模式与换一批：点击「我要生成图片」「我要生成视频」「换一批」、切换图片模式后，入口保持可见（数量 1）、`href` 不变，标题与 3 条引导正常更新。
  - 下载：手机 390×844 与桌面 1440×900 浏览器上下载入口触发下载，建议文件名 `M-Agent.apk`，文件大小 1,150,133 字节，SHA-256 `cd2ddd4c776e93d330c38d9abcddf5d8b045adad4c97e393ba21383a567291ad`，与源 APK 一致。
  - Service Worker 允许场景：重载后 `CIPHERTOOL_ASSET_VERSION=20261228-07`、`modules.js?v=20261228-07`、`2_damoxing.css?v=20261228-07`，入口存在且 `href` 正确。
- APK 校验：`aapt dump badging` 显示 `package: name='com.pzmn.paomiantool' versionCode='14' versionName='1.0.13'`。
- 托管校验：`curl -I https://www.paomian233.com/downloads/M-Agent.apk` 返回 `200 OK`、`Content-Type: application/octet-stream`、`Content-Length: 1150133`、`Content-Disposition: attachment`。

## 说明 / 限制

- 线上部署的 `/downloads/M-Agent.apk` 是服务器文件，不在 Git 仓库；后续换版需要覆盖该文件。
- 下载入口按用户要求同时显示在 App 内 WebView 与浏览器页面；App 内点击会走 WebView 下载逻辑（保存到下载目录），未在真机上单独回归。
- 未配置自动合并 CLI，需要人工审查后合并。
