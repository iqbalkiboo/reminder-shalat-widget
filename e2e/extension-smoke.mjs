// E2E smoke ekstensi Chrome unpacked (Playwright, MV3, headless channel chromium).
// Prasyarat: `pnpm build:chrome` lalu sediakan paket playwright:
//   PLAYWRIGHT_PATH=<path ke node_modules/playwright> pnpm test:e2e:extension
// Atau instal playwright sebagai devDependency (require('playwright') ditemukan).
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXT = join(root, 'dist/chrome-unpacked');
if (!existsSync(join(EXT, 'manifest.json'))) {
  console.error('E2E gagal: dist/chrome-unpacked belum dibangun. Jalankan pnpm build:chrome.');
  process.exit(1);
}

let chromium;
try {
  const require = createRequire(import.meta.url);
  ({ chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'));
} catch (e) {
  console.error('E2E gagal: paket playwright tidak ditemukan. Set PLAYWRIGHT_PATH ke folder node_modules/playwright.');
  console.error(String(e));
  process.exit(1);
}

const shotsDir = process.env.E2E_OUT || '';
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'pengingat-ext-e2e-'));
const logs = [];
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    console.log(`  ✓ ${msg}`);
  } else {
    console.error(`  ✗ ${msg}`);
    failed++;
  }
}

function hook(page, name) {
  page.on('console', (m) => {
    if (m.type() === 'error') logs.push(`[${name}] console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => logs.push(`[${name}] pageerror: ${e.message}`));
}

const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 420, height: 760 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});

try {
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(sw.url()).host;
  console.log(`EXT_ID = ${extId}`);

  // 1) Popup: onboarding → pilih Jakarta → jadwal + hadits.
  const popup = await context.newPage();
  hook(popup, 'popup');
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.locator('input[type="search"]').fill('Jakarta');
  await popup.waitForTimeout(200);
  const cityBtn = popup.locator('ul li button').first();
  assert((await cityBtn.innerText()).includes('Jakarta'), 'onboarding menampilkan kota Jakarta');
  await cityBtn.click();
  await popup.waitForTimeout(1500);
  const popupText = await popup.locator('body').innerText();
  assert(/Subuh|Dzuhur|Ashar|Maghrib|Isya/.test(popupText), 'popup menampilkan jadwal shalat');
  assert(popupText.includes('Jakarta'), 'popup menampilkan nama lokasi');
  assert(!popupText.includes('undefined'), 'popup tidak memuat teks "undefined"');
  assert(!/no\.\s+·/.test(popupText), 'sumber hadits tanpa nomor tidak menampilkan "no. ·"');
  if (shotsDir) await popup.screenshot({ path: join(shotsDir, '01-popup.png') });

  // 2) Switch cepat audio di popup mengubah settings.v1 & memicu rebuild.
  // settings.v1 belum tentu tersimpan sebelum toggle (popup memakai default saat kosong).
  const before = await sw.evaluate(async () => (await chrome.storage.local.get('settings.v1'))['settings.v1']);
  const beforeEnabled = before?.audioEnabled ?? true; // default DEFAULT_SETTINGS.audioEnabled
  await popup.getByRole('button', { name: /Adzan/ }).click();
  await popup.waitForTimeout(700);
  const after = await sw.evaluate(async () => (await chrome.storage.local.get('settings.v1'))['settings.v1']);
  assert(after && after.audioEnabled !== beforeEnabled, 'toggle cepat audio mengubah settings.v1');

  // 3) Storage tidak memuat data sensitif di luar lokal; kunci sesuai rencana.
  const keys = await sw.evaluate(async () => Object.keys(await chrome.storage.local.get(null)));
  assert(keys.includes('location.v1'), 'storage berisi location.v1');
  assert(keys.includes('schedule.v1'), 'storage berisi schedule.v1');

  // 4) Options: bagian baru (koreksi, IMSAK, diagnosis, tes notifikasi) ada.
  const opt = await context.newPage();
  hook(opt, 'options');
  await opt.setViewportSize({ width: 760, height: 1000 });
  await opt.goto(`chrome-extension://${extId}/options.html`);
  await opt.waitForTimeout(700);
  const optText = await opt.locator('body').innerText();
  assert(optText.includes('Perhitungan') || /Perhitungan/i.test(optText), 'options memuat bagian Perhitungan');
  assert(optText.includes('Imsak'), 'options memuat pengaturan Imsak');
  assert(optText.includes('Koreksi menit'), 'options memuat koreksi menit per waktu');
  assert(optText.includes('Batas toleransi'), 'options memuat batas toleransi');
  assert(optText.includes('Tes notifikasi'), 'options memuat tes notifikasi');
  assert(optText.includes('Diagnostik') || /Diagnostik/i.test(optText), 'options menampilkan diagnostik');
  if (shotsDir) await opt.screenshot({ path: join(shotsDir, '02-options.png'), fullPage: true });

  // 5) Reminder: event dari cache jadwal → halaman pengingat + hadits.
  const schedule = await sw.evaluate(async () => (await chrome.storage.local.get('schedule.v1'))['schedule.v1'] ?? null);
  const firstObligatory = schedule?.events?.find((e) => e.kind === 'obligatory');
  assert(!!firstObligatory, 'cache jadwal berisi event wajib');
  if (firstObligatory) {
    const rem = await context.newPage();
    hook(rem, 'reminder');
    await rem.goto(`chrome-extension://${extId}/reminder.html?event=${encodeURIComponent(firstObligatory.id)}`);
    await rem.waitForTimeout(700);
    const remText = await rem.locator('body').innerText();
    assert(remText.includes('Hadits pengingat'), 'halaman pengingat menampilkan "Hadits pengingat"');
    assert(remText.includes('Putar adzan'), 'halaman pengingat punya tombol putar adzan');
    assert(!remText.includes('undefined'), 'halaman pengingat tidak memuat teks "undefined"');
    if (shotsDir) await rem.screenshot({ path: join(shotsDir, '03-reminder.png'), fullPage: true });
  }

  // 6) Event tidak dikenal → tampilan "Shalat terlewat".
  const missed = await context.newPage();
  hook(missed, 'missed');
  await missed.goto(`chrome-extension://${extId}/reminder.html?event=tidak-ada`);
  await missed.waitForTimeout(400);
  assert((await missed.locator('body').innerText()).includes('Shalat terlewat'), 'event hilang menampilkan "Shalat terlewat"');

  // 7) Tidak ada error konsol/pageerror.
  assert(logs.length === 0, 'tidak ada console.error/pageerror');
  if (logs.length > 0) for (const l of logs) console.error(`    ${l}`);
} catch (e) {
  console.error('E2E ekstensi error:', e);
  failed++;
} finally {
  await context.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}

if (failed > 0) {
  console.error(`E2E ekstensi GAGAL (${failed} pemeriksaan).`);
  process.exit(1);
}
console.log('E2E ekstensi lulus semua.');
