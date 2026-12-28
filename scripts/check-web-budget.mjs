// Pemeriksaan budget bundle web (§7.10): JS awal + CSS ≤ 250 KB gzip.
// Jalankan setelah `pnpm build:web`.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const BUDGET_KB = 250;

if (!existsSync(join(dist, 'index.html'))) {
  console.error('check-web-budget gagal: dist belum dibangun. Jalankan pnpm build.');
  process.exit(1);
}

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const refs = new Set();
for (const m of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) refs.add(m[1]);

let total = 0;
const rows = [];
for (const ref of refs) {
  const file = join(dist, ref.replace(/^\//, ''));
  if (!existsSync(file)) {
    console.error(`check-web-budget gagal: aset dirujuk index.html tidak ada: ${ref}`);
    process.exit(1);
  }
  const gz = gzipSync(readFileSync(file)).length;
  total += gz;
  rows.push({ ref, gz });
}

// Semua JS hasil build ikut dihitung (entry + chunk yang mungkin diimpan dinamis).
const assetsDir = join(dist, 'assets');
if (existsSync(assetsDir)) {
  for (const name of readdirSync(assetsDir)) {
    if (!name.endsWith('.js')) continue;
    const ref = `/assets/${name}`;
    if (refs.has(ref)) continue;
    const gz = gzipSync(readFileSync(join(assetsDir, name))).length;
    total += gz;
    rows.push({ ref, gz });
  }
}

rows.sort((a, b) => b.gz - a.gz);
for (const r of rows) {
  console.log(`  ${(r.gz / 1024).toFixed(1).padStart(7)} KB gzip  ${r.ref}`);
}
const kb = total / 1024;
console.log(`Total: ${kb.toFixed(1)} KB gzip (budget ${BUDGET_KB} KB)`);
if (kb > BUDGET_KB) {
  console.error(`check-web-budget GAGAL: ${kb.toFixed(1)} KB > ${BUDGET_KB} KB`);
  process.exit(1);
}
console.log('check-web-budget lulus.');