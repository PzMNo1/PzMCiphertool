# 生图落盘与后台任务持久化 — 验证记录

## 环境

- 线上站点：https://www.paomian233.com/ （430×932 CSS、DPR 2、深色主题、移动端 UI）
- 修复前：前端资源 `20261208-09`，后端 jar sha256 `9ee3979c…`（仍把 4.5MB data URL 写进任务结果/历史）
- 修复后：前端资源 `20261208-10`（after 截图版本；`20261208-11` 只增加非同源 URL 归一化，视觉无变化），后端 jar sha256 `39e62d04…`

## 自动化检查

```
mvn -o -Dmaven.repo.local=/tmp/m2repo test \
  -Dtest=GeneratedImageStoreTest,ImageGenerationServiceImplTest,AgentJobImageMigrationTest
```

- GeneratedImageStoreTest：5 passed
- ImageGenerationServiceImplTest：2 passed（上游 base64 落盘、参考图走本地文件）
- AgentJobImageMigrationTest：1 passed（旧任务 data URL 启动后迁移为文件 URL）
- `node --check frontendciphertool/model/main.js` 通过

## 线上 E2E

1. 测试账号在移动视口打开作图模式提交提示词，任务提交后立即关闭页面。
2. 不轮询页面，等待服务端任务完成：`status=completed`，结果为
   `/api/images/generated/img_….png`（62 字符 URL，不再返回 data URL）。
3. 重新进入网页：任务自动接回，图片以 1024×1024 显示，历史里保存的是相对 URL，
   `hasDataUrl=false`、无「未保存」占位。
4. 完全新开浏览器会话再进入：从历史重新加载出同一张图，证明图片来自服务端文件。
5. 旧版占位修复：已认领的旧任务的聊天记录里只有
   `[data image omitted, …]` 占位；重新打开会话后自动按 jobId 找回结果、
   写回文件 URL 并渲染，`placeholder=false`。

## Android APK

- App 是 WebView 壳，`START_URL=https://www.paomian233.com/`，不内置前端资源；
  本次修复由服务端/前端资源下发，App 冷启动或切回前台刷新后生效。
- 本机无 Android 设备/模拟器（phone-bridge 离线），未在真机 APK 内安装复测；
  使用与 Android WebView 同源的 Chromium 移动视口完成上述同一场景。
