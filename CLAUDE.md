# Claude Code App

Claude Code 移动端原生客户端 — 遥控器 + 结果阅读器。

## 产品定位

不是"手机上的终端"，而是 Claude Code 的**移动控制台**：
- 发指令（文字/图片/语音）
- 看结果（结构化摘要，非终端滚屏）
- 切项目（一步到位）
- 喊停（随时可达）

过程性输出降级为"查看详情"，不是主角。

## 架构概览

```
Android APP (Kotlin/Compose)
  │
  ├── REST API ── 操作指令（发消息/停止/确认/项目管理）
  │
  └── WebSocket ── 实时推送（状态/步骤/确认/结果/原始输出）
        │
新服务端 (Node.js + TypeScript)
  │
  ├── OutputParser ── PTY 输出解析引擎（ANSI剥离 → 结构化事件）
  ├── PTY 进程池 ── 复用 dashboard 的 claude CLI 调用逻辑
  ├── 推送服务 ── FCM 集成
  └── SQLite ── 用户/会话/消息历史
```

### 与 dashboard 项目的关系

- **复用**：PTY 进程池管理、认证体系、项目扫描、clone 逻辑
- **新增**：输出解析引擎、结构化 WebSocket 协议、消息历史、FCM 推送
- **独立部署**：新服务端端口 3001，可与 dashboard（端口 3000）共存

## 服务端技术栈

| 技术 | 说明 |
|------|------|
| TypeScript + Express | REST API + 路由分层 |
| ws (WebSocket) | 结构化实时推送（非原始终端流） |
| node-pty | PTY 进程池 |
| better-sqlite3 (WAL) | 用户/会话/消息持久化 |

## Android 技术栈

| 技术 | 说明 |
|------|------|
| Kotlin | 100% Kotlin |
| Jetpack Compose + Material 3 | 声明式 UI |
| Navigation Compose | 页面路由 |
| Hilt | 依赖注入 |
| Retrofit + OkHttp | REST + WebSocket |
| Room | 本地消息缓存 |
| DataStore | 偏好存储 |
| Coil | 图片加载 |
| FCM | 推送通知 |
| MVVM + StateFlow | 架构模式 |

## 核心机制

### 输出解析引擎（OutputParser）

将 PTY 原始终端流转化为结构化事件：

```
PTY stdout → ANSI 剥离 → 模式匹配 → 事件发射
```

**解析规则：**

| 输出模式 | 匹配方式 | 事件 |
|---------|---------|------|
| `⏺ Read(file)` | 正则 `⏺\s+(\w+)\((.+)\)` | `step { action, detail }` |
| `⏺ Edit(file)` | 同上 | `step { action, detail }` |
| `⏺ Write(file)` | 同上 | `step { action, detail }` |
| `⏺ Bash(cmd)` | 同上 | `step { action, detail }` |
| `Allow / Deny` 或 `[Y/n]` | 正则 + 上下文 | `confirm { question, files }` |
| 进程退出 | PTY onExit | `result { summary, files }` |
| 5s 无输出 + prompt 特征 | 定时器 + 模式 | `state: idle` |
| 错误输出 | 退出码非0 / stderr 模式 | `error { message }` |

**解析不了的输出**：打包为 `raw` 事件，APP 端缓存用于"查看完整输出"。

### WebSocket 协议（服务端 → APP）

```typescript
// 会话状态变更
{ type: "state", sessionId, state: "idle" | "running" | "confirming" | "done" | "error" }

// 运行中步骤
{ type: "step", sessionId, action, detail, ts }

// 确认请求
{ type: "confirm", sessionId, id, question, files? }

// 完成结果
{ type: "result", sessionId, summary, files: [{ path, added, removed, preview }] }

// 错误
{ type: "error", sessionId, message }

// 原始输出
{ type: "raw", sessionId, data }
```

### 五态消息流

| 状态 | 服务端行为 | APP 表现 |
|------|----------|---------|
| idle | 无输出 5s | 显示输入框 |
| running | 推送 step 事件 | 步骤流 + 停止按钮 |
| confirming | 推送 confirm 事件 | 确认卡片（允许/拒绝/全部允许） |
| done | 推送 result 事件 | 结构化摘要 + diff 预览 |
| error | 推送 error 事件 | 错误消息 + 重试 |

## 项目结构

### 服务端

```
server/src/
  index.ts                入口（Express + WebSocket 启动）
  config.ts               配置（端口、路径、claude 路径）
  db.ts                   SQLite 初始化（users/tokens/sessions/messages/devices）
  auth/                   认证（scrypt 密码，Bearer token）
  projects/               项目扫描/clone
  sessions/
    pty-pool.ts           PTY 进程池（核心）+ OutputParser 集成
    router.ts             REST: 创建/消息/停止/确认
    service.ts            消息持久化
  parser/
    output-parser.ts      解析主类（EventEmitter）
    ansi-strip.ts         ANSI 转义序列剥离
    patterns.ts           匹配规则
    diff-extractor.ts     文件变更提取
  messages/               消息历史分页
  push/                   FCM 设备注册
  ws/
    handler.ts            WebSocket 连接管理
    protocol.ts           事件类型定义
```

