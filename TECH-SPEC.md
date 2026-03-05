# Claude Code App — 技术规格文档

> Claude Code 移动端原生客户端：遥控器 + 结果阅读器

## 1. 产品定位

不是"手机上的终端"，而是 Claude Code 的**移动控制台**：
- 发指令（文字/图片/语音）
- 看结果（结构化摘要，非终端滚屏）
- 切项目（一步到位）
- 喊停（随时可达）

过程性输出降级为"查看详情"，不是主角。

## 2. 架构概览

```
Android APP (Kotlin/Compose)
  │
  ├── REST API ── 操作指令（发消息/停止/确认/项目管理）
  │
  └── WebSocket ── 实时推送（状态/步骤/确认/结果/原始输出）
        │
新服务端 (Node.js)
  │
  ├── OutputParser ── PTY 输出解析引擎（ANSI剥离 → 结构化事件）
  ├── PTY 进程池 ── 复用 dashboard 的 claude CLI 调用逻辑
  ├── 推送服务 ── FCM 集成
  └── SQLite ── 用户/会话/消息历史
```

### 与 dashboard 项目的关系

- **复用**：PTY 进程池管理、认证体系、项目扫描、clone 逻辑
- **新增**：输出解析引擎、结构化 WebSocket 协议、消息历史、FCM 推送
- **独立部署**：新服务端独立端口，可与 dashboard 共存

## 3. 服务端设计

### 3.1 输出解析引擎（OutputParser）

核心模块，将 PTY 原始终端流转化为结构化事件。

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

### 3.2 WebSocket 协议（服务端 → APP）

```typescript
// 会话状态变更
{ type: "state", sessionId: string,
  state: "idle" | "running" | "confirming" | "done" | "error" }

// 运行中步骤（实时推送）
{ type: "step", sessionId: string,
  action: "read" | "edit" | "write" | "bash" | "search" | "think",
  detail: string, ts: number }

// 确认请求
{ type: "confirm", sessionId: string, id: string,
  question: string, files?: string[] }

// 完成结果
{ type: "result", sessionId: string,
  summary: string,
  files: Array<{
    path: string,
    added: number,
    removed: number,
    preview: string[]   // diff 前几行
  }> }

// 错误
{ type: "error", sessionId: string, message: string }

// 原始终端输出（持续推送，APP 端缓存）
{ type: "raw", sessionId: string, data: string }

// 通知（后台会话结束等）
{ type: "notify", sessionId: string, message: string }
```

### 3.3 REST API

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
           body: { projectId, resume?: boolean }
  GET    /api/sessions                会话列表
  DELETE /api/sessions/:id            关闭会话

会话交互
  POST   /api/sessions/:id/message    发送消息
           body: { text?: string, images?: string[] }
  POST   /api/sessions/:id/stop       停止执行 (Ctrl+C)
  POST   /api/sessions/:id/confirm    确认/拒绝
           body: { id: string, accept: boolean, acceptAll?: boolean }

历史
  GET    /api/sessions/:id/history    消息历史（分页）
           query: { page, limit }

设备
  POST   /api/devices/register        注册 FCM 推送 token
           body: { token: string, deviceId: string }

系统
  GET    /api/health                  健康检查
```

### 3.4 数据库扩展

```sql
-- 消息历史
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,           -- 'user' | 'assistant'
  content TEXT NOT NULL,        -- JSON: { text, images, files, summary }
  state TEXT DEFAULT 'done',    -- 'done' | 'error'
  created_at INTEGER NOT NULL
);

