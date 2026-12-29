# ZiroEDA（本地部署副本）

本目录是开源 **ZiroEDA Designer**（<https://github.com/ZiroEDA/ziro-designer>）的本地构建副本，用于电子实验室的「ZiroEDA」子模块。

- 上游版本：`b973edb75927d5352fde3c4b574c5815a11ec34d`（GPL-3.0-or-later，许可证见 `LICENSE` / `NOTICE.md`）
- 构建方式：`VITE_BASE=/electronic/ZiroEDA/ pnpm -C designer exec vite build`，未设置 Supabase / Sentry / 聊天 / Learn 等环境变量，因此不启用账号登录、云同步和在线帮助
- 默认入口：`./electronic/ZiroEDA/demo/ecc83/pcb/`（模板工程 ecc83 的 PCB 预览）；`demo/ecc83/index.html`、`demo/ecc83/pcb/index.html` 为同一入口的深链接副本

## 相对上游构建产物的本地修改

1. `index.html`：移除 canonical/og 标签、PWA manifest 与 `registerSW.js` 引用；插入 `pzma-prelude.js`（在应用启动前运行）和 `pzma-overrides.css`。
2. `pzma-prelude.js`：在应用启动前把 `navigator.language` / `navigator.languages` 固定为简体中文（并把已存的 `ziroeda.common` 里 `system.language` 改写为「简体中文」），避免 ZiroEDA 跟随浏览器语言（例如意大利语）显示其他语言界面；在 iframe 内把 `window.screen` 报告为 1440×900，并把 `(pointer: coarse)` 的 `matchMedia` 结果改为 false，从而关闭 ZiroEDA 的桌面设备门禁（`useDesktopGate`）；配合外层页面在手机上以 1024px 虚拟桌面宽度渲染并缩放。另外通过 MutationObserver 给各窗口菜单栏里文字为「帮助 / Help」的 `.ze-menu` 打上 `data-pzma-help="1"` 标记以便隐藏；监听双指触摸手势，把缩放换算成 ZiroEDA 画布已支持的 Ctrl+滚轮事件实现手机端双指缩放；并在触摸屏上屏蔽顶部菜单标题由触摸合成的 `mouseover/mouseout` 悬停事件，避免 React `onMouseEnter` 先切换菜单、随后的 `click` 又把菜单关掉（手机上点另一个顶部菜单要连点两次的问题）。
3. `pzma-overrides.css`：隐藏 `.ze-titlebar`（ZiroEDA 自带的顶部标题栏）与带 `data-pzma-help="1"` 的「帮助」菜单（保留文件/编辑/视图/放置/布线/检查/工具/偏好设置等菜单栏），以及首页欢迎提示条；同时附加站内暗蓝 + 青色霓虹玻璃拟态主题（改写 ZiroEDA CSS 变量并覆盖菜单、下拉、工具栏、面板、按钮、输入框、标签页、列表、模板卡片、弹窗、提示框、滚动条等，预览画布保持原样）。另外给 `.ze-framechrome` 设 `position:relative; z-index:50` 保证下拉菜单不被画布遮挡；空属性面板（`.ze-leftdock` 唯一面板为「未选择对象」且属性表为空）通过 `data-pzma-empty` 自动隐藏、选中对象后恢复；隐藏在线客服挂件 DOM 兜底；手机端（`max-width:1024px` 且 `min-height:720px` 虚拟高度，外层按 1024px 虚拟桌面宽度缩放；横屏矮视口保持原尺寸，仅保留菜单栏/下拉项放大）整体放大界面：菜单栏 64px 高 / 字号 30px、下拉项 64px 高 / 字号 28px、顶部横向工具条图标 26px、侧边工具栏按钮 44px、右侧面板宽 380px（图层行 30px 高 / 字号 21px）、选择筛选器字号 26px / 勾选框 32px / 行高 60px、状态栏 42px，并在右侧面板底部预留 132px 给站内右下角 Agent 悬浮球，避免遮挡筛选选项。
4. `assets/main-*.js`、`assets/outline_fonts-*.js`、`assets/pcb_edit_frame-*.js` 中少量写死为站点根路径的 `/templates/`、`/fonts/`、`/models3d_catalog.json` 改为 `/electronic/ZiroEDA/` 前缀，使其能在子路径下加载；并将 `main-*.js` 中在线客服挂件的默认地址 `https://www.ziroeda.com/chat-widget.html` 置空、让客服组件直接不渲染（不再加载外部客服或产生同源递归 iframe）。
5. 删除 `sw.js`、`workbox-*.js`、`registerSW.js`、`_headers`、`robots.txt`、`sitemap.xml`、`bridge.html`，避免与站点 Service Worker 冲突或暴露无关入口。

## 说明

- KiCad 元件库（符号/封装/3D 模型）默认仍从 ZiroEDA 公共库主机按需拉取；`symbols/`、`footprints/`、`fonts/`、`templates/`、`demos/` 等同时保留在本地作为随包资源与离线兜底。
- 如需升级 ZiroEDA：重新克隆上游对应版本、按 `VITE_BASE=/electronic/ZiroEDA/` 构建，再应用上述 5 项修改。
