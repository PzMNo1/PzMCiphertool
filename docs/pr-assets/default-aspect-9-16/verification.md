# 作图默认推荐画幅 3:4 → 9:16 验证记录

时间：2026-12-26 22:20 HKT
环境：线上 `www.paomian233.com`

## Before / After

- **Before**：线上资源版本 `20261226-07`（`ImageGenerationClient.js` 无明确倾向时返回 `null`，`size=auto`，提示词要求“若内容没有明显的横竖倾向，使用 3:4 竖版”）。
- **After**：本次部署资源版本 `20261226-08`（无明确倾向时返回 `9:16` 预设，`size=2160x3840`，提示词为“【画幅】9:16 竖版（2160x3840）……”）。
- **同一场景**：作图模式，提示词「一只坐在窗台上的猫，水彩风格」（未写比例、无参考图、无内容倾向关键词）；手机视口 430×932 CSS / DPR 2，桌面视口 1280×800 / DPR 1，同一深色主题。
- **捕获方式**：真实线上页面、DOM 与前端脚本；`/api/images/generations` 由 Playwright 拦截为固定 mock，按请求的 `size` 返回对应画幅示例图（`auto` 返回 3:4，`2160x3840` 返回 9:16），其余 API 以固定 mock 响应。图片内容本身是示例图，不是真实生图结果；差异来自真实前端发出的请求参数。
- 截图：[手机 before/after](before-after-mobile.jpg) · [桌面 before/after](before-after-desktop.jpg)

## 实际请求 payload

| 项 | Before（20261226-07） | After（20261226-08） |
|---|---|---|
| `size` | `auto` | `2160x3840` |
| `model` | `gpt-image-2.6-sunburst` | `gpt-image-2.6-sunburst` |
| `quality` | `max` | `max` |
| `n` | `1` | `1` |
| `prompt` 末尾 | `……若内容没有明显的横竖倾向，使用 3:4 竖版。` | `……【画幅】9:16 竖版（2160x3840），请按此比例构图，主体和文字完整落在画布内。` |

## 改动

- `frontendciphertool/model/ImageGenerationClient.js`
  - 新增 `DEFAULT_ASPECT_RATIO = '9:16'`。
  - `resolveAspectForPrompt()` 在无明确比例、无参考图、无内容倾向时返回 `9:16` 预设（`source: 'default'`），不再返回 `null` / `auto`。
  - `buildPromptWithAspect()` 的兜底提示改为 `使用 9:16 竖版`。
  - 既有的显式比例（提示词里的 1:1/3:4/4:3/9:16/16:9 等）、参考图比例、内容关键词规则不变。
- `frontendciphertool/index.html`、`frontendciphertool/modules.js`：资源版本 `20261226-07` → `20261226-08`。
- 本次不改后端；无需重启 `ciphertool`。

## 检查

- `node --check model/ImageGenerationClient.js`、`node --check modules.js`、`node --check model/main.js`：通过。
- 线上 Playwright 捕获：after 页面加载资源版本 `20261226-08`，发出的 `size=2160x3840`，渲染结果为 9:16；before 为 `20261226-07`、`size=auto`、3:4 示例图。
- 页面无 `pageerror`；控制台仅有 Service Worker 拦截与既有 404 噪音。
