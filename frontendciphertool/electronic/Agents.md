# electronic/ Agents.md

## 功能定位
电子实验室：电路模拟（Falstad CircuitJS）+ ZiroEDA（本地部署的开源 ZiroEDA 浏览器端 EDA，KiCad 兼容的原理图 / PCB 设计环境）。

## 文件结构
- electronic_lab.js → 子模块切换、iframe 生命周期、Agentmaster 电路桥接、ZiroEDA 加载/预热/窄屏缩放
- circuit_builder.js → 结构化电路描述转换为 CircuitJS 网表（纯函数，无 DOM 依赖）
- electionic_lab.css → 电子实验室样式
- war/ → CircuitJS 引擎、示例电路与本地化资源
- ZiroEDA/ → 本地部署的 ZiroEDA 构建产物（含 `pzma-prelude.js`、`pzma-overrides.css`、`PZMA-README.md` 与上游 `LICENSE`/`NOTICE.md`）

## 核心对象
- `initElectronicLab()` / `electronicLabActivate()`
- `electronicLabSetSubmodule('simulation'|'ziroeda', ensureLoaded)`（兼容旧参数 `'pcb'`）
- `window.electronicLabShowSubmodule('simulation'|'ziroeda')`
- `window.electronicLabBuildCircuit(spec, options)` / `electronicLabReadCircuit()` / `electronicLabRunCircuit()` / `electronicLabStopCircuit()`
- `window.PzmaCircuitBuilder.build(spec)` → `{ netlist, components, bounds, warnings }`
- ZiroEDA 面板：`#electronic-submodule-ziroeda` + `#ziroeda-frame`（`data-src="./electronic/ZiroEDA/demo/ecc83/pcb/"`，默认展示模板工程 ecc83 的 PCB 预览）

## ZiroEDA 子模块
- 本地部署开源 ZiroEDA（源码 <https://github.com/ZiroEDA/ziro-designer>，GPL-3.0-or-later，构建与修改说明见 `ZiroEDA/PZMA-README.md`）；不再使用旧 tscircuit / PCBLayout 工作台，也不跳转外部站点。
- 默认入口是模板工程预览 `./electronic/ZiroEDA/demo/ecc83/pcb/`（`demo/ecc83/index.html`、`demo/ecc83/pcb/index.html` 为静态深链副本），直接显示 PCB 布局；`ZiroEDA/index.html` 为工程管理器入口。
- 界面语言固定为简体中文：`ZiroEDA/pzma-prelude.js` 在应用启动前把 `navigator.language` / `navigator.languages` 覆写为 `zh-CN` / `zh`，并把已存 `ziroeda.common` 的 `system.language` 改写为「简体中文」，不再跟随浏览器语言（否则在意大利语等环境下会整界面变成该语言）。
- 关闭了 ZiroEDA 的账号/云同步（构建未配置 Supabase），隐藏其自带的顶部标题栏、去掉菜单栏里的「帮助」菜单（保留文件/编辑/视图/放置/布线/检查/工具/偏好设置等菜单）与首页欢迎提示条；相关覆盖在 `ZiroEDA/pzma-overrides.css` 与 `ZiroEDA/pzma-prelude.js`（后者同时负责设备检测绕过、隐藏「帮助」与双指缩放）。
- 界面采用站内暗蓝 + 青色霓虹的透明玻璃拟态主题（`ZiroEDA/pzma-overrides.css` 内 CSS 变量与组件覆盖）；预览画布保持 ZiroEDA 原样。手机上双指缩放会转换为 ZiroEDA 画布的 Ctrl+滚轮缩放事件。
- 左侧空属性面板（仅「未选择对象」且属性表为空）自动隐藏，选中对象后恢复；本地构建已禁用 ZiroEDA 在线客服挂件与外链。
- 顶部菜单在手机上单击即可从当前菜单直接切到另一个菜单（`pzma-prelude.js` 屏蔽触摸合成的 `mouseover/mouseout`，避免 React `onMouseEnter` 与 `click` 相互抵消导致需要点两次）；桌面端鼠标悬停切换菜单保持原样。
- 首次进入电子实验室约 900ms 后在后台预热 iframe；点击【ZiroEDA】时若尚未加载则按需加载并显示遮罩，iframe `load` 后收起遮罩。
- 窄屏（`<1024px`）下 iframe 以 1024px 虚拟桌面宽度渲染，再由 `electronicLabUpdateZiroedaScale()` 用 CSS 缩放适配容器，因此手机也能打开桌面版预览；桌面宽度足够时不缩放。
- 加载慢时遮罩内的「在新标签页打开 ZiroEDA 预览」链接可兜底。
- KiCad 元件库默认仍从 ZiroEDA 公共库主机按需加载；本地 `ZiroEDA/symbols`、`footprints`、`fonts`、`templates`、`demos` 作为随包资源/兜底。

