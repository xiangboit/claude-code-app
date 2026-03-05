import { db } from '../db';

export function getHistory(sessionId: string, page = 1, limit = 20) {
  const total = (db.prepare('SELECT COUNT(*) AS cnt FROM messages WHERE session_id = ?').get(sessionId) as { cnt: number }).cnt;
  const pages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;
  const messages = db.prepare(
    'SELECT id, role, content, state, created_at FROM messages WHERE session_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).all(sessionId, limit, offset);
  return { messages: messages.reverse(), total, page, pages };
}
