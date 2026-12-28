// Pemeriksaan privasi (§10): tidak boleh ada permintaan jaringan yang keluar dari
// perangkat di kode sumber web/ekstensi. Konten (kota/hadits/sunnah) tertanam di bundle.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const targets = [
  join(root, 'entrypoints'),
  join(root, 'lib'),
  join(root, 'packages/core/src'),
  join(root, 'packages/content/src'),
];

const textExt = new Set(['.ts', '.tsx', '.js', '.mjs', '.html']);
const patterns = [
  [/\bfetch\s*\(/, 'fetch('],
  [/XMLHttpRequest/, 'XMLHttpRequest'],
  [/sendBeacon/, 'sendBeacon'],
  [/WebSocket\s*\(/, 'WebSocket'],
  [/https?:\/\/(?!github\.com|developer\.mozilla\.org|schemas\.microsoft\.com|www\.w3\.org)/, 'URL http(s) eksternal'],
];

const errors = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { walk(p); continue; }
    if (!textExt.has(extname(name))) continue;
    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (line.trimStart().startsWith('//') || line.trimStart().startsWith('*')) return;
      for (const [re, label] of patterns) {
        if (re.test(line)) {
          errors.push(`${p.slice(root.length + 1)}:${i + 1}: ${label} → ${line.trim().slice(0, 90)}`);
        }
      }
    });
  }
}

for (const t of targets) {
  if (existsSync(t)) walk(t);
}

if (errors.length > 0) {
  console.error('check-privacy GAGAL — kemungkinan permintaan jaringan keluar ditemukan:');
  for (const e of errors) console.error(`  - ${e}`);
  console.error('Jika memang perlu (mis. tautan resmi), tambahkan allowlist eksplisit di skrip ini.');
  process.exit(1);
}
console.log('check-privacy lulus: tidak ada permintaan jaringan di kode sumber.');