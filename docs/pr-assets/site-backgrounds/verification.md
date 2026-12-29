# 网站背景图替换 + 遮罩默认关闭 验证记录

本记录对应线上部署版本 `20261230-01`（改动前基线 `20261229-14`）。

## 1. 素材处理

| 用途 | 用户提供的图片 | 写入文件 | 尺寸 | 大小 | 编码 |
| --- | --- | --- | --- | --- | --- |
| 电脑端 | `7543715191465675000-0-wx-image-7543715191465675000-0.jpg`（2309×1279，148,853 B） | `frontendciphertool/background/mmmbackground.jpg` | 2309×1279（未缩放/未裁切） | 153,461 B | JPEG q88、progressive、optimize、4:2:0、去除元数据 |
| 电脑端备用 | 同上 | `frontendciphertool/background/mmmbackground.webp` | 2309×1279 | 86,798 B | WebP q85、method 6 |
| 手机端 | `7543715156967442000-0-wx-image-7543715156967442000-0.jpg`（1280×2574，416,789 B） | `frontendciphertool/background/mmmbackground-mobile.jpg` | 1280×2574（未缩放/未裁切） | 170,419 B | JPEG q88、progressive、optimize、4:2:0、去除元数据 |
| 手机端页面使用 | 同上 | `frontendciphertool/background/mmmbackground-mobile.webp` | 1280×2574 | 74,126 B | WebP q85、method 6 |

- 电脑端页面按用户要求加载 JPG（`mmmbackground.jpg`），153 KB（原有桌面旧 JPG 为 2,210,501 B；用户原始大图约 28 MB），页面传输体积从原 `mmmbackground.webp` 212,502 B 降至 153,461 B。
- 手机端页面继续按仓库约定加载 WebP（74,126 B；旧手机图 15,726 B，本次为新图且分辨率更高）。
- 旧手机图片（940×2172 渐变天空）被本次用户提供的 1280×2574 新图替换。

## 2. 代码改动

- `frontendciphertool/0_zhuyeyangshi.css`
  - 桌面 `body` 背景：`background-image: url("./background/mmmbackground.jpg?v=20261230-01")`。
  - 手机（≤768px）`body::before`：`url("./background/mmmbackground-mobile.webp?v=20261230-01")`。
- `frontendciphertool/workflow/1_workflow.css`
  - 桌面 `#workflow-content { --wf-bg-photo: url("../background/mmmbackground.jpg?v=20261230-01"); }`。
  - 手机 `@media (max-width: 768px) { #workflow-content { --wf-bg-photo: url("../background/mmmbackground-mobile.webp?v=20261230-01"); } }`。
- `frontendciphertool/background/background-effects.js`
  - `maskEnabled` 默认 `false`；读取 `localStorage.CIPHERTOOL_BG_MASK_V2`，仅值为 `on` 时显示遮罩；清理旧键 `CIPHERTOOL_BG_MASK`。
  - 自定义面板开关调用 `window.PzBackgroundMask.setEnabled()` 时继续持久化用户显式选择。
- `frontendciphertool/0_sidebar_funtion.js`
  - 兜底读取遮罩偏好由“仅 `off` 关闭”改为“仅 `on` 开启”，与默认关闭一致。
- `frontendciphertool/index.html`
  - 「背景遮罩」复选框移除初始 `checked` 属性。
  - `CIPHERTOOL_ASSET_VERSION` 与相关资源查询参数 `20261229-14` → `20261230-01`；`workflow/1_workflow.css` 查询参数 `20261228-08` → `20261230-01`。
- `frontendciphertool/modules.js`
  - 兜底 `loadVersion` 与 ZiroEDA 资源查询参数同步为 `20261230-01`。

## 3. 部署

- 线上目录：`/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`
- 部署前备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/site-backgrounds-20261230-004150/`（包含改动前 10 个文件）
- 已更新 10 个文件：`index.html`、`modules.js`、`0_zhuyeyangshi.css`、`0_sidebar_funtion.js`、`workflow/1_workflow.css`、`background/background-effects.js`、`background/mmmbackground.jpg/.webp`、`background/mmmbackground-mobile.jpg/.webp`；线上文件 sha256 与分支一致。
- 线上 HTTP 确认：`https://www.paomian233.com/index.html` 返回 `CIPHERTOOL_ASSET_VERSION = '20261230-01'`；CSS/Workflow CSS 均返回新背景路径；图片 `Content-Length` 分别为 153,461 / 86,798 / 170,419 / 74,126 B。

