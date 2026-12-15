# 手机端加密实验室输入框适配验证

- 线上基线：`index.html` 引用 `0_zhuyeyangshi.css?v=20261207-01`
- 本次线上版本：`index.html` 引用 `0_zhuyeyangshi.css?v=20261216-05`
- 部署备份：`/home/ubuntu/10_Leochad/08_Ciphertool/.deploy-backups/cipher-mobile-inputs-20261216-051103/`

## 改动

仅修改 `frontendciphertool/0_zhuyeyangshi.css` 的 `@media (max-width: 768px)` 规则，并在 `frontendciphertool/index.html` 更新样式资源版本号：

1. 手机端加密实验室内容区顶部留出固定品牌胶囊（高 60px）的空间，主输入框贴顶偏移从 `10px` 调整为 `72px`，标题和主输入框不再与左上角胶囊重叠。
2. 手机端“搜索密码卡片”输入容器宽度从 `26%` 改为 `calc(100% - 56px)`，与主输入框内部宽度对齐；桌面端 `26%` 保持不变。

## Before / After 截图

同一 Playwright 脚本采集真实线上页面（本地生产目录同源），390×844 CSS / DPR 2、深色主题、经典区默认状态。

- `before-after-mobile-top.jpg`：顶部初始视图（scrollY = 0）。Before 标题被左上角品牌胶囊遮挡、搜索框仅 88px 宽；After 标题下移到胶囊下方、搜索框加宽到 281px、主输入框随之下移。
- `before-after-mobile-sticky.jpg`：向下滚动 140px 后主输入框吸顶状态。Before 主输入框吸在 `top: 10px`，左上角胶囊压住搜索框；After 吸顶在 `top: 72px`，搜索框完整位于胶囊下方且加宽。
- `before-after-desktop-top.jpg`：1280×800 CSS / DPR 2 桌面端对照，修改前后截图逐字节一致。

## 自动化检查

- 视口矩阵：320×568、360×640、390×844、430×932、768×1024 下，标题顶部位于 72px、品牌胶囊底部为 60px，无重叠；主输入框位于标题下方；滚动 220px 后主输入框吸顶在 72px，搜索框顶部高于胶囊底部；经典区/现代区/分析区搜索容器宽度均为 `calc(100% - 56px)`（390 宽下 280.8px）；无横向溢出。
- 搜索交互：分析区搜索框输入 `XOR` 后能返回“XOR 工具”候选项。
- 桌面 1280×800：吸顶偏移仍为 `10px`，搜索容器宽度仍为卡片宽度的 `26%`（259.5px），内容区顶部内边距仍为 `22.4px`。
- 线上校验：`https://www.paomian233.com/index.html` 返回 `0_zhuyeyangshi.css?v=20261216-05`，对应 CSS 已包含移动端覆盖规则（HTTP 200）。
