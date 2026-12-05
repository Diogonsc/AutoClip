#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const checks = [];
async function http(name, url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: 'follow' });
    checks.push({ name, ok: response.ok, detail: `HTTP ${response.status}` });
  } catch { checks.push({ name, ok: false, detail: 'indisponível ou tempo esgotado' }); }
}
await Promise.all([
  http('site', 'https://autoclipe.vercel.app/'),
  http('worker', process.env.AUTOCLIP_WORKER_READY_URL || 'http://127.0.0.1:19781/ready'),
]);
for (const name of ['autoclip-production-video-worker-1', 'autoclip-production-video-validator-1']) {
  try {
    const status = execFileSync('docker', ['inspect', '--format', '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}', name], { timeout: 10000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    checks.push({ name, ok: status === 'healthy', detail: status });
  } catch { checks.push({ name, ok: false, detail: 'não foi possível consultar o container' }); }
}
try {
  const root = process.env.AUTOCLIP_BACKUP_DIR || join(homedir(), '.local/share/autoclip-backups');
  const entries = (await readdir(root)).filter((name) => /^\d{8}T\d{6}Z-/.test(name)).sort();
  const newest = entries.at(-1);
  if (!newest) throw new Error('no backups');
  const marker = await stat(join(root, newest, 'SHA256SUMS'));
  const ageHours = (Date.now() - marker.mtimeMs) / 3600000;
  checks.push({ name: 'backup_local', ok: ageHours >= 0 && ageHours <= 48, detail: `última cópia há ${Math.floor(ageHours)} h` });
} catch { checks.push({ name: 'backup_local', ok: false, detail: 'cópia concluída não encontrada' }); }
const report = { checkedAt: new Date().toISOString(), ok: checks.every((check) => check.ok), checks };
console.log(JSON.stringify(report));
if (!report.ok) {
  try { execFileSync('notify-send', ['AutoClipe: atenção', checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`).join('\n')], { timeout: 5000, stdio: 'ignore' }); } catch { /* journal remains available */ }
  process.exitCode = 1;
}
