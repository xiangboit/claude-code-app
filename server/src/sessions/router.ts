import { Router, Request, Response } from 'express';
import * as ptyPool from './pty-pool';
import * as sessionService from './service';

// The WebSocket server reference is injected from index.ts
let wssRef: any = null;
export function setWss(wss: any): void {
  wssRef = wss;
}

const router = Router();

// List sessions
router.get('/', (req: Request, res: Response) => {
  res.json(ptyPool.getSessionList((req as any).username));
});

// Create session
router.post('/', (req: Request, res: Response) => {
  const { projectId, resume } = req.body;
  if (!projectId) return res.status(400).json({ error: '缺少 projectId' });

  const result = ptyPool.createSession(
    projectId,
    80, 24,
    !!resume,
    (req as any).username,
    wssRef
  );

  if (typeof result === 'object' && 'error' in result) {
    return res.status(400).json(result);
  }

  res.json({ sessionId: result });
});

// Delete session
router.delete('/:id', (req: Request, res: Response) => {
  const session = ptyPool.sessions.get(req.params.id);
  if (session && session.owner !== (req as any).username) {
    return res.status(403).json({ error: '无权操作此会话' });
  }
  ptyPool.killSession(req.params.id);
  res.json({ success: true });
});

// Send message to session
router.post('/:id/message', (req: Request, res: Response) => {
  const session = ptyPool.sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: '会话不存在' });
  if (session.owner !== (req as any).username) return res.status(403).json({ error: '无权操作' });

  const { text, images } = req.body;

  // Save user message
  sessionService.saveUserMessage(req.params.id, text, images);

  // Reset parser for new interaction
  session.parser.reset();

  // Send text to PTY
  if (text) {
    session.pty.write(text + '\n');
  }

  // If images are provided, they need to be pasted into clipboard first
  // For now, we handle text input; image support via clipboard sync
  if (images && images.length > 0) {
    // Write images to clipboard and paste
    // TODO: implement image handling via clipboard API
  }

  res.json({ success: true });
});

// Stop session (Ctrl+C)
router.post('/:id/stop', (req: Request, res: Response) => {
  const session = ptyPool.sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: '会话不存在' });
  if (session.owner !== (req as any).username) return res.status(403).json({ error: '无权操作' });

  // Send Ctrl+C (ETX)
  session.pty.write('\x03');
  res.json({ success: true });
});

// Confirm/Deny
router.post('/:id/confirm', (req: Request, res: Response) => {
  const session = ptyPool.sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: '会话不存在' });
  if (session.owner !== (req as any).username) return res.status(403).json({ error: '无权操作' });

  const { accept, acceptAll } = req.body;

  if (acceptAll) {
    // Send "a" for "accept all" in Claude CLI
    session.pty.write('a');
  } else if (accept) {
    // Send "y" or Enter for accept
    session.pty.write('y');
  } else {
    // Send "n" for deny
    session.pty.write('n');
  }

  res.json({ success: true });
});

// Message history
router.get('/:id/history', (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
  res.json(sessionService.getHistory(req.params.id, page, limit));
});

export default router;
