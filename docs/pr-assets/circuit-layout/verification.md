# Agentmaster 电路自动布局改进验证记录

- 背景：用户反馈 Agentmaster（DeepSeek v4.1 flash 1214）生成的冰箱电路布局不合格。排查确认布局并非模型指定，而是 `electronic/circuit_builder.js` 自动生成；原 `branchLayout` 将并联支路作为竖列横向排开，8 支路即宽 1360px，手机端 fit 缩放后极小且像“梳子”。
- 本次线上资源版本：`modules.js?v=20261216-30`（加载更新后的 `electronic/circuit_builder.js` 与 `agentmaster/agentmaster.js`）。
- 修改文件：
  - `electronic/circuit_builder.js`：重写 `branchLayout` 为“左右垂直电源/地轨 + 横向支路逐行排列 + 左侧电源 + 底部回流线 + 右下接地”的标准原理图布局；保持极性与导线端点规则不变，bounds 增加 orientation 标记。8 支路测试从 maxX=1360/maxY=544 改善为 maxX=672/maxY=1120（更适配手机竖屏）。
  - `agentmaster/agentmaster.js`：build_circuit 系统提示补充：工具会自动布局为垂直电源/地轨 + 横向支路；要求按电源到地顺序列元件、每条支路 ≤5 个串联元件、并联支路 ≤12 条、相关支路相邻分组、避免重复/悬空支路。
  - `index.html`、`modules.js`：资源版本更新为 `20261216-30`。
  - 线上备份：`live-backup-20261217-circuit-layout/`。
- 兼容性：仅改动结构化 spec 的自动布局算法与提示文案；非 branch 电路仍走原有总线布局；`format:"circuitjs"` 原始网表路径不变。

## Before / After

同一 8 支路冰箱温控测试电路（15 个以上元件，单 12V 电源），同一 390×844 手机视口，由线上 electronicLabBuildCircuit 渲染：

- Before：8 条竖列支路横向铺开，bounds 1360×544，手机端 fit 缩放后元件和文字极小。
- After：左右垂直电源/地轨，8 条横向支路从上到下排列，bounds 672×1120，手机端可读性明显提升。

对比图：`before-after-circuit-layout.jpg`（左 Before / 右 After）。

## 自动化验证

- Node 调用 `PzmaCircuitBuilder.build`：8 支路测试 `ok=true`、组件 21、网络 14；新布局 bounds `{maxX:672, maxY:1120, orientation:'vertical-rails'}`。
- Playwright 公网 390×844 手机视口调用 `window.electronicLabBuildCircuit(spec,{run:true})`：`ok=true`、21 个元件读数、无 JS 异常；截图见对比图。
- 公网确认 `agentmaster/agentmaster.js?v=20261216-30` 中已包含新的布局约束提示；`modules.js?v=20261216-30` 生效。
