# Claude Code App

Claude Code 移动端原生客户端 — 不是手机上的终端，是 Claude Code 的移动控制台。

## 产品定位

**遥控器 + 结果阅读器**，而非终端模拟器：

- **发指令**：文字 / 图片 / 语音
- **看结果**：结构化摘要，diff 预览，非终端滚屏
- **切项目**：一步到位
- **喊停**：随时可达

过程性输出降级为"查看详情"，不是主角。

## 架构

```
Android APP (Kotlin/Compose)
  │
  ├── REST API ── 操作指令（发消息/停止/确认/项目管理）
  │
  └── WebSocket ── 实时推送（状态/步骤/确认/结果/原始输出）
        │
新服务端 (Node.js + TypeScript)
  │
  ├── OutputParser ── PTY 输出解析引擎（ANSI 剥离 → 模式匹配 → 结构化事件）
  ├── PTY 进程池 ── 复用 dashboard 的 claude CLI 调用逻辑
  ├── 推送服务 ── FCM 集成
  └── SQLite ── 用户/会话/消息历史
```

## 核心特性

### 五态消息流

| 状态 | 交互 |
|------|------|
| **空闲** | 富输入栏：多行文本 + 拍照 + 相册 + 粘贴 + 语音 |
| **运行中** | 步骤流逐行淡入，输入栏变形为红色"停止 Claude"按钮 |
| **确认** | 内联确认卡片：允许 / 拒绝 / 本次全部允许 + 文件列表 |
| **完成** | 结构化摘要 + 文件卡片（路径 + 增删行数 + diff 预览） |
| **错误** | 错误消息 + 重试按钮 |

### 输出解析引擎

服务端核心创新 — 将 PTY 原始终端流转化为结构化事件：

```
PTY stdout → ANSI 剥离 → 模式匹配 → 事件发射
```

| 输出模式 | 事件 |
|---------|------|
| `⏺ Read(file)` / `Edit` / `Write` / `Bash` | `step { action, detail }` |
| `Allow / Deny` 或 `[Y/n]` | `confirm { question, files }` |
| 进程退出 | `result { summary, files }` |
| 5s 无输出 + prompt 特征 | `state: idle` |
| 错误输出 | `error { message }` |

解析不了的输出打包为 `raw` 事件，客户端缓存用于"查看完整输出"。

## 项目结构

```
server/                          服务端 (TypeScript + Express)
  src/
    index.ts                     入口
    config.ts                    配置
    db.ts                        SQLite
    auth/                        认证（复用 dashboard 逻辑）
    projects/                    项目管理
    sessions/                    会话管理 + PTY 进程池
    parser/                      输出解析引擎（核心）
      output-parser.ts           解析主类
      ansi-strip.ts              ANSI 转义剥离
      patterns.ts                匹配规则
      diff-extractor.ts          文件变更提取
    messages/                    消息历史
    push/                        FCM 推送
    ws/                          WebSocket 协议

android/                         Android 客户端 (Kotlin + Compose)
  app/src/main/java/com/claude/codeapp/
    di/                          Hilt 依赖注入
    data/
      api/                       Retrofit API + WebSocket 客户端
      model/                     数据模型
      db/                        Room 本地缓存
      repository/                Repository 层
    ui/
      theme/                     Material 3 暗色主题
      auth/                      登录页
      projects/                  项目列表页
      chat/                      核心对话页（五态消息流）
        components/              InputBar / StopButton / ConfirmCard / ResultCard / StepFlow / MessageBubble
      settings/                  设置页
    service/                     FCM 推送服务
    util/                        触觉反馈 / diff 高亮
```

## 快速开始

### 服务端

```bash
cd server
npm install
npm run dev      # 开发模式 (tsx watch)
npm run build    # 编译
npm start        # 生产启动 (localhost:3001)
```

环境要求：Node.js >= 18，Claude Code CLI 已安装。

### Android 客户端

1. Android Studio 打开 `android/` 目录
2. Sync Gradle
3. 运行到设备或模拟器
4. 设置页填写服务器地址 `http://<your-server>:3001`

## 技术栈

### 服务端

| 技术 | 用途 |
|------|------|
| TypeScript + Express | REST API |
| ws | WebSocket 实时推送 |
| node-pty | PTY 进程管理 |
| better-sqlite3 | 用户/会话/消息持久化 |

### Android

| 技术 | 用途 |
|------|------|
| Kotlin + Jetpack Compose | 声明式 UI |
| Material 3 | 暗色主题（Claude 品牌紫 #7C6FE0） |
| Hilt | 依赖注入 |
| Retrofit + OkHttp | REST 网络层 |
| Room | 本地消息缓存 |
| DataStore | 偏好存储 |
| Coil | 图片加载 |
| FCM | 推送通知 |

## 配套项目

- [Claude Code Dashboard](https://github.com/xiangboit/claude-code-dashboard) — Web 版远程终端

## License

MIT