-- 推送设备
CREATE TABLE devices (
  device_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  fcm_token TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

## 4. Android APP 设计

### 4.1 技术栈

| 层 | 技术 | 说明 |
|---|---|---|
| 语言 | Kotlin | 100% Kotlin |
| UI | Jetpack Compose + Material 3 | 声明式 UI |
| 导航 | Navigation Compose | 页面路由 |
| 网络 | OkHttp + Retrofit | REST + WebSocket |
| 图片加载 | Coil | Compose 原生 |
| 拍照 | CameraX + Intent | 拍照/选图 |
| 本地存储 | Room | 消息历史缓存 |
| 推送 | Firebase Cloud Messaging | 后台通知 |
| DI | Hilt | 依赖注入 |
| 架构 | MVVM + StateFlow + Repository | 标准分层 |

### 4.2 项目结构

```
app/src/main/java/com/claude/codeapp/
├── di/                          Hilt 模块
│   └── AppModule.kt
├── data/
│   ├── api/
│   │   ├── ApiService.kt        Retrofit 接口
│   │   └── WebSocketClient.kt   WebSocket 管理
│   ├── model/
│   │   ├── Project.kt
│   │   ├── Session.kt
│   │   ├── Message.kt           消息模型（五态）
│   │   └── WsEvent.kt           WebSocket 事件模型
│   ├── db/
│   │   ├── AppDatabase.kt
│   │   └── MessageDao.kt
│   └── repository/
│       ├── AuthRepository.kt
│       ├── ProjectRepository.kt
│       ├── SessionRepository.kt
│       └── MessageRepository.kt
├── ui/
│   ├── theme/
│   │   ├── Theme.kt             暗色优先主题
│   │   ├── Color.kt
│   │   └── Type.kt
│   ├── auth/
│   │   ├── LoginScreen.kt
│   │   └── LoginViewModel.kt
│   ├── projects/
│   │   ├── ProjectListScreen.kt
│   │   └── ProjectListViewModel.kt
│   ├── chat/
│   │   ├── ChatScreen.kt        核心对话页
│   │   ├── ChatViewModel.kt
│   │   └── components/
│   │       ├── MessageBubble.kt       消息气泡（五种状态）
│   │       ├── InputBar.kt            富输入栏
│   │       ├── StopButton.kt          停止按钮（动效）
│   │       ├── ConfirmCard.kt         确认卡片
│   │       ├── ResultCard.kt          结果卡片 + diff
│   │       ├── StepFlow.kt            运行步骤流
│   │       └── QuickActions.kt        快捷操作栏
│   └── components/
│       ├── ProjectSwitcher.kt   半屏项目切换
│       └── TerminalViewer.kt    完整输出查看器（WebView）
├── service/
│   └── FCMService.kt            推送服务
└── util/
    ├── HapticUtil.kt            触觉反馈
    └── DiffHighlighter.kt       diff 语法高亮
```

### 4.3 页面与交互

#### 页面 1：项目列表（首页）

- 顶栏：APP 名 + 用户头像 + 设置
- 搜索框：输文字搜索，输 git URL 回车克隆
- 项目卡片列表：项目名、活跃会话数、最后活动时间
- 有活跃会话的项目自动置顶，绿点标记
- 左滑卡片：新对话 / 关闭全部会话
- 下拉刷新
- 底部 FAB："新建对话"

#### 页面 2：对话（核心，90% 使用时间）

**五态消息流设计：**

**① 空闲态**
- 消息流展示历史对话
- 底部富输入栏：多行文本 + 📷拍照 + 🖼相册 + 📋粘贴板 + 🎤语音
- 输入框可拖拽拉高

**② 运行态**
- 最新 Claude 气泡显示步骤流（逐行淡入动画）
- 底部输入栏 morph 变形为红色"⏹ 停止 Claude"按钮
- 上滑可恢复输入框追加消息
- 触觉反馈确认停止

**③ 确认态**
- 内联确认卡片（非弹窗）
- 三选项：允许（大按钮）/ 拒绝 / 本次全部允许
- 显示待操作的文件列表

**④ 完成态**
- 结构化摘要：修改了 N 个文件
- 每文件卡片：路径 + 增删行数 + diff 预览前3行
- 点击文件展开完整 diff（语法高亮）
- "完整终端输出"打开内嵌 WebView 渲染
- "分享"截图/文字

**⑤ 错误态**
- 错误消息 + 重试按钮 + 查看输出

#### 页面 3：设置

- 服务器地址配置
- 主题切换（暗色/浅色/跟随系统）
- 推送通知开关
- 关于/版本

### 4.4 手势系统

| 手势 | 位置 | 动作 |
|------|------|------|
| 左滑消息 | 对话页 | 引用回复 |
| 右滑消息 | 对话页 | 复制内容 |
| 长按消息 | 对话页 | 菜单：复制/分享/查看原始/重新执行 |
| 左滑整页 | 对话页 | 返回项目列表 |
| 双指捏合 | 代码块 | 缩放字体 |
| 长按输入框 | 输入栏 | 切换终端直连模式 |
| 左滑项目卡 | 列表页 | 快捷操作 |
| 下拉 | 对话页顶部 | 加载更早消息 |

### 4.5 动效规范

| 动效 | 时长 | 曲线 |
|------|------|------|
| 消息入场 | 200ms | ease-out，底部滑入+淡入 |
| 状态切换（输入栏↔停止按钮） | 150ms | crossfade morph |
| 步骤流逐行 | 50ms 间隔 | 淡入 |
| 项目切换 | 300ms | shared element transition |
| 确认卡片展开 | 250ms | ease-out |
| 停止按钮按下 | - | haptic heavy impact |
| 发送消息 | - | haptic light impact |

### 4.6 设计规范

**暗色主题（默认）：**
- 背景：`#0F0F17`
- 表面：`#1A1A2E`
- 用户气泡：`#1E1E2E`
- Claude 气泡：`#2A2A3E`
- 主色调：`#7C6FE0`（紫色，呼应 Claude 品牌）
- 成功：`#2EA043`
- 错误：`#F85149`
- diff 增：`#2EA04370`
- diff 删：`#F8514970`
- 文字主色：`#E0E0E0`
- 文字次色：`#8888AA`

**字体：**
- 正文：14sp，系统默认
- 代码：13sp，JetBrains Mono / monospace
- 时间戳：11sp

## 5. 服务端项目结构

```
server/
├── package.json
├── src/
│   ├── index.ts                入口
│   ├── config.ts               配置
│   ├── db.ts                   SQLite 初始化
│   ├── auth/
│   │   ├── router.ts           认证路由
│   │   └── service.ts          认证逻辑（复用 dashboard）
│   ├── projects/
│   │   ├── router.ts           项目路由
│   │   └── service.ts          项目扫描/clone（复用 dashboard）
│   ├── sessions/
│   │   ├── router.ts           会话路由
│   │   ├── service.ts          会话管理
│   │   └── pty-pool.ts         PTY 进程池（复用 dashboard）
│   ├── parser/
│   │   ├── output-parser.ts    输出解析引擎（核心新增）
│   │   ├── ansi-strip.ts       ANSI 转义序列剥离
│   │   ├── patterns.ts         匹配规则定义
│   │   └── diff-extractor.ts   文件变更提取
│   ├── messages/
│   │   ├── router.ts           消息路由
│   │   └── service.ts          消息历史
│   ├── push/
│   │   ├── router.ts           设备注册路由
│   │   └── fcm.ts              Firebase 推送
│   └── ws/
│       ├── handler.ts          WebSocket 连接管理
│       └── protocol.ts         事件类型定义
└── tsconfig.json
```

## 6. 开发排期

### Week 1：基座搭建
- [ ] Android 项目初始化（Compose + Hilt + Navigation）
- [ ] 服务端项目初始化（TypeScript + Express）
- [ ] 认证系统（登录/注册，复用 dashboard 逻辑）
- [ ] 项目列表页 + API
- [ ] WebSocket 连通（基础心跳）

### Week 2：核心对话
- [ ] 输出解析引擎（step/confirm/result/error 事件）
- [ ] 对话页消息流 UI（五态切换）
- [ ] 文字发送 + 接收结果
- [ ] 停止按钮 + Ctrl+C
- [ ] 确认卡片交互

### Week 3：媒体 + 体验
- [ ] 拍照/选图发送
- [ ] 结构化结果展示 + diff 语法高亮
- [ ] 完整终端输出查看器（WebView + xterm.js）
- [ ] 手势系统
- [ ] 动效 + 触觉反馈
- [ ] 暗色/浅色主题

### Week 4：可靠性 + 分发
- [ ] FCM 推送通知
- [ ] 断线重连 + 消息补发
- [ ] 离线消息缓存（Room）
- [ ] 语音输入（语音转文字）
- [ ] 签名打包 + 内测分发

## 7. 关键风险

| 风险 | 影响 | 缓解 |
|------|------|------|
| 输出解析不准确 | 结果展示有误 | 所有解析失败回退到 raw 输出；逐步迭代规则 |
| Claude CLI 输出格式变更 | 解析规则失效 | 模式规则集中管理，可热更新 |
| 大文件 diff 传输慢 | 结果卡片加载慢 | diff 只传前 N 行预览，完整内容按需加载 |
| WebSocket 手机端不稳定 | 丢失状态 | 重连后服务端推送最新状态快照；REST 轮询降级 |
| 图片上传体积大 | 发送慢 | 客户端压缩至 1080p，质量 80% |
