# 侧边栏搜索框占位文字修改验证记录

- 修改文件：`frontendciphertool/index.html`，将侧边栏搜索框 `#cardSearch` 的 placeholder 从「搜索密码卡片...」改为「搜索知识图谱...」。
- 线上部署：已同步更新 `https://www.paomian233.com/index.html`；旧文件备份于 `live-backup-20261216-sidebar-search/`。

## Before / After

同一场景：手机触屏 390×844 CSS / DPR 2，深色主题，展开侧边栏搜索框。

- Before：placeholder 为「搜索密码卡片...」。
- After：placeholder 为「搜索知识图谱...」。

对比图：`before-after-sidebar-search.jpg`（左 Before / 右 After）。

## 验证

- Playwright 公网 390×844 读取 `#cardSearch` 的 placeholder 属性，值为 `搜索知识图谱`。
- 页面无横向溢出、无 JS 异常。