## Agentmaster 桥接
- 电路模拟：`build_circuit` / `adjust_circuit_layout` / `read_circuit` / `run_circuit` / `stop_circuit` 等
- ZiroEDA：仅支持 `switch_submodule`（target=`ziroeda`）打开子模块；不提供工程代码读写桥接，已移除 `edit_pcb_code` / `read_pcb_code`
- 电路网表：`$ 1 ...` 头 + 每行一个元件；坐标 16px 网格；导线只在共享端点处连接
- 布局：并联支路（电源 + 多条 VCC→GND 串联支路）自动排成支路列；串联/混合电路排成横向总线；按画布宽高自动缩放
- 电路检查：自动接地，检测未形成电源到地通路的元件并写入 `warnings`

## 手机端
- `<=900px` 显示压缩后的标题；子模块切换收成 iframe 右侧中部的悬浮胶囊按钮（`top: 56%`，避开底部筛选器与 Agent 悬浮球；横屏矮视口改停顶部留白区）
- CircuitJS iframe 内部宽度保持至少 620px 后按屏幕宽度缩放，保证“文件 / 编辑 / 绘制 / 示波器 / 选项 / 电路”菜单可见
- ZiroEDA 在手机上以 1024px 虚拟桌面宽度整体缩小展示（可双指放大页面），不再被上游设备门禁拦截；`pzma-overrides.css` 在 `max-width: 1024px and min-height: 720px`（竖屏/窄屏，虚拟高度足够的视口）下放大菜单（30px 字号 / 64px 行高）、工具栏（侧边按钮 44px）、右侧面板（宽 380px，图层行字号 21px）与选择筛选器（字号 26px、勾选框 32px、行高 60px），并在右侧面板底部预留 132px 给站内 Agent 悬浮球，避免遮挡筛选选项；横屏矮视口（虚拟高度 <720px）只保留菜单栏/下拉项放大
- `.loading-mask` 在手机端缩小字号并允许换行

## 修改规则
- 新增电路元件：扩展 `circuit_builder.js` 的 `TYPES` / `TYPE_ALIASES`，并验证 `getInfo()` 读数
- 新增子模块：沿用 `electronic-submodule` 面板 + 右上角子模块切换按钮结构
- CircuitJS 保持纯前端本地资源，不新增后端依赖，不把 vendor 资源改为 CDN
- 修改 ZiroEDA 入口地址只改 `ELECTRONIC_LAB_ZIROEDA_SRC` 与 `modules.js` 的 `data-src`，并同步更新资源版本；升级 ZiroEDA 时按 `ZiroEDA/PZMA-README.md` 重新构建并重新应用本地修改

## 绝对禁止
- 不修改 `war/` 下的 CircuitJS 引擎构建产物
- 不修改 agentmaster 的样式
- 不恢复 tscircuit / PCBLayout 或 `edit_pcb_code` / `read_pcb_code` 工具
- 不修改 `ZiroEDA/assets/` 里的哈希构建产物（除 `PZMA-README.md` 记录的路径前缀修正外）
