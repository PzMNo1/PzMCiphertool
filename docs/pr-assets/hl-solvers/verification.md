# 验证记录 — 逻辑区 / 空间类求解器接入

日期：2026-12-31。基线（Before）：线上主站资源版本 `20261230-11`；修改后（After）：`20261231-01`。
线上报告（含逐题说明、完整测试摘要与更多截图）：
https://www.paomian233.com/puzzlehl-56c7d81e/solvers.html

## 范围

- **空间类 7 个文件**：`Pyraminx`、`3×3 Cube`、`Rubik's Clock`、`Square-1`、`数字华容道`、`Pentomino`、`Skewb`。
  `Tangram` 没有【求解】按钮，本轮不改；其方形模板即 Atlas square 解，`house`/`boat` 模板本身几何不成立。
- **逻辑类 13 个文件**：修复 Atlas 基准发现的 12 个求解器（13 处问题）+ Nonogram 改为试点 v2 行传播 + MRV。
- 线上 `index.html` / `modules.js` 只把资源版本从 `20261230-11` 升到 `20261231-01`。本 PR 分支基于 `main`，
  `main` 的 `index.html` 尚无资源版本字段，因此本 PR 不包含版本 bump；如果合入的本地分支已有 `?v=` 版本，
  请同步提升版本以刷新浏览器/Service Worker 缓存。

## 自动测试（staging，修复后的主站文件）

| 谜题 | 测试 | 结果 |
| --- | --- | --- |
| Pyraminx | 5 随机扰乱 + 3 手输公式，求解→执行全部 | 8/8 还原；38–100 ms |
| Cube | 18 个单步 facelet 映射；5 个随机 20 步扰乱；3 个公式；历史膨胀；3 轮循环；无效状态 | 全过；34/34 解与独立 Atlas facelet 模型复核；首解建表约 2.9 s，后续 2–232 ms；最长 22 步 |
| Clock | 14 个 UI 案例（随机、公式、手动针位、无历史、循环） | 14/14；0–8 ms；Atlas 状态 500/500 输出一致；手动状态 300/300 |
| Square-1 | 12 个案例（5 随机、3 公式、手动、清空历史） | 12/12；首解 0.26–0.47 s，之后 ~1–3 ms；25–55 步 |
| 数字华容道 | 3×3/4×4/5×5 各 8 个随机 + 各 2 个手动 + 无历史 + 超时失败恢复 | 全过；2–143 ms；5×5 权重 8 |
| Pentomino | 12 块形状/旋转/镜像；5 个空盘；5 个部分固定盘；手动固定状态；不可行状态 | 全过；空盘 72–137 ms |
| Skewb | 12 个 UI 案例 + 60 随机 + 直径 12 状态 | 全过；冷启动 0.7–1.5 s，之后 <6 ms |
| Nonogram | 18 个试点用例与参考解逐格一致；15×15 压力 10/10；UI 多解/不可解/超时 | 全过；使用 3.5 s 上限 |

## Atlas 测试与冻结种子

- `node tests/run_all.js`：**67/67 谜题测试通过**，其中包含每个修复的“修复前失败 / 修复后通过”回归。
- 冻结种子定向复测：Easy As / Castlewall / Balanceloop / Cave **80/80**；Castlewall / Hamle / Haisu / Haisuslow
  串行 **80/80**（Haisu 4 路并发时可能因 3.5 s 超时检查报 19/20，单跑 20/20）；
  Choco Banana / Chocona / Doppelblock / Fillomino / Yin Yang **100/100**。
- `seeds.json` / `SEEDS.sha256` 未改；`results/frozen/` 仍是接入前的冻结记录。

## PR 分支回归

- 将同样的 20 个逻辑/空间文件以三方合并方式应用到 `main` 后，在本地 `http://127.0.0.1:8899` 重新运行上述
  空间 UI 测试与 Nonogram UI 测试（`logs` 由本轮执行保留）。结果：`Pyraminx、Clock、Square-1、华容道、Pentomino、Skewb、Cube、Nonogram 的完整 UI 测试全部通过。本地测试时为消除 main 上一个与本 PR 无关的 404，临时从线上补齐了 `frontendciphertool/model/VoiceInputClient.js`（未纳入本 PR）。`。

## 线上冒烟（20261231-01）

- 逐一打开空间类全部 8 题与 Nonogram：
  - 7 个可求解空间题（含 Skewb）随机扰乱/清空历史后求解并执行 → 全部“已还原/已铺满”；
  - Tangram 一键归位 7/7；
  - Nonogram 求解成功；页面无脚本错误。
  - Cube 线上首解约 2.3 s（建表），之后很快。

## 主要限制

- Cube 首解建表约 2.3–4.1 s；Cube/Square-1/5×5 华容道解法非最优。
- Haisu/Haisuslow 的 3.5 s 超时检查现在会真实触发，重负载/并发下个别冻结 seed 可能超时；
  Yajilin/Tren 的生成规模仍受原搜索速度限制；Fillomino 5×5 稀疏大区域仍可能搜索超过 5 s。
- Clock 针对主站手动针位/滚轮可达状态增加了一列合法手动转动（Atlas 18 个图案移动只覆盖一个 17 维子空间）。
- Pentomino 使用 BigInt；全部求解在浏览器端完成，不涉及后端。
