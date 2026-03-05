import crypto from 'crypto';
import { db } from '../db';
import { config } from '../config';

export function hashPassword(password: string, salt?: string): string {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt] = stored.split(':');
  return hashPassword(password, salt) === stored;
}

function migrateOldHash(username: string, password: string): void {
  const newHash = hashPassword(password);
  db.prepare('UPDATE users SET hash = ? WHERE username = ?').run(newHash, username);
}

export function register(username: string, password: string): { token: string; username: string } | { error: string } {
  if (!username || !password) return { error: '用户名和密码不能为空' };
  if (username.length > 32 || password.length < 4) return { error: '用户名最长32位，密码最少4位' };

  const existing = db.prepare('SELECT username FROM users WHERE username = ?').get(username);
  if (existing) return { error: '用户已存在' };

  db.prepare('INSERT INTO users (username, hash, created_at) VALUES (?, ?, ?)').run(username, hashPassword(password), Date.now());
  const token = generateToken(username);
  return { token, username };
}

export function login(username: string, password: string): { token: string; username: string } | { error: string } {
  if (!username || !password) return { error: '用户名和密码不能为空' };

  const user = db.prepare('SELECT hash FROM users WHERE username = ?').get(username) as { hash: string } | undefined;
  if (!user) return { error: '用户名或密码错误' };

  // Migrate old SHA256 hash
  if (!user.hash.includes(':')) {
    const oldHash = crypto.createHash('sha256').update(password).digest('hex');
    if (user.hash !== oldHash) return { error: '用户名或密码错误' };
    migrateOldHash(username, password);
  } else {
    if (!verifyPassword(password, user.hash)) return { error: '用户名或密码错误' };
  }

  // Cleanup expired tokens
  db.prepare('DELETE FROM tokens WHERE username = ? AND expires_at < ?').run(username, Date.now());
  const token = generateToken(username);
  return { token, username };
}

export function changePassword(username: string, oldPassword: string, newPassword: string): { error?: string } {
  if (!oldPassword || !newPassword) return { error: '请填写旧密码和新密码' };
  if (newPassword.length < 4) return { error: '新密码最少4位' };

  const row = db.prepare('SELECT hash FROM users WHERE username = ?').get(username) as { hash: string } | undefined;
  if (!row) return { error: '用户不存在' };

  if (!row.hash.includes(':')) {
    const oldHash = crypto.createHash('sha256').update(oldPassword).digest('hex');
    if (row.hash !== oldHash) return { error: '旧密码错误' };
  } else {
    if (!verifyPassword(oldPassword, row.hash)) return { error: '旧密码错误' };
  }

  db.prepare('UPDATE users SET hash = ? WHERE username = ?').run(hashPassword(newPassword), username);
  return {};
}

function generateToken(username: string): string {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO tokens (token, username, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(token, username, Date.now(), Date.now() + config.tokenTTL);
  return token;
}

export function getUserByToken(token: string): string | null {
  const row = db.prepare('SELECT username FROM tokens WHERE token = ? AND expires_at > ?').get(token, Date.now()) as { username: string } | undefined;
  return row ? row.username : null;
}

export function getAuthStatus(): { hasUsers: boolean } {
  const cnt = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
  return { hasUsers: cnt > 0 };
}

// Create default admin if no users
export function ensureDefaultAdmin(): void {
  const cnt = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
  if (cnt === 0) {
    db.prepare('INSERT INTO users (username, hash, created_at) VALUES (?, ?, ?)')
      .run('admin', hashPassword('123456'), Date.now());
    console.log('已创建默认管理员: admin / 123456');
  }
}
