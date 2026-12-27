# 手机端逻辑区 / 空间类左侧面板紧凑化 — 验证记录

## 场景

- 视口：390×844 CSS 像素，DPR 2，`isMobile + hasTouch`，深色主题，页面位于顶部（`scrollY = 0`）。
- 基线：线上版本（`0_zhuyeyangshi.css?v=20261227-03`，`CIPHERTOOL_ASSET_VERSION=20261226-09`）。
- 改动后：`0_zhuyeyangshi.css?v=20261228-01`，`CIPHERTOOL_ASSET_VERSION=20261228-01`。
- 对比截图均为真实页面截图（Chromium Headless Shell），同一入口路径（加密实验室 → 逻辑区 / 空间类 → 点击谜题），首次打开、空盘面、说明折叠状态一致。

## 关键指标（390×844）

### 逻辑区（控制面板高度 / 谜题面板起始 y）

| 谜题 | 改动前 | 改动后 | 按钮高度（前 → 后） |
| --- | --- | --- | --- |
| Battleship 海战棋 | 608px / y=766 | 363px / y=509 | 40/42px → 30/34px |
| 数独 Sudoku | 616px / y=774 | 417px / y=563 | 40/42/58px → 30/34px |
| Nonogram | 496px / y=654 | 324px / y=470 | 40/42px → 30/34px |
| Aqre | 496px / y=654 | 324px / y=470 | 40/42px → 30/34px |
| Slitherlink | 496px / y=654 | 324px / y=470 | 40/42px → 30/34px |

- Battleship 的 7 个工具按钮（1:🌊 … 7:■）由 6+1 两行改为一行 7 列（高度 42px → 30px）。
- 统计面板两项由上下两行改为并排一行，面板高度 88px → 42px。
- 顶部“← 返回列表 / 图片导入”按钮 40px → 30px；标题 22.6px → 18.7px。
- 操作说明沿用线上已有的折叠交互（默认折叠），收起态高度 61px → 47px。

### 空间类（控制面板高度 / 谜题面板起始 y）

| 谜题 | 改动前 | 改动后 | 按钮高度（前 → 后） | 操作按钮列数（前 → 后） |
| --- | --- | --- | --- | --- |
| Square-1 魔方 | 1005px / y≈1163 | 522px / y≈676 | 32/39px → 30/34px | 1 列 → 2 列 |
| 七巧板 Tangram | 947px / y=1105 | 484px / y=638 | 32/39px → 30/34px | 模板 1 列 → 2 列；操作 1 列 → 2 列 |
| Pentomino 五连方 | 1079px / y≈1237 | 540px / y≈694 | 32/39px → 30/34px | 1 列 → 2 列 |
| Skewb 魔方 | 981px / y≈1139 | 522px / y≈676 | 32/39px → 30/34px | 1 列 → 2 列 |
| Rubik's Clock | 1001px / y≈1159 | 522px / y≈676 | 32/39px → 30/34px | 1 列 → 2 列 |
| 金字塔魔方 | 827px / y=985 | 499px / y≈652 | 32/39px → 30/34px | 2 列（原本已为 2 列） |
| 数字华容道 | 829px / y=987 | 426px / y=580 | 32/39px → 30/34px | 尺寸行 1 列 → 3 列一行；操作 2 列 |
| 标准三维魔方 | 控制面板 696px | 控制面板 418px | 32/36/39/46px → 30/32/34/38px | 2 列（原本已为 2 列） |

- 七巧板模板行 3 个按钮按 2 列排布、最后一项占满整行（2+1）；操作区 7 个按钮按 2 列排布、最后一项占满整行（2+2+2+1）。
- 空间类说明面板新增与逻辑区一致的移动端折叠：默认收起（标题右侧显示“展开”），点击标题或键盘 Enter/Space 切换展开/收起，不改变桌面端。
- 空间类面板内边距 20px（旧 base 16px）→ 11.2px；标题 20px → 17.6px；副标题 15.2px → 12.2px；统计/解法区/操作说明均同步收紧。
- 修复空间类各谜题展示面板 `min-width: 420–540px` 在手机端未复位造成的横向溢出（布局视口被撑宽）：Square-1 496px、Pentomino 566px、Skewb/Clock 486px、Tangram/Pyraminx 446px、数字华容道 426px → 全部 390px，`scrollWidth = innerWidth`。

