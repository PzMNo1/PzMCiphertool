# biolab/ Agents.md

## 功能定位
生物实验室：面向解题 / 教学 / 轻量科研的本地生物信息工具集。MVP 包含四个子模块：
- DNA 工坊：序列清洗、碱基组成、GC、Tm、单链分子量、转录、翻译、反向互补、六框 ORF
- 蛋白质分析：长度、分子量、近似 pI、GRAVY、芳香性、氨基酸组成、Kyte-Doolittle 疏水性曲线
- 遗传学计算：单 / 双基因孟德尔杂交（Punnett 方格 + 基因型 / 表型比例）、Hardy-Weinberg 平衡
- 密码子表：标准遗传密码查询、按性质筛选、点击复制

## 文件结构
- `biolab-core.js` → 纯计算核心（无 DOM），浏览器挂到 `window.BioLabCore`，Node 可 `require`
- `biolab.js` → 模块模板、渲染、事件绑定、Canvas 绘制
- `biolab.css` → 模块样式，全部限定在 `#biolab-*` / `.biolab-*`
- `../../scripts/verify-biolab-core.mjs` → 核心逻辑断言（`node scripts/verify-biolab-core.mjs`）

## 核心对象
- `window.initBioLab()` → 渲染并初始化一次
- `window.bioLabActivate()` → 切换到本模块时刷新画布 / 启动双螺旋动画
- `window.bioLabDeactivate()` → 切走时停止动画
- `window.bioLabSetSubmodule('dna'|'protein'|'genetics'|'codons')` → 切换页签
- `window.bioLabAnalyzeDNA(raw)` → 直接调用核心分析
- `window.BioLabCore` → `analyzeDNA` / `analyzeProtein` / `punnett` / `hardyWeinberg` / `getCodonTable` 等

## 模块接入
- 侧边栏入口与容器在 `frontendciphertool/index.html`（`data-target="biolab"`）
- 模块内容与懒加载在 `frontendciphertool/modules.js` 的 `MODULES.biolab` / `LAZY_GROUPS.biolab` / `GROUP_INITS` / `SWITCH_INITS`
- Agentmaster 的模块名、别名与悬浮球入口在 `frontendciphertool/agentmaster/agentmaster.js`（`ORB_MODULES`、`normalizeTarget`、prompt 的 section targets）

## 计算口径
- 使用标准遗传密码（DNA 密码子，RNA 自动 U→T），终止密码子翻译为 `*`
- ORF：双链六框，ATG 起始、TAA/TAG/TGA 终止，`protein` 不含终止符，坐标 1-based、包含终止密码子
- Tm：≤13 nt 用 Wallace 规则，否则用 GC 比例公式（`64.9 + 41*(GC-16.4)/N`），仅为近似
- 蛋白质分子量：残基平均质量之和 + H₂O；pI 用 EMBOSS pKa 二分逼近
- 双基因杂交最多 16 格；三个及以上基因暂不支持，避免表格爆炸

## 修改规则
- 新增计算逻辑先放 `biolab-core.js`，并在 `scripts/verify-biolab-core.mjs` 增加断言
- 新增子模块：在 `biolab.js` 的 `PANELS`、模板页签 / 面板、`setPanel` 中登记，保持 `data-panel` 一致
- 样式只改 `biolab.css`；不覆盖其他模块的全局选择器
- 不引入后端或 CDN 依赖；序列只在浏览器内处理，不上传

## 手机端
- `<=900px` 页签横向滚动，主网格改单列，双螺旋 / 曲线画布降低高度
- `<=560px` 密码子表两列，Punnett 表格压缩字号，底部留出 Agent 悬浮球空间
- 双螺旋动画在切走、页面隐藏、`prefers-reduced-motion` 时停止或只画静态帧
