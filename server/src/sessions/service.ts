import { db } from '../db';

// Send a message to a session (text and/or images)
export function saveUserMessage(sessionId: string, text?: string, images?: string[]): void {
  const content = JSON.stringify({ text, images });
  db.prepare('INSERT INTO messages (session_id, role, content, state, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(sessionId, 'user', content, 'done', Date.now());
}

// Get message history with pagination
export function getHistory(sessionId: string, page = 1, limit = 20): {
  messages: any[];
  total: number;
  page: number;
  pages: number;
} {
  const total = (db.prepare('SELECT COUNT(*) AS cnt FROM messages WHERE session_id = ?').get(sessionId) as { cnt: number }).cnt;
  const pages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;

  const messages = db.prepare(
    'SELECT id, role, content, state, created_at FROM messages WHERE session_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).all(sessionId, limit, offset);

  return { messages: messages.reverse(), total, page, pages };
}