## 多视口与回归

- 320×640、360×780、390×844、430×932：全部检查的谜题 `innerWidth === scrollWidth === 视口宽度`，无横向溢出，无 `pageerror`；空间类操作按钮高度均 ≤34px，网格均为 2 列（华容道尺寸行 3 列）。
- 768×1024：全部检查的谜题无横向溢出、无 `pageerror`；逻辑区按紧凑布局生效（按钮 ≤34px）；空间类仍沿用既有 760px 断点以上的宽屏排版（按钮 39px，面板 717px 宽）。
- 320×640 下数独的两个长文案按钮（“清空填涂 / 返回上步”“简单示例”）会换行到 48px 高，文字完整，面板仍可用；360px 及以上不换行。
- 桌面端 1440×900：修改前后对 Battleship、Sudoku、Nonogram、Square-1、Tangram、Pentomino、Skewb、Standard Cube、Huarongdao 逐项比对工作区、面板、标题、说明、按钮高度/字号、网格列数等几何数据，全部一致（无桌面回归）。
- 仓库 `main`（不含线上独有的逻辑区移动端适配与“图片导入”按钮）同样验证：320×640 与 390×844 下逻辑区工作区自动单列、无横向溢出，按钮/面板紧凑规则生效。

## 交互验证（390×844）

- Battleship：点击“生成网格”生成 121 个格位；说明标题点击展开（5 段可见，`aria-expanded=true`），再次点击收起。
- Square-1：点击“随机扰乱”后状态由“已还原 / 历史 0”变为“待还原 / 历史 20”；说明标题点击展开（3 段可见）并可收起。
- 七巧板：点击“随机打散”后贴合数 7/7 → 0/7；“一键归位”恢复 7/7；切换模板“小屋”生效。
- Skewb / 金字塔 / Rubik's Clock / 数字华容道 / Pentomino：随机扰乱或旋转操作计数正常变化，说明默认折叠且具备 `role=button`。
- 全程 `pageerror` 为 0。

## 修改文件

- `frontendciphertool/0_zhuyeyangshi.css`：末尾追加 `@media (max-width: 768px)` 逻辑谜题工作区紧凑规则（兼容线上 `.logic-workspace` 结构与 main 旧结构）。
- `frontendciphertool/spacepuzzle/spacepuzzle_ui.js`：空间类移动端紧凑样式、按钮/网格间距、说明折叠样式与交互脚本、`loadScripts` 默认版本号。
- `frontendciphertool/spacepuzzle/spacepuzzlebatch.js`：动态加载脚本默认版本号 `20261228-01`。
- `frontendciphertool/spacepuzzle/{qiqiaoban,squreonemofang,Pentomino,skewbmofang,rubiksclock,huarongdao,jinzitamofang,rubikscube}/*.js`：各谜题注入的移动端样式（两列按钮、奇数末项占满整行、面板/预览收紧、展示面板 `min-width:0` 修复）。
- `frontendciphertool/index.html`：`0_zhuyeyangshi.css` 版本号更新为 `20261228-01`。
- 说明：空间类各谜题目录下的 `.css` 文件当前未被页面引用，运行时样式由对应 `.js` 内 `inject*Styles()` 注入；本次直接修改实际生效的 JS 内联样式。

## 线上部署

- 已更新 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool` 的上述文件（线上 `index.html` 同时将 `CIPHERTOOL_ASSET_VERSION` 由 `20261226-09` 升为 `20261228-01`、`0_zhuyeyangshi.css` 版本由 `20261227-03` 升为 `20261228-01`），旧文件备份在服务器 `.deploy-backups/compact-logic-panel-20261228/`。
- 仓库 `main` 落后于线上（线上独有的逻辑区移动端适配与“图片导入”按钮改动不在 main）；本分支基于 `main` 只包含本工单改动，逻辑区紧凑规则通过 `0_zhuyeyangshi.css` 高优先级选择器叠加实现，不修改线上独有的 `0_logic_ui.js`。
