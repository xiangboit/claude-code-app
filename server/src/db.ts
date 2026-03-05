import Database, { Database as DatabaseType } from 'better-sqlite3';
import { config } from './config';

export const db: DatabaseType = new Database(config.dbPath);
db.pragma('journal_mode = WAL');

// Users
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )
`);

// Tokens
db.exec(`
  CREATE TABLE IF NOT EXISTS tokens (
    token TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )
`);

// Session records (persist across restarts for resume)
db.exec(`
  CREATE TABLE IF NOT EXISTS session_records (
    session_id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    owner TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active'
  )
`);

// Project usage stats
db.exec(`
  CREATE TABLE IF NOT EXISTS project_stats (
    project_id TEXT PRIMARY KEY,
    use_count INTEGER NOT NULL DEFAULT 0,
    last_used_at INTEGER NOT NULL DEFAULT 0
  )
`);

// Message history
db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    state TEXT DEFAULT 'done',
    created_at INTEGER NOT NULL
  )
`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, created_at)`);

// Push devices
db.exec(`
  CREATE TABLE IF NOT EXISTS devices (
    device_id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    fcm_token TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )
`);

// Cleanup expired tokens on start
db.prepare('DELETE FROM tokens WHERE expires_at < ?').run(Date.now());

// Mark stale sessions from previous run
db.prepare("UPDATE session_records SET status = 'stale' WHERE status = 'active'").run();

export default db;
