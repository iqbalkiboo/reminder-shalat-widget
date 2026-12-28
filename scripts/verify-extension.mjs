// Verifikasi artefak chrome-unpacked (§7.9, §10): manifest di root, MV3, SW, aset,
// tanpa URL dev server, izin minimum, tanpa content script/host permission.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'dist/chrome-unpacked');
const errors = [];

const manifestPath = join(dir, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error('Verifikasi ekstensi gagal:\n  - manifest.json tidak ada di root folder');
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

if (manifest.manifest_version !== 3) errors.push('manifest_version harus 3');
if (!manifest.background?.service_worker) errors.push('service worker tidak terdaftar');

const requiredFiles = [
  'popup.html', 'options.html', 'reminder.html', 'offscreen.html',
  'assets/audio/adzan-reguler.mp3', 'assets/audio/adzan-subuh.mp3',
  'icons/icon-128.png', 'icons/icon-48.png', 'icons/icon-16.png',
];
for (const f of requiredFiles) {
  if (!existsSync(join(dir, f))) errors.push(`aset hilang: ${f}`);
}

// Tidak boleh ada URL dev server di bundle teks.
const textExt = new Set(['.js', '.html', '.json', '.css']);
function walk(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!textExt.has(extname(name))) continue;
    const content = readFileSync(p, 'utf8');
    if (content.includes('localhost:') || content.includes('127.0.0.1:')) {
      errors.push(`${p.slice(dir.length + 1)} mengandung URL dev server`);
    }
  }
}
if (existsSync(dir)) walk(dir);

// Permission sesuai kebijakan minimum (§10): tanpa tabs, tanpa host permission.
const perms = manifest.permissions ?? [];
const allowed = new Set(['storage', 'alarms', 'notifications', 'offscreen', 'geolocation']);
for (const p of perms) {
  if (!allowed.has(p)) errors.push(`permission di luar kebijakan minimum: ${p}`);
}
if (manifest.host_permissions?.length) {
  errors.push(`host_permissions tidak boleh ada: ${manifest.host_permissions.join(', ')}`);
}
if (manifest.optional_host_permissions?.length) {
  errors.push('optional_host_permissions tidak boleh ada');
}
if (manifest.content_scripts?.length) {
  errors.push('content_scripts tidak boleh ada (toast tidak disuntikkan ke situs lain)');
}
if (JSON.stringify(manifest).includes('<all_urls>')) {
  errors.push('<all_urls> tidak boleh ada di manifest');
}
if (existsSync(join(dir, 'content-scripts'))) {
  errors.push('folder content-scripts tidak boleh ada');
}

if (errors.length > 0) {
  console.error('Verifikasi ekstensi gagal:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('Verifikasi chrome-unpacked lulus: manifest MV3, SW ada, aset lengkap, izin minimum, tanpa host permission.');
