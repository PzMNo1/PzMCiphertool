# 工程模式交付文件页内预览：验证记录

## 场景

工程模式会话中的 assistant 消息带有交付文件 `2026年AI_Agent行业趋势.pptx`（103.4 KB，真实 13 页 PPTX），
消息下方渲染「交付文件」行。对比同一会话、同一 430×932 CSS / DPR 2 手机视口、同一深色主题：

- **Before**：线上资产版本 `20261209-01`（本次部署前），交付文件行只有「下载」。
- **After**：交付文件行新增同款「预览」按钮，点击后在本页打开预览，直接渲染 PPTX 全部 13 页。
  首次上线版本 `20261216-01` 为带标题栏面板；当前 `20261216-03` 已改为全屏预览，仅右上角保留悬浮「关闭」按钮（见下方「全屏预览调整」）。

![Before / After mobile](before-after-mobile.jpg)

![Before / After desktop](before-after-desktop.jpg)

![After PPTX preview mobile](after-preview-pptx-mobile.jpg)

![After PPTX preview desktop](after-preview-pptx-desktop.jpg)

说明：截图使用 Playwright 打开真实线上站点，只在测试上下文里回放一条工程模式会话消息，并用 Playwright route
模拟 `/api/agent-jobs/*`（会话历史、任务详情与交付文件字节）；其余页面代码、样式与交互均为线上真实版本。
Before 与 After 使用同一份脚本、同一布局与同一份 PPTX 文件。

## 支持范围

| 类型 | 预览方式 | 是否额外加载库 |
|------|----------|----------------|
| PPTX | `pptx-preview`（含图表、图片、版式） | 按需加载 jszip + pptx-preview |
| DOCX | `docx-preview` | 按需加载 jszip + docx-preview |
| XLSX / XLS | SheetJS 解析工作表、标签切换、表格展示 | 按需加载 xlsx |
| PDF | pdf.js 渲染页面到 Canvas | 按需加载 pdfjs（含 worker） |
| 图片（png/jpg/gif/webp/svg 等） | 浏览器原生 `<img>` | 否 |
| 文本 / 代码 / Markdown / JSON / CSV 等 | `<pre>` 文本展示（JSON 自动格式化，超长截断提示） | 否 |
| HTML | 沙盒 iframe（不执行脚本） | 否 |
| 音频 / 视频 | 浏览器原生媒体控件 | 否 |
| 其他（zip/glb/stl 等） | 提示暂不支持页内预览，引导关闭预览后点击文件行下载 | 否 |

- 渲染库全部放在站点 `frontendciphertool/vendor/<lib>/`，点击对应格式预览时才动态插入脚本加载，
  不影响首屏加载；同一页面内同类型库只加载一次。
- 桌面与手机均可预览；移动端 PPTX/DOCX/PDF 按窗口宽度自适应排版。
- 全屏预览窗口仅右上角保留「关闭」按钮，也支持 Esc 关闭；关闭时释放 Blob URL 并销毁预览实例。
- 预览下载共用原 `/api/agent-jobs/{jobId}/files/{name}` 鉴权接口，未新增后端接口或改动后端。

## 实测验证

本地静态服务加载与线上一致的 `frontendciphertool`（包含本次修改）并逐个点击预览：

- PPTX（真实 13 页含图表演示文稿）：渲染 13 页，可滚动查看；手机 430×932 与桌面 1280×800 均通过。
- XLSX（真实 7 个工作表项目排期与预算表）：标签切换正常，首屏表格正常显示；手机/桌面通过。
- DOCX（含标题、列表、表格）：正常渲染；手机/桌面通过。
- PDF：pdf.js 渲染页面画布正常显示文字。
- TXT、PNG、HTML：原生预览正常。
- ZIP：显示「暂不支持页面内预览」提示，文件行下载按钮可用。
- `node --check frontendciphertool/model/AgentJobClient.js` 通过。
- 线上部署后重新打开真实 `https://www.paomian233.com/` 回放同一会话，确认出现「预览」按钮，
  点击后 PPTX 预览窗口正常渲染；截图见上。

## 全屏预览调整（20261216-03）

