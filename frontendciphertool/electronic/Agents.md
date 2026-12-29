# electronic/ Agents.md

## 功能定位
电子实验室：电路模拟（Falstad CircuitJS）+ ZiroEDA（内嵌开源 ZiroEDA 浏览器端 EDA，KiCad 兼容的原理图 / PCB 设计环境）。

## 文件结构
- electronic_lab.js → 子模块切换、iframe 生命周期、Agentmaster 电路桥接、ZiroEDA 加载与预热
- circuit_builder.js → 结构化电路描述转换为 CircuitJS 网表（纯函数，无 DOM 依赖）
- electionic_lab.css → 电子实验室样式
- war/ → CircuitJS 引擎、示例电路与本地化资源

## 核心对象
- `initElectronicLab()` / `electronicLabActivate()`
- `electronicLabSetSubmodule('simulation'|'ziroeda', ensureLoaded)`（兼容旧参数 `'pcb'`）
- `window.electronicLabShowSubmodule('simulation'|'ziroeda')`
- `window.electronicLabBuildCircuit(spec, options)` / `electronicLabReadCircuit()` / `electronicLabRunCircuit()` / `electronicLabStopCircuit()`
- `window.PzmaCircuitBuilder.build(spec)` → `{ netlist, components, bounds, warnings }`
- ZiroEDA 面板：`#electronic-submodule-ziroeda` + `#ziroeda-frame`（`data-src="https://designer.ziroeda.com/"`）

## ZiroEDA 子模块
- 直接内嵌官方开源 ZiroEDA（<https://designer.ziroeda.com/>，源码 <https://github.com/ZiroEDA/ziro-designer>，GPL-3.0-or-later）；不再使用旧 tscircuit / PCBLayout 工作台。
- 首次进入电子实验室约 900ms 后在后台预热 iframe；点击【ZiroEDA】时若尚未加载则按需加载并显示遮罩，iframe `load` 后收起遮罩。
- iframe 是跨源页面，只监听 `load` 事件；加载慢时遮罩内的「在新标签页打开 ZiroEDA」链接可兜底。
- ZiroEDA 自带移动端提示（要求更大屏幕），窄屏下不强行缩放 iframe。
- 不新增 `vendor/` 副本，也不把 ZiroEDA 资源下载到本地仓库；升级跟随官方站点。

## Agentmaster 桥接
- 电路模拟：`build_circuit` / `adjust_circuit_layout` / `read_circuit` / `run_circuit` / `stop_circuit` 等
- ZiroEDA：仅支持 `switch_submodule`（target=`ziroeda`）打开子模块；跨源 iframe 不提供代码读写桥接，已移除 `edit_pcb_code` / `read_pcb_code`
- 电路网表：`$ 1 ...` 头 + 每行一个元件；坐标 16px 网格；导线只在共享端点处连接
- 布局：并联支路（电源 + 多条 VCC→GND 串联支路）自动排成支路列；串联/混合电路排成横向总线；按画布宽高自动缩放
- 电路检查：自动接地，检测未形成电源到地通路的元件并写入 `warnings`

## 手机端
- `<=900px` 显示压缩后的标题；子模块切换收成 iframe 右下角的悬浮胶囊按钮（不占底部布局空间，底部留 88px 避开 Agent 悬浮球；横屏矮视口改停顶部留白区）
- CircuitJS iframe 内部宽度保持至少 620px 后按屏幕宽度缩放，保证“文件 / 编辑 / 绘制 / 示波器 / 选项 / 电路”菜单可见
- ZiroEDA 在手机端显示其官方「需要更大的屏幕」提示，属于上游限制
- `.loading-mask` 在手机端缩小字号并允许换行

## 修改规则
- 新增电路元件：扩展 `circuit_builder.js` 的 `TYPES` / `TYPE_ALIASES`，并验证 `getInfo()` 读数
- 新增子模块：沿用 `electronic-submodule` 面板 + 右上角子模块切换按钮结构
- CircuitJS 保持纯前端本地资源，不新增后端依赖，不把 vendor 资源改为 CDN
- 修改 ZiroEDA 入口地址只改 `ELECTRONIC_LAB_ZIROEDA_SRC` 与 `modules.js` 的 `data-src`，并同步更新资源版本

## 绝对禁止
- 不修改 `war/` 下的 CircuitJS 引擎构建产物
- 不修改 agentmaster 的样式
- 不恢复 tscircuit / PCBLayout 或 `edit_pcb_code` / `read_pcb_code` 工具
