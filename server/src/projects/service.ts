import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { db } from '../db';
import { config } from '../config';

interface Project {
  id: string;
  name: string;
  path: string;
  use_count: number;
  last_used_at: number;
  active_sessions: number;
}

let projectsCache: Project[] | null = null;
let projectsCacheTime = 0;
const CACHE_TTL = 5000;

export function invalidateCache(): void {
  projectsCache = null;
  projectsCacheTime = 0;
}

// Watch for project directory changes
try {
  fs.watch(config.projectsDir, { persistent: false }, invalidateCache);
} catch {}

export function scanProjects(activeSessions?: Map<string, number>): Project[] {
  const now = Date.now();
  if (projectsCache && now - projectsCacheTime < CACHE_TTL) return projectsCache;

  try {
    const entries = fs.readdirSync(config.projectsDir, { withFileTypes: true });
    const statsRows = db.prepare('SELECT project_id, use_count, last_used_at FROM project_stats').all() as {
      project_id: string; use_count: number; last_used_at: number;
    }[];
    const statsMap: Record<string, typeof statsRows[0]> = {};
    for (const row of statsRows) statsMap[row.project_id] = row;

    const projects: Project[] = entries
      .filter(d => d.isDirectory() && !d.name.startsWith('.'))
      .map(d => ({
        id: d.name,
        name: d.name,
        path: path.join(config.projectsDir, d.name),
        use_count: statsMap[d.name]?.use_count || 0,
        last_used_at: statsMap[d.name]?.last_used_at || 0,
        active_sessions: activeSessions?.get(d.name) || 0,
      }));

    projects.sort((a, b) => {
      if (b.use_count !== a.use_count) return b.use_count - a.use_count;
      return a.name.localeCompare(b.name);
    });

    projectsCache = projects;
    projectsCacheTime = now;
    return projects;
  } catch {
    return [];
  }
}

export function updateUsage(projectId: string): void {
  const now = Date.now();
  db.prepare(`
    INSERT INTO project_stats (project_id, use_count, last_used_at) VALUES (?, 1, ?)
    ON CONFLICT(project_id) DO UPDATE SET use_count = use_count + 1, last_used_at = ?
  `).run(projectId, now, now);
}

const GIT_URL_RE = /^(https?:\/\/|git@|ssh:\/\/).+/;

export function cloneRepo(url: string): Promise<{ success: boolean; output?: string; error?: string }> {
  if (!url || !GIT_URL_RE.test(url)) {
    return Promise.resolve({ success: false, error: '无效的 git 地址' });
  }
  return new Promise((resolve) => {
    execFile('git', ['clone', url], { cwd: config.projectsDir, timeout: 120000 }, (err, stdout, stderr) => {
      if (err) {
        resolve({ success: false, error: stderr || err.message });
      } else {
        invalidateCache();
        resolve({ success: true, output: stderr || stdout });
      }
    });
  });
}
