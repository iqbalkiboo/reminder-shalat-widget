// E2E smoke web (Playwright): build → preview → onboarding → home → hadits → privasi.
// Prasyarat: `pnpm build:web` dan paket playwright (PLAYWRIGHT_PATH opsional).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('E2E web gagal: dist belum dibangun. Jalankan pnpm build.');
  process.exit(1);
}

let chromium;
try {
  const require = createRequire(import.meta.url);
  ({ chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'));
} catch (e) {
  console.error('E2E gagal: paket playwright tidak ditemukan. Set PLAYWRIGHT_PATH.');
  console.error(String(e));
  process.exit(1);
}

const PORT = 4183;
const logs = [];
let failed = 0;
function assert(cond, msg) {
  if (cond) console.log(`  ✓ ${msg}`);
  else { console.error(`  ✗ ${msg}`); failed++; }
}

const isWin = process.platform === 'win32';
const server = spawn(isWin ? 'cmd.exe' : 'npx', isWin
  ? ['/c', 'npx', 'vite', 'preview', '--port', String(PORT), '--strictPort']
  : ['vite', 'preview', '--port', String(PORT), '--strictPort'],
{ cwd: root, stdio: 'ignore', shell: false });

// Tunggu server siap (polling port), bukan sleep tetap.
async function waitServer(timeoutMs = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const res = await fetch(`http://localhost:${PORT}/`);
      if (res.ok) return;
    } catch { /* belum siap */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('vite preview tidak siap dalam 15 detik');
}
await waitServer();

const browser = await chromium.launch({ channel: 'chromium', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 420, height: 860 } });
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

  // 1) Belum ada lokasi → redirect ke onboarding.
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForURL('**/onboarding');
  assert(page.url().includes('/onboarding'), 'tanpa lokasi diarahkan ke /onboarding');
  assert((await page.locator('body').innerText()).includes('Selamat Datang'), 'onboarding langkah 1 tampil');

  // 2) Pilih kota Jakarta → konfirmasi → izin & tes → selesai.
  await page.locator('input[type="search"]').fill('Jakarta');
  await page.waitForTimeout(200);
  await page.locator('ul li button').first().click();
  await page.waitForTimeout(300);
  assert((await page.locator('body').innerText()).includes('Konfirmasi Lokasi'), 'langkah 2 konfirmasi tampil');
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.waitForTimeout(300);
  assert((await page.locator('body').innerText()).includes('Izin & Tes') ||
         (await page.locator('body').innerText()).includes('Izin'), 'langkah 3 izin & tes tampil');
  await page.getByRole('button', { name: /Selesai/ }).click();
  await page.waitForURL(`http://localhost:${PORT}/`);
  await page.waitForTimeout(500);
  const home = await page.locator('body').innerText();
  assert(home.includes('Shalat berikutnya') || home.includes('Jadwal hari ini'), 'home menampilkan jadwal');
  assert(home.includes('Hadits hari ini'), 'home menampilkan hadits hari ini');
  assert(home.includes('Jakarta'), 'home menampilkan lokasi');

  // 3) Halaman pengingat dari baris jadwal.
  await page.locator('a[href*="/pengingat?event="]').first().click();
  await page.waitForTimeout(500);
  assert(page.url().includes('/pengingat'), 'baris jadwal membuka /pengingat');
  assert((await page.locator('body').innerText()).includes('Hadits pengingat'), 'pengingat menampilkan hadits');

  // 4) Perpustakaan hadits & privasi.
  await page.goto(`http://localhost:${PORT}/hadits`);
  await page.waitForTimeout(400);
  const had = await page.locator('body').innerText();
  assert(had.includes('Perpustakaan Hadits'), 'halaman hadits tampil');
  assert(had.includes('Ditinjau:'), 'hadits menampilkan info peninjau');
  await page.goto(`http://localhost:${PORT}/privasi`);
  await page.waitForTimeout(400);
  assert((await page.locator('body').innerText()).includes('Kebijakan Privasi'), 'halaman privasi tampil');

  assert(logs.length === 0, 'tidak ada console.error/pageerror');
  if (logs.length > 0) for (const l of logs) console.error(`    ${l}`);
} catch (e) {
  console.error('E2E web error:', e);
  failed++;
} finally {
  await browser.close().catch(() => {});
  server.kill();
}

if (failed > 0) {
  console.error(`E2E web GAGAL (${failed} pemeriksaan).`);
  process.exit(1);
}
console.log('E2E web lulus semua.');