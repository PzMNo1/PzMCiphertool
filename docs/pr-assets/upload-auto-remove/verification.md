# 验证记录：导入文件/上传图片后附件自动消失

## 根因

`frontendciphertool/agentmaster/agentmaster.js` 末尾的「前端构建更新检测」会在页面重新可见（`visibilitychange`，包括从系统文件选择器/相册选完文件返回页面）后延迟 400ms 拉取 `index.html?_build_check=`，对比页面已加载资源与线上资源的 `?v=` 版本；发现新构建就执行 `location.reload()`。

如果页面是在更早的前端构建上打开的（本次用户页面早于 08:45 的 `20261228-03` 部署），在 Agent 欢迎页通过「导入文件」选好图片后：

1. `change` 事件先把附件 chip 和「已导入 1 个附件」渲染出来；
2. 从文件选择器返回页面触发 `visibilitychange`，400ms 后构建检测发现线上是更新的构建；
3. 页面整页 reload，刚导入的附件（只存在于页面内存）被清空，回到重新随机选题的欢迎面板，看起来就是附件被“自动撤回”。

用户提供的 26 秒手机录屏与上述时序一致：08-39 截图选中返回后先出现附件 chip（约 14.1s），约 0.1s 后页面出现初始「加载中 请耐心等待」并整页刷新（14.2s–14.3s），随后欢迎面板选题变化、附件和「已导入 1 个附件」消失。

## 改动

- `frontendciphertool/agentmaster/agentmaster.js`
  - 新增 `pageHasActiveWork()`：当存在以下任一现场时，构建检测暂缓 `location.reload()`，等下一次 `visibilitychange` / `pageshow persisted` 且空闲时再刷新：
    - Agent 输入框有未发送文字；
    - Agent 仍有待发送附件（`.attachment-list .attachment-chip`）；
    - 当前处于工程模式（`pzm-engineering-mode` 或 `historyManager.isEngineeringMode()`，刷新会退出工程模式）；
    - Agent 可见且正在生成（发送按钮标签不是「发送」），或当前已打开会话有消息（刷新会回到欢迎面板）。
  - 空欢迎页等空闲状态下构建检测仍按原逻辑自动刷新。
- `frontendciphertool/index.html`
  - `CIPHERTOOL_ASSET_VERSION` 及内联 fallback 从 `20261228-03` 升到 `20261228-04`，`modules.js` preload 同步为 `?v=20261228-04`，让 WebView 重新取到修复后的 `agentmaster.js`。

## Before / After

同一场景：手机 432×960、DPR 2、深色主题；真实线上页面 `https://www.paomian233.com/index.html`，`/api/**` 使用固定成功响应，`index.html?_build_check=*` 返回线上版本号 +1 的 index 模拟“已有新构建”；在 Agent 欢迎页通过 `#attachment-file-input` 导入 43.4 KB 的 `test-upload.jpg`，随后派发 `visibilitychange` 触发 400ms 构建检测。

- **Before（线上基线 `CIPHERTOOL_ASSET_VERSION=20261228-03`，`agentmaster.js` sha256 `b92bc975b5f47ccd18126a1d5edef94b68314726d0dfd25a5afbb9410762f48a`）**：触发检测后页面整页重载，marker 丢失，附件 chip 由 1 → 0，「已导入 1 个附件」清空，回到欢迎面板；`reloaded=true`。
- **After（线上 `20261228-04`，`agentmaster.js` sha256 `dc7ad4be78a2212e97c276d75504137ac72dc620aecc98df1f50134436499007`）**：同一操作不重载，marker 保留，附件 chip 保持 1，「已导入 1 个附件」保留；`reloaded=false`。

![Before / After mobile](https://raw.githubusercontent.com/PzMNo1/PzMCiphertool/agent/upload-auto-remove-a8fb40361480/docs/pr-assets/upload-auto-remove/before-after-mobile.png)

原始截图：`before-mobile.png`（Before 触发后）、`after-mobile.png`（After 触发后）。

## After 回归验证

同一条命令 `scripts/check_build_reload.py after evidence/after`（线上 20261228-04，mock 新构建 20261228-05）与 `scripts/check_build_reload_extra.py`：

| 场景 | 结果 |
| --- | --- |
| 欢迎页有附件草稿，触发构建检测 | 不重载；marker 保留；chips=1；status=已导入 1 个附件；pageErrors=[] |
| 空闲欢迎页（无草稿/会话/工程模式） | 正常整页刷新（`reloaded=true`），构建更新仍生效 |
| 工程模式，无草稿，触发检测 | 不重载；body 仍含 `pzm-engineering-mode`；marker 保留 |
| 已打开会话（user+assistant 消息），触发检测 | 不重载；两条消息仍在；marker 保留 |
| 输入框文字草稿「未发送的文字草稿」，触发检测 | 不重载；文字保留 |
| 有附件时第一次检测延后，移除附件后再次检测 | 第一次不重载（reloaded=false）；移除后再检测整页刷新（reloaded=true） |
| 页面报错 | 所有用例 `pageErrors=[]` |

`node --check frontendciphertool/agentmaster/agentmaster.js` 通过（`SyntaxError` 无）。

## 部署

已直接更新线上 `/home/ubuntu/10_Leochad/08_Ciphertool/frontendciphertool`：

- `agentmaster/agentmaster.js`：`dc7ad4be78a2212e97c276d75504137ac72dc620aecc98df1f50134436499007`（与分支逐字节一致）
- `index.html`：`a030c58ba00cbe268066cc9ffac9993f2876ce5ce32b21b2199c2a1bd81123b8`（与分支逐字节一致）
- 旧文件备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/upload-auto-remove-20261228-092600/`
- 线上确认：`https://www.paomian233.com/index.html` 返回 `CIPHERTOOL_ASSET_VERSION = '20261228-04'`，`agentmaster/agentmaster.js?v=20261228-04` 含 `pageHasActiveWork`。

## 已知限制

- 修改前已在 App/WebView 中打开的旧页面（仍运行旧 `agentmaster.js`）在下次回到前台时仍会由旧逻辑刷新一次；刷新后加载到 04 的修复版本，此后有草稿/附件/已打开会话/运行中回答/工程模式时不再自动刷新。
- 本次仅保护 Agent 草稿、已打开的 Agent 会话/运行中回答和工程模式；其他模块的未保存输入（如加密实验室输入）不在本工单范围内，仍由下一次空闲刷新处理。
- 线上 nginx 当前未返回 `Cache-Control` 响应头，`index.html` 可能被客户端 HTTP 缓存；这是本次“旧页面 + 新构建检测”的诱因之一，本次未修改 nginx 配置。
- 仓库 `main` 尚未包含线上已有的其他前端改动；本分支的 `agentmaster.js`、`index.html` 以当前线上版本为基线，因此与 `main` 的 diff 包含线上已有但尚未合并进 `main` 的改动；本工单实际改动见上。
