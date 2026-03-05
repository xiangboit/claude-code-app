import pty from 'node-pty';
import path from 'path';
import WebSocket from 'ws';
import { config } from '../config';
import { db } from '../db';
import { OutputParser, SessionState } from '../parser/output-parser';
import { updateUsage } from '../projects/service';
import { ServerEvent } from '../ws/protocol';

export interface Session {
  pty: pty.IPty;
  parser: OutputParser;
  buffer: string;
  rawBuffer: string;   // raw terminal output for full viewer
  projectId: string;
  owner: string;
  createdAt: number;
  lastActivity: number;
  attachedClients: Set<WebSocket>;  // multiple clients can watch
}

export const sessions = new Map<string, Session>();

export function generateSessionId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function killPty(p: pty.IPty): void {
  try { p.kill(); } catch {}
}

function broadcast(session: Session, event: ServerEvent): void {
  const msg = JSON.stringify(event);
  for (const ws of session.attachedClients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

// Notify all connected clients of a user
export function notifyUser(username: string, event: ServerEvent, wss: WebSocket.Server): void {
  const msg = JSON.stringify(event);
  wss.clients.forEach((client: any) => {
    if (client.readyState === WebSocket.OPEN && client._user === username) {
      client.send(msg);
    }
  });
}

export function createSession(
  projectId: string,
  cols: number,
  rows: number,
  resume: boolean,
  owner: string,
  wss: WebSocket.Server
): string | { error: string } {
  if (sessions.size >= config.maxSessionsGlobal) return { error: '全局会话数已达上限' };

  let userCount = 0;
  for (const s of sessions.values()) {
    if (s.owner === owner) userCount++;
  }
  if (userCount >= config.maxSessionsPerUser) return { error: '个人会话数已达上限' };

  // Verify project exists
  const projectPath = path.join(config.projectsDir, projectId);
  try {
    const stat = require('fs').statSync(projectPath);
    if (!stat.isDirectory()) return { error: '项目不存在' };
  } catch {
    return { error: '项目不存在' };
  }

  const sessionId = generateSessionId();
  const env = { ...process.env };
  delete (env as any).CLAUDECODE;

  const args = resume ? ['--resume'] : [];

  const ptyProcess = pty.spawn(config.claudePath, args, {
    name: 'xterm-256color',
    cols: cols || 80,
    rows: rows || 24,
    cwd: projectPath,
    env,
  });

  const parser = new OutputParser(sessionId);

  const session: Session = {
    pty: ptyProcess,
    parser,
    buffer: '',
    rawBuffer: '',
    projectId,
    owner,
    createdAt: Date.now(),
    lastActivity: Date.now(),
    attachedClients: new Set(),
  };

  // Wire PTY output → parser
  ptyProcess.onData((data: string) => {
    session.lastActivity = Date.now();

    // Buffer for reconnect replay
    session.buffer += data;
    if (session.buffer.length > config.bufferMax) {
      session.buffer = session.buffer.slice(-config.bufferMax);
    }

    // Raw buffer for terminal viewer
    session.rawBuffer += data;
    if (session.rawBuffer.length > config.bufferMax * 2) {
      session.rawBuffer = session.rawBuffer.slice(-config.bufferMax * 2);
    }

    // Feed to parser
    parser.feed(data);
  });

  // Parser events → broadcast to clients
  parser.on('state', (state: SessionState) => {
    broadcast(session, { type: 'state', sessionId, state });
  });

  parser.on('step', (step) => {
    broadcast(session, { type: 'step', sessionId, ...step });
  });

  parser.on('confirm', (confirm) => {
    broadcast(session, { type: 'confirm', sessionId, ...confirm });
  });

  parser.on('result', (result) => {
    broadcast(session, { type: 'result', sessionId, ...result });
    // Save result as message
    saveMessage(sessionId, 'assistant', JSON.stringify(result), 'done');
  });

  parser.on('error', (message: string) => {
    broadcast(session, { type: 'error', sessionId, message });
  });

  parser.on('raw', (data: string) => {
    broadcast(session, { type: 'raw', sessionId, data });
  });

  // PTY exit
  ptyProcess.onExit(({ exitCode }) => {
    parser.onExit(exitCode);

    // Notify if no clients attached
    if (session.attachedClients.size === 0) {
      notifyUser(owner, {
        type: 'notify',
        sessionId,
        message: `${projectId} 的 Claude 会话已结束`,
      }, wss);
    }

    // Broadcast exit to attached clients
    broadcast(session, { type: 'exit', sessionId });

    updateUsage(projectId);
    recordSessionEnd(sessionId);
    parser.destroy();
    sessions.delete(sessionId);
  });

  sessions.set(sessionId, session);
  recordSessionStart(sessionId, projectId, owner);
  return sessionId;
}

export function attachClient(sessionId: string, ws: WebSocket): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;
  session.attachedClients.add(ws);
  session.lastActivity = Date.now();
  return true;
}

export function detachClient(sessionId: string, ws: WebSocket): void {
  const session = sessions.get(sessionId);
  if (session) {
    session.attachedClients.delete(ws);
  }
}

export function detachAllForClient(ws: WebSocket): void {
  for (const [, session] of sessions) {
    session.attachedClients.delete(ws);
  }
}

export function sendInput(sessionId: string, data: string): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;
  session.pty.write(data);
  session.lastActivity = Date.now();
  return true;
}

