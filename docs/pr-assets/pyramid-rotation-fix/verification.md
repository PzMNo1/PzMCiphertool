# 金字塔魔方拖拽修复验证记录

This is by an automated agent, not a human.

## 对比图

![Before/After 右拖 150px](before-after-drag-right-desktop.jpg)

- 场景：桌面 1440×1000、深色主题、DPR 1；打开「加密实验室 → 空间类 → 金字塔魔方」，在 `#pyraminx-scene` 内按住向右拖动 150px。
- Before：`main` 旧代码 `d183769`（线上同源逻辑）。
- After：本 PR 分支代码。
- 截图均为实际页面 `#space-pyraminx-panel` 元素截图，非 mockup。

## 拖拽方向

| 项目 | Before | After |
| --- | --- | --- |
| 向右拖动 150px 后可见贴纸中心 x 变化 | U/B 面中心 1067 → 1027（**−40.8px**，可见面整体左移，R 面消失） | R 面中心 981.5 → 1035.9（**+54.4px**，可见面向右移动） |
| 手机 390×844 触屏右滑 100px | 方向同样相反 | R 面中心 x 193.9 → 219.4（**+25.5px**） |
| 上下拖动 | `+dy`（与标准三维魔方相反） | `-dy`，并与标准魔方一致限制在 ±85° |

拖拽方向与项目内标准三维魔方（`cubeRotY += dx`、`cubeRotX -= dy`）统一。

## 拖拽性能（Chromium headless，1440×1000）

同一脚本：初始朝向后每帧派发 4 个 `pointermove`、连续 60 帧（共 240 次移动，总位移 200px），重复 3 轮；页面加载完成后开始采样。

| 指标 | Before（3 轮） | After（3 轮） |
| --- | --- | --- |
| rAF 平均间隔 | 18.89 / 18.61 / 18.89 ms | **16.67 / 16.66 / 16.67 ms** |
| rAF p95 | 33.3 ms | **16.7–16.8 ms** |
| rAF 最大间隔 | 33.4 / 33.5 / 33.4 ms | **16.8 ms** |
| pointermove 处理耗时（平均） | 0.487 / 0.363 / 0.362 ms | **0.020 / 0.023 / 0.018 ms** |
| pointermove 处理耗时（最大） | 1.9 / 1.9 / 0.9 ms | **0.2 / 0.2 / 0.1 ms** |
| SVG 子节点变更数（整次拖拽） | 1440（每帧重建整个 SVG） | **0**（仅更新属性，1410 次属性更新） |

改动前每帧重建 18 个贴纸 + 4 个标签的 SVG DOM，且每个贴纸各带两层 `drop-shadow` 滤镜；改动后 SVG 骨架只创建一次，几何点位与标签坐标原地更新，拖拽用 `requestAnimationFrame` 合并渲染，并把阴影滤镜从 18 个贴纸提升到整张 SVG 一次处理。

## 功能回归

`scripts/verify_final.mjs` 实测（本地静态服务器，1440×1000 桌面与 390×844 @2x 触屏，`pageerror` 为 0）：

- 拖拽后 `#pyraminx-solid` 始终只有 1 个 SVG、36 个 polygon（可见面 9/18/27 个）、4 个 label，无 `NaN` 点。
- 单步 `U`：历史 0→1、有效步数 1、状态变为扰乱；连续三次 `U` 后还原，历史 3、有效步数 0。
- 重置后清零；公式 `U R U' L`：历史 4、有效步数 4；随机扰乱：15 步；求解生成 15 步解法并显示步骤面板（0/15）；执行当前步、回退、执行全部后还原（15/15，状态「已完成」）。
- 返回空间类列表再重新进入金字塔：工作区仍正常渲染，右拖 75px 后可见面仍向右移动。
- 手机触屏向右滑动 100px：页面不出现异常，指针捕获结束时 `dragging` 类正常移除。

## 复现命令

```bash
# 本地静态服务器
python3 -m http.server 5598 --bind 127.0.0.1 --directory frontendciphertool
# 语法检查
node --check frontendciphertool/spacepuzzle/jinzitamofang/jinzitamofang.js
# 交互回归 + 截图
LD_LIBRARY_PATH=/srv/wxbot/tools/libs/usr/lib/x86_64-linux-gnu node scripts/verify_final.mjs
```

原始验证数据与性能采样保存在 ticket 工作目录 `evidence/`（`before-metrics.json`、`after-verify.json`、`perf-before.txt`、`perf-after.txt`）。
