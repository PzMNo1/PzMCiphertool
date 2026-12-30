# 自定义面板「背景更换」验证记录

## 基线与部署版本

- **功能 Before**：改动前线上 `CIPHERTOOL_ASSET_VERSION = '20261230-08'`，采集时间 2026-12-30 04:00:27 +0800（`before-capture.json`）。自定义面板只有「背景遮罩」一项。
- **首次上线**：`20261230-10`，采集时间 2026-12-30 04:02:38 +0800（首次 `after-capture.json` 与验证记录）。自定义面板新增「背景更换」与「恢复默认背景」。
- **对齐修正 Before**：`20261230-10`，采集时间 2026-12-30 08:46:32 +0800（`before-align-capture.json`）。两个选项图标列宽与文字起点不一致。
- **最终 After**：`20261230-11`，采集时间 2026-12-30 08:47:38 +0800（当前 `after-capture.json`）。两个选项对齐且字体一致。
- 部署：`/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`
  - 首次上线备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/custom-panel-bg-20261230-040230/`（`20261230-09` → `20261230-10`）
  - 对齐修正备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/custom-panel-bg-align-20261230-084730/`（`20261230-10` → `20261230-11`）
- 部署前线上版本：`20261230-09`（另一工单 04:01 刚部署了 ZiroEDA 触控相关改动）；本分支先同步该线上基线，再在其上部署。

## 自动化验证

测试脚本（工单内）：

- `scripts/verify_panel.py`：Playwright 对生产页面做完整交互验证（`preview` 模式透明覆写本分支文件，`live` 模式直接验证线上）。
- `scripts/verify_alignment.py`：验证两个选项图标列、文字列、标题/说明坐标与计算排版完全一致。
- `scripts/capture_panel.py`：同一场景（`https://www.paomian233.com/index.html#damoxing`，全新浏览器上下文、禁用 Service Worker、固定 `Math.random` 种子、`/api/*` 固定 mock）生成 Before / After 截图。
- 测试背景图片为脚本生成的 3200×2000 JPEG 与 1280×800 PNG，仅用于演示与验证（不含任何真实用户数据）。

### 检查结果

- 部署前预览（分支最终代码 `20261230-11`）：`verify-preview.json`，2026-12-30 08:46:27 +0800，桌面 + 手机 + 4 个断点共 **116/116** 项检查通过。
- 部署后线上（`20261230-11`）：`verify-live.json`，2026-12-30 08:47:33 +0800，桌面 + 手机 + 4 个断点共 **114/114** 项检查通过。
- 对齐修正线上验证（`20261230-11`）：`verify-align-live.json`，2026-12-30 08:48:48 +0800，桌面 + 手机共 **26/26** 项检查通过。
- 桌面 `1440×900`、手机 `390×844 @2x` 均无 `pageerror`，相关本地资源无失败请求，无横向溢出。

### 覆盖的行为

