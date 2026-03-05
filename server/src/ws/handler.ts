import WebSocket from 'ws';
import http from 'http';
import { getUserByToken } from '../auth/service';
import * as ptyPool from '../sessions/pty-pool';
import { ClientMessage } from './protocol';

export function setupWebSocket(server: http.Server): WebSocket.Server {
  const wss = new WebSocket.Server({ server });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    // Auth via URL query param
    const url = new URL(req.url || '', `http://${req.headers.host}`);
    const token = url.searchParams.get('token');
    const username = token ? getUserByToken(token) : null;

    if (!username) {
      ws.send(JSON.stringify({ type: 'error', sessionId: '', message: '未登录' }));
      ws.close();
      return;
    }

    (ws as any)._user = username;
    let currentSessionId: string | null = null;

    ws.on('message', (raw: WebSocket.RawData) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      switch (msg.type) {
        case 'start': {
          const result = ptyPool.createSession(
            msg.projectId,
            msg.cols || 80,
            msg.rows || 24,
            !!msg.resume,
            username,
            wss
          );

          if (typeof result === 'object' && 'error' in result) {
            ws.send(JSON.stringify({ type: 'error', sessionId: '', message: result.error }));
            return;
          }

          const sessionId = result as string;
          if (currentSessionId) ptyPool.detachClient(currentSessionId, ws);
          currentSessionId = sessionId;
          ptyPool.attachClient(sessionId, ws);
          ws.send(JSON.stringify({ type: 'started', sessionId }));
          break;
        }

        case 'attach': {
          const session = ptyPool.sessions.get(msg.sessionId);
          if (!session) {
            ws.send(JSON.stringify({ type: 'error', sessionId: '', message: '会话不存在或已过期' }));
            return;
          }
          if (session.owner !== username) {
            ws.send(JSON.stringify({ type: 'error', sessionId: '', message: '无权访问此会话' }));
            return;
          }

          if (currentSessionId) ptyPool.detachClient(currentSessionId, ws);
          currentSessionId = msg.sessionId;
          ptyPool.attachClient(msg.sessionId, ws);

          if (msg.cols && msg.rows) {
            ptyPool.resizeSession(msg.sessionId, msg.cols, msg.rows);
          }

          // Send current state snapshot
          ws.send(JSON.stringify({
            type: 'state',
            sessionId: msg.sessionId,
            state: session.parser.currentState,
          }));

          // Replay buffer for terminal viewer
          if (session.buffer) {
            ws.send(JSON.stringify({ type: 'raw', sessionId: msg.sessionId, data: session.buffer }));
          }

          ws.send(JSON.stringify({ type: 'attached', sessionId: msg.sessionId }));
          break;
        }

        case 'input': {
          if (currentSessionId) {
            ptyPool.sendInput(currentSessionId, msg.data);
          }
          break;
        }

        case 'resize': {
          if (currentSessionId) {
            ptyPool.resizeSession(currentSessionId, msg.cols, msg.rows);
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      if (currentSessionId) {
        ptyPool.detachClient(currentSessionId, ws);
      }
    });
  });

  return wss;
}
