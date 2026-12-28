# 联系我们作者链接修复 — 验证记录

- Ticket: `d86f0a37d27bb75dfadb64f43c3581dc`
- PR: #98
- Before 基线：`fbd1b18918edb328cd6e02062cfd4bf373ce6519`（PR #78 head，Android 1.0.13 / versionCode 14）
- After 改动：`2b08043af500fbe1272d0614dbf67ddc879d6902`（Android 1.0.14 / versionCode 15；最终 head 的 `android/app` 源码与本次证据构建一致）
- 模拟器与场景：Android 14 / Pixel 6 / API 34 / 1080×2400 / 420 dpi / 深色主题；同一证据脚本、同一页面（联系我们 → 关于作者）、同一点击位置（B站作者图片链接右侧，避开展开的侧边栏遮罩）。

## 结果

- **Before（1.0.13，fbd1b18）**：点按 Bilibili 图片链接后，主 WebView 导航到
  `https://www.paomian233.com/sendfeedback/zuozhetupian/zuozhedeBilibili.jpg`，
  Android 内置图片查看视图把作者图片放大显示；焦点仍停留在 `com.pzmn.paomiantool`。
- **After（1.0.14，2b08043）**：点按同一位置后，主 WebView 保持 `https://www.paomian233.com/?app_ts=...`（联系我们页面），
  系统浏览器 Chrome 打开 `https://space.bilibili.com/262497072?...`（截图地址栏可见）；
  logcat 记录 `ActivityTaskManager: START u0 {act=android.intent.action.VIEW dat=https://space.bilibili.com/...}`。
- 三个作者联系方式（B站 / 公众号 / 知乎）都是同一个 `#guanyuzuozhe a.author-image-link[target=_blank]` 图片链接结构，走同一 `onCreateWindow` 分支；模拟器端到端点按验证了 B站链接。赞赏作者是 `div#rewardCard` 点击预览，行为保持不变。

## 自动化回归

- `android/smoke-test.sh` 新增 `contact_links` 检查：模拟器安装 APK 后通过 WebView DevTools 打开「联系我们 → 关于作者」，点按 B站作者图片链接，断言：
  - 主 WebView 没有导航到 `zuozhetupian` 图片地址；
  - 出现 `space.bilibili.com` 的 `ACTION_VIEW` intent 或焦点切到系统浏览器。
- 本地：`./gradlew --no-daemon assembleDebug`、`./gradlew --no-daemon lintDebug` 通过。
- CI：Android APK 工作流 run `52407419791`（commit `2b08043`）Build debug APK + Emulator smoke test 通过，`contact_links=passed`。
- 证据工作流 run `52407419888` 生成 Before / After 截图与日志（`before.jpg`、`after.jpg`、`before-after.jpg`）。

## 证据文件

- `before.jpg`：1.0.13 点作者图片链接后 App 内放大图片（`after-tap.png` 压缩）。
- `after.jpg`：1.0.14 点作者图片链接后 Chrome 打开 space.bilibili.com（`after-link.png` 压缩）。
- `before-after.jpg`：同场景对照图。
- 原始运行 artifact：GitHub Actions run `52407419888`，jobs `contact-evidence-before` / `contact-evidence-after`。
