import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  projectsDir: process.env.PROJECTS_DIR || path.join(os.homedir(), 'projects'),
  dbPath: process.env.DB_PATH || path.join(process.cwd(), 'app.db'),
  tokenTTL: 7 * 24 * 60 * 60 * 1000, // 7 days
  bufferMax: 200_000,
  idleTimeout: 30 * 60 * 1000, // 30 minutes
  maxSessionsPerUser: 5,
  maxSessionsGlobal: 10,
  claudePath: (() => {
    try {
      return execFileSync('which', ['claude'], { encoding: 'utf8' }).trim();
    } catch {
      return '/opt/homebrew/bin/claude';
    }
  })(),
};