## 4. 浏览器验证

环境：Playwright Chromium（headless），禁用 Service Worker，全新浏览器上下文，`locale=zh-CN`，桌面 1440×900 DPR 1，手机 390×844 DPR 2（`is_mobile + has_touch`）。

### 部署前预览验证（线上代码 + 本地覆写改动文件）

`preview-verify.json`：全部断言通过，`pageerror` 0，相关请求无 4xx/5xx。

- 桌面首次访问：`body` 背景 `mmmbackground.jpg?v=20261230-01`；遮罩 `display=none`；`PzBackgroundMask.isEnabled()=false`；复选框 `checked=false` 且无 `checked` 属性。
- 面板开关：取消勾选/重新勾选时遮罩 `block/none` 同步，`localStorage.CIPHERTOOL_BG_MASK_V2` 为 `on/off`，刷新后保持；旧键 `CIPHERTOOL_BG_MASK` 被清理且不影响默认关闭。
- Workflow 桌面/手机 `--wf-bg-photo` 解析到对应新图。
- 手机首次访问：`body::before` 背景 `mmmbackground-mobile.webp?v=20261230-01`；遮罩默认 `none`；面板复选框未勾选。
- 断点矩阵 360/390/430/768/769/1024/1440 全部符合手机/桌面对应背景，无横向溢出。

### 线上部署后验证

`verify-live.json`：全部断言通过，`pageerror` 0，相关请求全部 200/304。

- 首次访问桌面/手机：遮罩均为 `display:none`、`isEnabled()=false`、复选框未勾选、`CIPHERTOOL_BG_MASK_V2` 为空（默认关闭）。
- 桌面：复选框打开遮罩 → 遮罩 `block`、`localStorage=on`、刷新后仍显示；关闭 → `none`、`localStorage=off`、刷新后仍关闭；旧键被清理。手机：面板内打开遮罩生效并记录 `on`。
- 背景请求与体积（PerformanceResourceTiming）：桌面 `mmmbackground.jpg?v=20261230-01` 传输 153,761 B（encoded 153,461 B）；手机 `mmmbackground-mobile.webp?v=20261230-01` 传输 74,426 B（encoded 74,126 B）。
- Workflow 桌面/手机背景变量与 `.wf-container` 计算背景均指向对应新图。
- 断点矩阵 360/390/430/768 使用手机固定背景层；769/1024/1440 使用桌面 `body` 背景；遮罩均默认隐藏；`scrollWidth == innerWidth`（无横向溢出）。

### 截图对比

截图采集于 `https://www.paomian233.com/index.html`，前后使用同一脚本、视口、主题与操作：

- Before：`20261229-14`，`before-capture.json`（2026-12-30 00:41:08 +0800）
- After：`20261230-01`，`after-capture.json`（2026-12-30 00:41:55 +0800）
- 桌面 1440×900：Agent 默认状态、Agent 遮罩开启、自定义面板、WorkFlow 遮罩开启
- 手机 390×844 @2x：Agent 默认状态、Agent 遮罩开启、自定义面板、WorkFlow 遮罩开启

对比图见同目录：

- `before-after-desktop-agent-default.png`
- `before-after-desktop-agent-mask-on.png`
- `before-after-desktop-panel.png`
- `before-after-desktop-workflow.png`
- `before-after-mobile-agent-default.png`
- `before-after-mobile-agent-mask-on.png`
- `before-after-mobile-panel.png`
- `before-after-mobile-workflow.png`

## 5. 其他检查与限制

- `node --check` 通过：`modules.js`、`0_sidebar_funtion.js`、`background/background-effects.js`。
- 手机端为 Chromium 移动端模拟（触摸点按打开面板、点按复选框），未在实体手机上实测。
- 用户提供的是微信压缩后的 JPEG 副本（电脑端 q78、手机端 q98）；本次仅基于该副本转码，未放大或裁切，无法恢复原始 28 MB 图的更多细节。
- 本分支以当前线上 `20261229-14` 的 6 个前端文件为基线，因此相对 `main` 的 diff 还包含线上已部署但尚未合入 `main` 的既有改动；本次实际改动范围见第 2 节。
- 本环境未配置自动合并 CLI，PR 需人工审查后合并。
