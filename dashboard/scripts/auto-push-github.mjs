import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

function resolveGitBinary() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop/app-3.7.2/resources/app/git/cmd/git.exe'),
    'C:/Program Files/Git/cmd/git.exe',
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  // Search any GitHubDesktop app-* folder dynamically
  const ghRoot = path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop');
  if (fs.existsSync(ghRoot)) {
    for (const entry of fs.readdirSync(ghRoot)) {
      if (entry.startsWith('app-')) {
        const bin = path.join(ghRoot, entry, 'resources/app/git/cmd/git.exe');
        if (fs.existsSync(bin)) return bin;
      }
    }
  }
  return 'git';
}

const GIT_BIN = resolveGitBinary();
const IGNORE_SEGMENTS = ['.git', 'node_modules', '.whisper-cache', 'dashboard\\dist', 'dashboard/dist'];

function runGit(args) {
  return execFileSync(GIT_BIN, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

let syncing = false;
let timer = null;

function syncToGitHub(reason = 'change detected') {
  if (syncing) return;
  syncing = true;
  try {
    const status = runGit(['status', '--porcelain']);
    if (!status) {
      syncing = false;
      return;
    }

    console.log(`[auto-push] (${reason}) Staging changes...`);
    runGit(['add', '-A']);

    const staged = runGit(['status', '--porcelain']);
    if (!staged) {
      syncing = false;
      return;
    }

    const changedFiles = staged
      .split(/\r?\n/)
      .slice(0, 4)
      .map((l) => l.slice(3).trim())
      .join(', ');
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const msg = `auto: sync ${changedFiles}${staged.split(/\r?\n/).length > 4 ? ' (+more)' : ''} [${ts}]`;

    runGit(['commit', '-m', msg]);
    try {
      runGit(['push', 'origin', 'main']);
    } catch {
      runGit(['pull', '--rebase', 'origin', 'main']);
      runGit(['push', 'origin', 'main']);
    }
    console.log(`[auto-push] Pushed to origin/main: ${msg}`);
  } catch (err) {
    const stderr = err && typeof err === 'object' && 'stderr' in err ? String(err.stderr) : String(err);
    console.error('[auto-push] Sync error:', stderr || err);
  } finally {
    syncing = false;
  }
}

function scheduleSync(filePath = '') {
  const norm = String(filePath);
  if (IGNORE_SEGMENTS.some((seg) => norm.includes(seg))) return;
  if (norm.endsWith('.log') || norm.endsWith('.tmp')) return;

  if (timer) clearTimeout(timer);
  timer = setTimeout(() => syncToGitHub(norm || 'fs-watch'), 4000);
}

console.log(`[auto-push] Watching ${REPO_ROOT} using ${GIT_BIN}`);
syncToGitHub('startup');

try {
  fs.watch(REPO_ROOT, { recursive: true }, (_event, filename) => {
    scheduleSync(filename || '');
  });
} catch (err) {
  console.warn('[auto-push] Recursive fs.watch fallback to interval polling:', err);
}

// Safety poll every 15 seconds in case fs.watch misses an atomic save
setInterval(() => syncToGitHub('periodic-poll'), 15000);
