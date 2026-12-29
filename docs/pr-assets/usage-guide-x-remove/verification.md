# 使用说明面板去掉右上角 X — 验证记录

工单：`fcf6794e65a9de9cfa4769fdc4ad0505`
时间：2026-12-29 15:2x (Asia/Hong_Kong)

## 用户要求

把使用说明面板右上角那个 X 去掉（截图：Agent 使用说明 · 1/5）。

## 线上部署

- 基线版本（Before）：`20261229-12`
- 最终部署版本（After）：`20261229-13`
- 已直接部署线上，改动文件：
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.js`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.css`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/index.html`
  - `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool/modules.js`
- 部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/usage-guide-x-remove-20261229-152525/`
- 部署后 sha256：
  - `shiyongshuoming.js` `9930a6a0f838e465689702e3ab84ce3a96ea2a2f7bf63ca9ce4d2486b512b9a8`
  - `shiyongshuoming.css` `3148b26b954715fe614aa97618242caf6cc7f0e47e5dcaea090ad4518fb0ca60`
  - `index.html` `6e69275e5142738f3dd80204c0289aacab5d48475e26b5b6e80cdea46462e3a7`
  - `modules.js` `0cb3fcf8a1b7b097c2ce10100f9c32fa16c309d7ce3fd065ad6e5f481a257b18`
- 线上校验：`index.html` 中 `CIPHERTOOL_ASSET_VERSION = '20261229-13'`；`shiyongshuoming.css?v=20261229-13`、`shiyongshuoming.js?v=20261229-13` 均返回 200，内容与分支一致（无 `cipher-guide-close` 相关 DOM/样式）。

## 采集条件

- 真实线上站点 `https://www.paomian233.com/index.html#damoxing`，未登录会话，直接点击 Agent 欢迎页「使用说明」
- Service Worker 禁用；Playwright Chromium headless
- 手机 390×844 CSS / DPR 2（`is_mobile + has_touch`），桌面 1440×900 CSS / DPR 1
- Before / After 使用同一脚本 `capture_guide.py`、同一场景：Agent 使用说明第 1 步（AgentMaster 悬浮球，径向菜单自动展开），并遍历 5 步与关闭路径
- 页面无 `pageerror`，无失败请求；`index.html`、`shiyongshuoming.js`、`shiyongshuoming.css`、`modules.js`、`ChatUI.js` 均返回 200

## Before / After 状态对比

| 项目 | Before（20261229-12） | After（20261229-13） |
| --- | --- | --- |
| `.cipher-guide-close` DOM 数量 | 1 | 0 |
| `.cipher-guide-close` CSS 规则数 | 2 | 0 |
| 面板文字 | 含「×」 | 不含「×」 |
| 面板内按钮 | × / 上一步 / 跳过 / 下一步 | 上一步 / 跳过 / 下一步 |
| 手机面板位置尺寸 | `[16, 384, 358, 169]` | `[16, 384, 358, 169]`（不变） |
| 桌面面板位置尺寸 | `[1064, 415, 360, 173]` | `[1064, 415, 360, 173]`（不变） |
| 原 X 位置命中元素 | `<button class="cipher-guide-close">×` | `p.cipher-guide-kicker` |
| 5 步说明（AgentMaster 悬浮球 / M 侧边栏胶囊 / 进入工程模式 / 插件切换 / 聊天记录面板） | 5/5 正常 | 5/5 正常 |
| 关闭路径 | 完成、跳过、Escape 均关闭 | 完成、跳过、Escape 均关闭 |
| 键盘左右切换 | 2/5 ↔ 1/5 | 2/5 ↔ 1/5 |
| 其他使用说明（分析区 1/7） | 有 X，跳过可关闭 | 无 X，跳过可关闭 |
| 横向滚动 | 手机 `scrollWidth=390=innerWidth` | 手机 `scrollWidth=390=innerWidth` |

## 改动

- `frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.js`
  - 移除 `ensureGuideDom()` 中 `.cipher-guide-close` 关闭按钮 DOM 及其 `click` 监听。
  - 保留「跳过」、最后一步「完成」、`Escape`、左右方向键等既有行为。
- `frontendciphertool/cipher/shiyongshuoming/shiyongshuoming.css`
  - 删除 `.cipher-guide-close` 与 `.cipher-guide-close:hover/:focus-visible` 样式。
- `frontendciphertool/index.html`、`frontendciphertool/modules.js`
  - 资源版本 `20261229-12` → `20261229-13`；使用说明 CSS 引用 `?v=20261219-09` → `?v=20261229-13`。
- 使用说明面板是经典区/现代区/分析区/知识图谱/Agent 共用组件，去掉 X 后所有使用说明面板均不再显示右上角关闭按钮；关闭仍可通过「跳过」/「完成」/`Escape` 完成。
- 本分支以 PR #102 分支为基线（`20261229-12` 线上链）；`shiyongshuoming.js`/`.css` 以当前线上文件为基线，因此相对 `main` 的 diff 还包含线上已部署但未合并的说明文案与样式调整（PR #71、PR #72）；本次实际改动仅为去掉 X 与版本号。

## 说明 / 限制

- 手机端为 Chromium 移动端模拟（390×844 @2x），未在实体手机上实测。
- 未做后端/接口/数据结构改动。
