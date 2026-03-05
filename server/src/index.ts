import express from 'express';
import http from 'http';
import os from 'os';
import { execFileSync } from 'child_process';
import { config } from './config';
import { db } from './db';
import { ensureDefaultAdmin, getUserByToken } from './auth/service';
import authRouter from './auth/router';
import projectRouter from './projects/router';
import sessionRouter, { setWss } from './sessions/router';
import messageRouter from './messages/router';
import pushRouter from './push/router';
import { setupWebSocket } from './ws/handler';
import { sessions, startIdleCleanup, killSession } from './sessions/pty-pool';

const app = express();
app.use(express.json({ limit: '10mb' }));

// Auth middleware
function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: '未登录' });
    return;
  }
  const username = getUserByToken(auth.slice(7));
  if (!username) {
    res.status(401).json({ error: '未登录' });
    return;
  }
  (req as any).username = username;
  next();
}

// Public routes
app.use('/api/auth', authRouter);

// Protected routes
app.use('/api/projects', requireAuth, projectRouter);
app.use('/api/sessions', requireAuth, sessionRouter);
app.use('/api/messages', requireAuth, messageRouter);
app.use('/api/devices', requireAuth, pushRouter);

// Health check
app.get('/api/health', requireAuth, (req, res) => {
  const mem = process.memoryUsage();
  const cpus = os.cpus();
  const loadAvg = os.loadavg();

  let disk: { total: number; used: number; percent: string } | null = null;
  try {
    const df = execFileSync('df', ['-k', config.projectsDir], { encoding: 'utf8' });
    const lines = df.trim().split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].split(/\s+/);
      disk = {
        total: Math.round(parseInt(parts[1]) / 1024 / 1024),
        used: Math.round(parseInt(parts[2]) / 1024 / 1024),
        percent: parts[4],
      };
    }
  } catch {}

  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    sessions: sessions.size,
    memory: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heap: Math.round(mem.heapUsed / 1024 / 1024),
    },
    cpu: { cores: cpus.length, load1m: loadAvg[0].toFixed(2) },
    disk,
  });
});

// Clipboard sync (macOS only)
app.post('/api/clipboard', requireAuth, (req, res) => {
  const { image } = req.body;
  if (!image) return res.status(400).json({ error: '缺少图片数据' });

  const fs = require('fs');
  const path = require('path');
  const { execFileSync } = require('child_process');
  const buf = Buffer.from(image, 'base64');
  const tmpFile = path.join(os.tmpdir(), `clipboard-${Date.now()}.png`);
  try {
    fs.writeFileSync(tmpFile, buf);
    execFileSync('osascript', ['-e',
      `set the clipboard to (read (POSIX file "${tmpFile}") as «class PNGf»)`
    ], { timeout: 5000 });
    fs.unlinkSync(tmpFile);
    res.json({ success: true });
  } catch (e: any) {
    try { fs.unlinkSync(tmpFile); } catch {}
    res.status(500).json({ error: e.message });
  }
});

// Create server
const server = http.createServer(app);
const wss = setupWebSocket(server);
setWss(wss);

// Ensure default admin
ensureDefaultAdmin();

// Start idle cleanup
const idleCleanupTimer = startIdleCleanup();

// Start listening
server.listen(config.port, () => {
  console.log(`Claude Code App Server running on http://localhost:${config.port}`);
  console.log(`Claude path: ${config.claudePath}`);
  console.log(`Projects dir: ${config.projectsDir}`);
});

// Graceful shutdown
function shutdown(): void {
  console.log('收到停机信号，清理会话...');
  for (const [id] of sessions) {
    killSession(id);
  }
  if (idleCleanupTimer) clearInterval(idleCleanupTimer);
  db.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export { app, server, db };