export function resizeSession(sessionId: string, cols: number, rows: number): void {
  const session = sessions.get(sessionId);
  if (session) session.pty.resize(cols, rows);
}

export function killSession(sessionId: string): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;
  broadcast(session, { type: 'exit', sessionId });
  killPty(session.pty);
  session.parser.destroy();
  recordSessionEnd(sessionId);
  sessions.delete(sessionId);
  return true;
}

export function getSessionList(username: string): any[] {
  const list: any[] = [];
  for (const [id, session] of sessions) {
    if (session.owner !== username) continue;
    list.push({
      id,
      projectId: session.projectId,
      createdAt: session.createdAt,
      lastActivity: session.lastActivity,
      attached: session.attachedClients.size > 0,
      state: session.parser.currentState,
      stale: false,
    });
  }
  // Include stale sessions from DB
  const stales = getStaleSessionsForUser(username);
  for (const s of stales) {
    list.push({
      id: s.session_id,
      projectId: s.project_id,
      createdAt: s.created_at,
      lastActivity: s.created_at,
      attached: false,
      state: 'done',
      stale: true,
    });
  }
  return list;
}

// Active session counts per project
export function getActiveSessionCounts(): Map<string, number> {
  const counts = new Map<string, number>();
  for (const session of sessions.values()) {
    counts.set(session.projectId, (counts.get(session.projectId) || 0) + 1);
  }
  return counts;
}

// Session record persistence
function recordSessionStart(sessionId: string, projectId: string, owner: string): void {
  db.prepare('INSERT INTO session_records (session_id, project_id, owner, created_at, status) VALUES (?, ?, ?, ?, ?)')
    .run(sessionId, projectId, owner, Date.now(), 'active');
}

function recordSessionEnd(sessionId: string): void {
  db.prepare('DELETE FROM session_records WHERE session_id = ?').run(sessionId);
}

function getStaleSessionsForUser(username: string): any[] {
  return db.prepare("SELECT session_id, project_id, created_at FROM session_records WHERE owner = ? AND status = 'stale' ORDER BY created_at DESC").all(username);
}

// Message persistence
function saveMessage(sessionId: string, role: string, content: string, state: string): void {
  db.prepare('INSERT INTO messages (session_id, role, content, state, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(sessionId, role, content, state, Date.now());
}

// Idle cleanup
export function startIdleCleanup(): NodeJS.Timeout {
  return setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (session.attachedClients.size === 0 && now - session.lastActivity > config.idleTimeout) {
        console.log(`清理空闲会话: ${id} (项目: ${session.projectId})`);
        killSession(id);
      }
    }
  }, 60000);
}