### Android

```
android/app/src/main/java/com/claude/codeapp/
  di/AppModule.kt              Hilt 注入（Retrofit/OkHttp/Room/WebSocket）
  data/
    api/ApiService.kt          Retrofit REST 接口
    api/WebSocketClient.kt     WebSocket 管理（自动重连）
    model/                     Project/Session/Message/WsEvent
    db/                        Room 本地缓存
    repository/                Auth/Project/Session/Message Repository
  ui/
    theme/                     Material 3 暗色主题（品牌紫 #7C6FE0）
    auth/                      登录页（服务器地址 + 用户名密码）
    projects/                  项目列表（搜索/克隆 + 下拉刷新）
    chat/                      核心对话页
      ChatScreen.kt            五态消息流 + 自动滚动
      ChatViewModel.kt         WebSocket 事件处理 + 状态管理
      components/
        InputBar.kt            富输入栏（文字+拍照+相册+发送）
        StopButton.kt          停止按钮（触觉反馈）
        ConfirmCard.kt         确认卡片（允许/拒绝/全部允许）
        ResultCard.kt          结果卡片（diff 预览，点击展开）
        StepFlow.kt            步骤流（逐行淡入动画）
        MessageBubble.kt       消息气泡（五种状态渲染）
    settings/                  设置页
  service/FCMService.kt        推送服务
  util/                        触觉反馈 / diff 高亮
```

## REST API

```
认证
  POST   /api/auth/login              登录
  POST   /api/auth/register           注册
  GET    /api/auth/status             认证状态

项目
  GET    /api/projects                项目列表
  POST   /api/clone                   克隆项目

会话
  POST   /api/sessions                创建会话
  GET    /api/sessions                会话列表
  DELETE /api/sessions/:id            关闭会话

会话交互
  POST   /api/sessions/:id/message    发送消息（text + images）
  POST   /api/sessions/:id/stop       停止执行（Ctrl+C）
  POST   /api/sessions/:id/confirm    确认/拒绝

历史
  GET    /api/sessions/:id/history    消息历史（分页）

设备
  POST   /api/devices/register        注册 FCM token

系统
  GET    /api/health                  健康检查
  POST   /api/clipboard              剪贴板同步（macOS）
```

## 数据库表

```sql
-- 用户
CREATE TABLE users (username TEXT PRIMARY KEY, hash TEXT, created_at INTEGER);

-- Token
CREATE TABLE tokens (token TEXT PRIMARY KEY, username TEXT, created_at INTEGER, expires_at INTEGER);

-- 会话记录
CREATE TABLE session_records (session_id TEXT PRIMARY KEY, project_id TEXT, owner TEXT, created_at INTEGER, status TEXT);

-- 项目统计
CREATE TABLE project_stats (project_id TEXT PRIMARY KEY, use_count INTEGER, last_used_at INTEGER);

-- 消息历史
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, role TEXT, content TEXT, state TEXT, created_at INTEGER);

-- 推送设备
CREATE TABLE devices (device_id TEXT PRIMARY KEY, username TEXT, fcm_token TEXT, updated_at INTEGER);
```

## 设计规范

### 暗色主题（默认）

- 背景：`#0F0F17`
- 表面：`#1A1A2E`
- 用户气泡：`#1E1E2E`
- Claude 气泡：`#2A2A3E`
- 主色调：`#7C6FE0`（Claude 品牌紫）
- 成功：`#2EA043`
- 错误：`#F85149`
- diff 增：`#2EA04370`
- diff 删：`#F8514970`

### 字体

- 正文：14sp，系统默认
- 代码：13sp，JetBrains Mono / monospace
- 时间戳：11sp

### 动效

| 动效 | 时长 | 曲线 |
|------|------|------|
| 消息入场 | 200ms | ease-out，底部滑入+淡入 |
| 输入栏↔停止按钮 | 150ms | crossfade |
| 步骤流逐行 | 50ms 间隔 | 淡入 |
| 确认卡片展开 | 250ms | ease-out |
| 停止按钮按下 | - | haptic heavy impact |
| 发送消息 | - | haptic light impact |

## 关键约束

- 启动 claude 时必须 `delete env.CLAUDECODE`，否则 Claude Code 检测嵌套会话拒绝启动
- 项目目录固定为 `~/projects/`，自动扫描首层子目录
- express.json body 上限 10MB（支持图片上传）
- 剪贴板同步依赖 macOS `osascript`，仅 macOS 服务器可用
- WebSocket 重连后服务端推送最新状态快照
- OutputParser 解析失败回退到 raw 输出

## 开发命令

```bash
# 服务端
cd server
npm install
npm run dev        # 开发模式（tsx watch，热重载）
npm run build      # 编译 TypeScript
npm start          # 生产启动

# Android
# Android Studio 打开 android/ 目录，Sync Gradle 后运行
```