1. 默认状态：自定义面板存在「背景更换」按钮（文案含「背景更换」，描述「点击选择本地图片作为背景」），无自定义背景时「恢复默认背景」隐藏；桌面默认背景仍为 `mmmbackground.jpg`，手机默认背景仍为 `body::before` 的 `mmmbackground-mobile.webp`。
2. 原有「背景遮罩」开关：关闭/开启仍正常切换遮罩并写入 `CIPHERTOOL_BG_MASK_V2`，与新选项独立工作。
3. 选择图片：通过真实点击「背景更换」按钮唤起文件选择器并选择 3200×2000 JPEG；面板保持打开，状态变为「已更换背景 · 点击可再次更换」，缩略图显示所选图片，「恢复默认背景」显示。
4. 图片处理与存储：最长边压缩到 2560（JPEG 输出 2560×1600），以 WebP 存入 IndexedDB（`CIPHERTOOL_CUSTOM_BG` / `backgrounds` / `current`，测试 JPEG 输出 44,778 B）；再次选择 1280×800 PNG 可替换成功（输出 1280×800，15,574 B）。
5. 生效范围：桌面 `body` 背景替换为自定义图；手机（≤768px）`body::before` 固定背景层替换为自定义图且 `body` 背景保持 `none`；WorkFlow 的 `--wf-bg-photo` 与 `.wf-container` 计算背景同步指向自定义图；断点 360 / 768 走手机背景层，769 / 1024 走桌面 `body` 背景。
6. 刷新持久化：刷新页面后自定义背景自动恢复，面板再次打开时显示缩略图、激活文案与「恢复默认背景」。
7. 恢复默认：点击「恢复默认背景」后自定义标记/样式/IndexedDB 记录清除，桌面与手机默认背景、WorkFlow 默认背景恢复，刷新后仍保持默认。
8. 错误处理：选择非图片 `txt` 显示「请选择图片文件」；选择损坏的 `png` 显示「图片读取失败，请选择 JPG/PNG/WebP 图片」；错误时面板保持打开且描述文字变为红色；随后选择有效图片会清除错误并正常应用。
9. **两个选项对齐与字体统一（20261230-10 → 20261230-11）**：
   - 改动：`index.html` 给「背景遮罩」复选框增加 34×34 图标槽 `.custom-panel-option-icon`；CSS 把 `.custom-panel-option` 设为 `align-items: center`，统一两行图标列宽 34px / 间距 10px / 文字列 `flex: 1 1 auto`，并为标题与说明显式统一 `font-family: inherit`、`font-weight: 400`、字号 `0.86rem` / `0.7rem` 与行高，同时重置按钮 `appearance` 与 `margin`。
   - 修正前：桌面标题左边缘分别为 286px / 300px，手机为 66px / 80px（相差 14px）；图标尺寸 20px vs 34px，文字列宽度 147px vs 188px。
   - 修正后：桌面两行文字列均 x=300px、宽 188px，手机均 x=80px、宽 208px；两行行高均 54.81px，标题/说明坐标相对各自行一致；标题计算样式 `13.76px / 400 / "Segoe UI", system-ui`、说明 `11.2px / 400 / "Segoe UI", system-ui` 两行完全相同；复选框精确居中于 34px 图标槽。
   - 对比图：`before-after-desktop-panel-align.png`、`before-after-mobile-panel-align.png`；修正前数据见 `before-align-capture.json`，修正后 26 项检查见 `verify-align-live.json`。
10. 新增 CSS（按钮/缩略图/恢复按钮/隐藏文件输入/图标槽）复用现有自定义面板的深色玻璃与霓虹配色；无新依赖。

## 原始证据

- `before-capture.json` / `before-align-capture.json` / `after-capture.json`：三次截图时的页面状态与版本信息。
- `verify-preview.json` / `verify-live.json` / `verify-align-live.json`：逐项检查结果（失败项列表均为空）。
- 对比图：`before-after-desktop-panel-closeup.png`、`before-after-mobile-panel-closeup.png`、`before-after-desktop-panel-active.png`、`before-after-mobile-panel-active.png`、`before-after-desktop-panel.png`、`before-after-mobile-panel.png`、`before-after-desktop-agent-custom.png`、`before-after-mobile-agent-custom.png`、`before-after-desktop-workflow.png`、`before-after-mobile-workflow.png`、`before-after-desktop-panel-align.png`、`before-after-mobile-panel-align.png`。
- 所有 Before/After 合成图中的 After 均为最终线上 `20261230-11` 截图。

## 说明与限制

- 手机端为 Chromium 移动端模拟（`390×844 @2x`，触摸事件），未在实体手机上实测；`768px` 及以下使用 `body::before` 固定背景层，`769px` 及以上使用 `body` 背景。
- 自定义背景仅保存在当前浏览器的 IndexedDB 中，不上传服务器、不跨设备/跨浏览器同步；支持 JPG / PNG / WebP 等浏览器可解码的图片，单个文件上限 50MB，保存前按最长边 2560px 等比压缩并转为 WebP（失败时回退 JPEG）。
- 背景遮罩仍默认开启；自定义背景同样受遮罩开关影响，可关闭「背景遮罩」查看更亮的自定义背景。
- 知识图谱模块使用自身的 3D 场景画布作为背景，不应用站点自定义背景图。
