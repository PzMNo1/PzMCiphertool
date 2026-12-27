# 逻辑谜题移动端顶部操作行裁切修复验证

## 问题现象

手机端进入逻辑区任意谜题后，左面板顶部的“← 返回列表 / 图片导入”操作行上半部分被裁掉，看起来像被上方“CIPHER LABORATORY”标题遮挡。逻辑区所有谜题共用 `LogicUI.backButton()` 与公共工作区结构，因此全部受影响。

## 根因

线上当前部署的逻辑 UI 同时包含两组尚未合入 `main` 的改动：

- 手机端逻辑工作区适配为 `#logic-workspace-container` 设置 `overflow-x: hidden;`（使溢出内容在容器上边缘被裁切）。
- 返回列表按钮改为 `.logic-left-actions` 操作行，行内仍保留 `margin-top: -55px;`。
- 手机端原有复位规则只匹配 `.logic-control-panel > button.cyber-button:first-child`，无法命中新的 `.logic-left-actions` 包裹层。

结果：`.logic-left-actions` 顶部被上拉到工作区容器之外，超出部分被 `#logic-workspace-container` 裁切。

## 改动

- `frontendciphertool/0_zhuyeyangshi.css`：新增 `@media (max-width: 768px)` 规则，将逻辑谜题左面板顶部操作行的 `margin-top` 复位为 `0`，并统一行内按钮为 40px 高；同时兼容尚未引入 `.logic-left-actions` 包裹层的单“返回列表”按钮结构。桌面端布局不变。
- `frontendciphertool/index.html`：将 `0_zhuyeyangshi.css` 资源版本从 `20261026-09` 更新为 `20261227-03`，避免旧样式缓存。

## 视觉证据

本修复已直接更新线上（`index.html` 引用 `0_zhuyeyangshi.css?v=20261227-03`）。

- Before：2026-12-27 修复前的生产站点实际页面（`0_zhuyeyangshi.css?v=20261226-09`，逻辑 UI 为当前线上合并态）。
- After：修复部署到线上后的生产站点实际页面（`0_zhuyeyangshi.css?v=20261227-03`，无任何本地样式注入）。

- 视口：390 × 844 CSS 像素，DPR 2，深色主题，页面滚动到顶部（`scrollY = 0`）。
- 状态：各谜题刚打开时的初始空盘面。

### Chocobanana

| Before（操作行被裁切） | After（操作行完整显示） |
|---|---|
| ![Before Chocobanana mobile](before-chocobanana-mobile.jpg) | ![After Chocobanana mobile](after-chocobanana-mobile.jpg) |

### 数独 Sudoku

| Before（操作行被裁切） | After（操作行完整显示） |
|---|---|
| ![Before Sudoku mobile](before-sudoku-mobile.jpg) | ![After Sudoku mobile](after-sudoku-mobile.jpg) |

### AQRE 求解器（线上部署后实测）

![After AQRE mobile](after-aqre-mobile.jpg)

### 几何数据（390 × 844，Chocobanana / Sudoku 相同）

| 指标 | Before | After |
|---|---|---|
| 工作区容器上边缘 `#logic-workspace-container` | 129.9px | 129.9px |
| 顶部操作行 `.logic-left-actions` 上/下边缘 | 103.9px / 135.9px | 158.9px / 198.9px |
| 首个按钮上/下边缘 | 109.9px / 141.9px（高 32px） | 164.9px / 204.9px（高 40px） |
| 操作行被容器裁切 | 是（顶部超出 26.0px） | 否（完全位于容器内） |
| 谜题标题上边缘 | 151.9px | 210.9px |

## 功能验证

- 使用 `main` + 线上逻辑 UI 组合的本地模拟页，在 390 × 844 下遍历全部 61 个逻辑谜题：修复前 61/61 出现操作行上边缘被容器裁切；修复后 0/61 失败，全部按钮完整可见且位于标题上方。
- 在 320、360、390、412、430、500、600、768、769、800、1024、1440 宽度下检查 Chocobanana：操作行均位于标题区下方、按钮完整可见、无横向溢出；桌面端（≥769px）布局与修改前一致。
- `main` 分支原有单按钮结构在 390 × 844 下：返回列表按钮由 `margin-top: -55px` 上拉状态恢复为面板内正常文档流（按钮 y=147.3px，容器上边缘 y=96.3px），40px 高完整可见。
- 线上部署后使用无缓存 Playwright 实际访问 `https://www.paomian233.com/`，依次打开 AQRE、Chocobanana、Sudoku（390×844，DPR 2）：页面加载到 `0_zhuyeyangshi.css?v=20261227-03`；操作行 top=158.9px（容器 top=129.9px），按钮高 40px，全部位于容器内且标题在操作行下方，所有检查通过。
- 浏览器控制台与页面 JS 错误：0。
