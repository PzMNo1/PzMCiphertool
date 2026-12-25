# 侧边栏新增圆形按钮 + 置顶按钮绿色发光样式：验证记录

## 结论

- 侧边栏置顶按钮右侧新增一个同尺寸（32×32）圆形按钮（`#sidebar-extra-btn`），只作为按钮占位，不绑定任何点击行为，不改变置顶、导航或页面其他区域。
- 置顶按钮改为透明底 + 绿色发光边缘（沿用 Agentmaster 悬浮球 `box-shadow` 绿色光晕），针符号改为半透明灰色（opacity 0.55 + grayscale）。
- 已直接部署线上，资源版本 `20261226-06` → `20261226-07`。

## 基线（Before）与修改后（After）

| 项 | Before | After |
| --- | --- | --- |
| 线上资源版本 | `20261226-06` | `20261226-07` |
| `index.html` sha256 | `f6d6a8c1acf8b48c52742a7da8195584f2ba88ffe72c39cac58d6b060c279bf6` | `37ebd7d858f22028453d7480c48bc83eefe73337984d6ccf53f319aa31e3693d` |
| `0_zhuyeyangshi.css` sha256 | `27520c5b0610d03f7b085fce1727173439f307a52ce03c9c34f75fe0dd1937c8` | `73fb006d8b6d723b73181036705e97094ab4804cff0c8e7a08b907dd1349291f` |
| `modules.js` sha256 | `fe48e8e9de8e826b14c6191628fc52212b18f9d7c1ddfe2960f47f69a6039afc` | `d67bec4ece49f362821ef593a63fc8a2621a9bfbd10d2ad9c58410a8d94e3cd9` |

部署前备份：服务器 `/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/sidebar-circle-button-20261226-054530/`，工单目录 `live-backup/`。

## 截图场景

- 真实线上页面 `https://www.paomian233.com/index.html`，桌面视口 1440×900、DPR 2、深色主题、全新浏览器上下文、禁用 Service Worker。
- 同一脚本采集 Before（线上 `20261226-06`）与 After（线上 `20261226-07`）。
- 按钮特写裁剪：CSS `x=0, y=0, width=320, height=110`，同一裁剪区域。
- 状态：① 鼠标悬停侧边栏展开、未置顶（Hover）；② 点击置顶按钮后的置顶态（Pinned）。
- 截图环境使用 Noto Emoji 字体渲染 `📌︎`，避免无 emoji 字体环境的缺字方块；不修改站点资源。

## 实测结果（Playwright Chromium，线上最终版）

- 页面无 `pageerror`，无本地/线上请求失败；加载 `0_zhuyeyangshi.css?v=20261226-07`，`window.CIPHERTOOL_ASSET_VERSION === '20261226-07'`。
- 悬停展开态：
  - 置顶按钮 `#sidebar-pin-btn`：`(left, top, width, height) = (8, 8, 32, 32)`，`background-color: rgba(0, 0, 0, 0)`，`backdrop-filter: none`，`box-shadow: 0 0 16px rgba(12, 153, 134, 0.72), 0 0 32px rgba(12, 153, 134, 0.35)`，`opacity: 0.72`（原有显示/隐藏节奏不变）。
  - 新增按钮 `#sidebar-extra-btn`：`(46, 8, 32, 32)`，同为透明底 + 相同绿色光晕，无文字内容，`type="button"`。
  - 针符号容器 `.sidebar-pin-icon`：`filter: grayscale(1)`，`opacity: 0.55`。
- 置顶态：
  - 点击置顶按钮后 `sidebar` 增加 `sidebar-pinned`，`aria-pressed="true"`；置顶按钮旋转 `matrix(0.819152, -0.573576, 0.573576, 0.819152, 0, 0)`（-35°），新增按钮 `transform: none`，两个按钮圆心与尺寸保持不变。
  - 置顶态点击新增按钮：`sidebar-pinned` 保留，不取消置顶、不跳转。
- 未置顶悬停态点击新增按钮：不增加 `sidebar-pinned`，`aria-pressed` 保持 `false`，URL 不变。
- 再次点击置顶按钮可正常取消置顶；鼠标移开后两个按钮与改动前一致隐藏（`opacity: 0; pointer-events: none`）。
- 手机视口 390×844 DPR 2 强制置顶布局检查：置顶按钮包围盒 `(2, 2, 45, 45)`（旋转后），新增按钮 `(46, 8, 32, 32)`，均在 220px 展开侧边栏内，无溢出、无报错。
- 像素对比：`desktop-sidebar-hover.png` / `desktop-pinned.png` 中按钮区域以下（`y ≥ 90 CSS px`）的侧边栏区域 Before/After 差异像素为 0；标题、搜索框、菜单项未变。
- `node --check frontendciphertool/modules.js` 通过；未修改 `0_sidebar_funtion.js`（新按钮无事件）。

## 变更明细（相对线上 Before）

- `frontendciphertool/index.html`
  - 置顶按钮内增加 `<span class="sidebar-pin-icon">📌︎</span>`。
  - 置顶按钮右侧新增 `<button id="sidebar-extra-btn" class="sidebar-pin-btn sidebar-extra-btn" type="button" aria-label="更多"></button>`。
  - 资源版本 `20261226-06` → `20261226-07`（`CIPHERTOOL_ASSET_VERSION`、CSS preload/stylesheet、modules preload/fallback）。
- `frontendciphertool/0_zhuyeyangshi.css`
  - `.sidebar-pin-btn`：白色半透明底与 `backdrop-filter` 去掉，改为透明底 + Agentmaster 同款绿色光晕（`border` / `box-shadow`）。
  - 新增 `.sidebar-pin-icon`（`filter: grayscale(1); opacity: 0.55`）与 `.sidebar-extra-btn { left: 46px; }`。
  - 悬停/置顶背景改为透明；置顶旋转选择器限定为 `#sidebar-pin-btn`，新增按钮不旋转。
- `frontendciphertool/modules.js`
  - `loadVersion` fallback 更新为 `20261226-07`。

## 已知限制

- 仓库 `main` 尚未包含线上已有的其他前端改动；本分支的 `index.html`、`0_zhuyeyangshi.css`、`modules.js` 以当前线上版本为基线（并规范为仓库既有换行符），因此与 `main` 的 diff 除本工单改动外还包含线上已有但尚未合并进 `main` 的改动。
- 新增按钮按需求仅做占位，无图标、无点击行为；后续如需绑定功能需另行实现。
- 已直接部署线上；如之后由旧副本重新部署可能覆盖本次线上改动。仓库 PR 等待人工审查合并。