按用户要求去掉预览面板四周边距，改为全屏预览，并移除顶部标题/下载/关闭栏，只在右上角保留悬浮「关闭」按钮；下载仍走文件行「下载」。

- **Before**：线上资产版本 `20261216-02`，手机端面板对话框区域 `x=8, y=8, 414×916`（视口 430×932），桌面端 `x=100, y=48, 1080×704`（视口 1280×800），顶部有标题和「下载/关闭」栏。
- **After**：线上资产版本 `20261216-03`，手机端 `x=0, y=0, 430×932`，桌面端 `x=0, y=0, 1280×800`，无标题栏/下载按钮，仅右上角悬浮「关闭」。

![Before / After preview modal mobile](before-after-preview-modal-mobile.jpg)

![Before / After preview modal desktop](before-after-preview-modal-desktop.jpg)

![After fullscreen preview mobile](after-preview-pptx-mobile.jpg)

![After fullscreen preview desktop](after-preview-pptx-desktop.jpg)

验证：线上站点 Playwright 回放同一会话并模拟 PPTX 文件，检查对话框覆盖整个视口、无 header、仅保留关闭按钮；点击关闭按钮后弹窗移除且 `body.agent-file-preview-open` 清除。桌面与手机均通过。

## 部署

- 线上资产版本：`20261209-01` → `20261216-01`（新增预览）→ `20261216-02`（失效历史文件提示）→ `20261216-03`（全屏预览，仅右上角关闭按钮）。`index.html` 中 `modules.js` 与 `engineering-mode.css` 版本号、`modules.js` 的 `loadVersion` 同步更新。
- 本次变更文件：`frontendciphertool/index.html`、`frontendciphertool/modules.js`、
  `frontendciphertool/model/AgentJobClient.js`、`frontendciphertool/model/engineering-mode.css`、
  `frontendciphertool/vendor/{jszip,docx-preview,pptx-preview,xlsx,pdfjs}/`。
- 属于纯静态前端改动，无需重启后端；已直接更新线上文件并校验线上 HTTP 资源可访问与哈希一致。
- 部署前备份目录：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/engineering-preview-20261216-014138`。

## 已知限制

- 渲染库首次加载有短暂 loading 提示（gzip 后约：PPTX 450KB、DOCX 50KB、XLSX 315KB、PDF 380KB），之后命中浏览器缓存。
- Office 预览是前端渲染：复杂动画、宏、嵌入对象、部分特殊字体/项目符号可能与原生 Office 略有差异。
- 旧版二进制格式（`.ppt` / `.doc`）和其他类型暂不做页内预览，统一提示下载后查看。
- PDF 与 XLSX 超大文件最多预览前 30 页 / 前 200 行×50 列，其余提示下载查看。


## 历史失效文件提示（20261216-02 补充）

线上旧历史消息可能引用已被服务器保留期清理的任务（例如 12 月 2 日的旧 PPT 任务 `job_b8fb1f...`
已超过 7 天保留期，服务器已无该任务目录）。线上接口返回 HTTP 400（`任务不存在或无权访问`）。

修复后不再只显示「文件加载失败（HTTP 400）」：

- 预览弹窗显示「历史文件已不可用」并说明「该历史任务的文件已超过服务器保留期限并被清理，
  无法预览或下载；如需该文件请重新生成任务。」
- 点击文件行的「下载」失败时显示同样的 toast 提示，不再静默失败（全屏预览已移除弹窗内下载按钮）。
- 其他网络/登录类错误继续保留对应提示。
- 验证：线上站点 Playwright 回放该旧历史消息并模拟服务端 HTTP 400 JSON 响应，
  弹窗文案与下载 toast 均符合预期，截图：
  ![历史文件已不可用](after-expired-file-mobile.jpg)

## 部署补充

- 20261216-02：`index.html`、`modules.js`、`model/AgentJobClient.js`、`model/engineering-mode.css`；
  备份 `/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/engineering-preview-20261216-043431`。
- 20261216-03：`index.html`、`modules.js`、`model/AgentJobClient.js`、`model/engineering-mode.css`；
  备份 `/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/engineering-preview-20261216-044817`。
- 合并保留同一时间另一工单已上线的 `2_damoxing.css?v=20261216-01` 版本引用，避免覆盖其缓存刷新。
