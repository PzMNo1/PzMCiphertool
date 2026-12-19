# 工程模式去掉“下载 PDF”按钮 — 验证记录

## 场景

- 工程模式会话：用户消息「帮我设计一个可折叠手机支架，并输出工程报告 phone_stand_report.json」，助手回复为 252 字的工程报告正文，并带交付文件 `phone_stand_report.json`（2.3 KB）。
- 同一场景、同一会话状态、深色主题；手机视口 430×932 CSS / DPR 2，桌面视口 1280×800 CSS / DPR 2。
- 截图来自真实线上站点 `https://www.paomian233.com/index.html#damoxing`，仅用 Playwright 回放本地会话消息并模拟 `/api/agent-jobs/*` 响应；其余页面脚本、样式与交互均为线上真实版本，Service Worker 已禁用。

## Before / After

- **Before**：线上基线资产版本 `20261218-71`。工程模式回复正文下方出现 `.agent-pdf-bar`，按钮文字为「下载 PDF」（见 `before-after-mobile.jpg`、`before-after-desktop.jpg` 左半部分）。
- **After**：本次直接部署线上，资产版本 `20261219-01`。工程模式回复不再出现 `.agent-pdf-bar` /「下载 PDF」；交付文件行（`phone_stand_report.json`、2.3 KB、「预览」「下载」）保持不变（见对比图右半部分）。

## 自动化检查结果

`scripts/capture_state.py` 在部署前（before）与部署后（after）分别对真实线上站点执行，结果：

| 视口 | 模式 | Before `.agent-pdf-bar` | After `.agent-pdf-bar` | 交付文件行 |
| --- | --- | --- | --- | --- |
| 430×932 (DPR 2) | 工程模式 | 存在（「下载 PDF」） | 不存在 | 保持存在 |
| 430×932 (DPR 2) | 普通模式（回归） | 存在（「下载 PDF」） | 存在（「下载 PDF」） | 不适用 |
| 1280×800 (DPR 2) | 工程模式 | 存在（「下载 PDF」） | 不存在 | 保持存在 |
| 1280×800 (DPR 2) | 普通模式（回归） | 存在（「下载 PDF」） | 存在（「下载 PDF」） | 不适用 |

- `node --check frontendciphertool/model/ChatUI.js` 通过。
- `node --check frontendciphertool/modules.js` 通过。
- 线上 `index.html` 与 `modules.js` 的资产版本均为 `20261219-01`，`model/ChatUI.js` 由 `modules.js` 以 `?v=20261219-01` 加载，避免旧缓存。
- 工程模式判断同时覆盖 `window.historyManager.isEngineeringMode()`（localStorage）与 `body.pzm-engineering-mode`（UI 状态），与页面其他工程模式逻辑一致。
- 部署前已备份线上 `index.html`、`modules.js`、`model/ChatUI.js`。
