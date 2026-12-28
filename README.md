# Pengingat Shalat — Ekstensi Browser (Chrome/Edge, MV3)

Ekstensi browser Manifest V3: popup ringkas, alarm latar belakang, notifikasi sistem, dan
pemutar audio adzan rekaman Masjidil Haram. "Pendamping" browser — tanpa content script dan
tanpa host permission; izin minimum: storage, alarms, notifications, offscreen, geolocation.

Dipisah dari monorepo asal `pengingat-shalat`; paket bersama `packages/core` (hisab jadwal,
preset Kemenag) dan `packages/content` (data kota/hadits/sunnah) disalin ke repo ini agar
standalone.

## Develop

```bash
pnpm install
pnpm dev              # wxt dev (muat .output/chrome-mv3-dev di chrome://extensions)
pnpm build:chrome     # build + salin ke dist/chrome-unpacked/
pnpm verify:chrome    # verifikasi artefak (manifest MV3, izin minimum, aset lengkap)
pnpm package:chrome   # zip store: dist/pengingat-shalat-chrome-<versi>.zip
```

Load unpacked: arahkan `chrome://extensions/` ke folder `dist/chrome-unpacked/`.

## Kualitas

```bash
pnpm typecheck
pnpm check:privacy          # tanpa permintaan jaringan di kode sumber
pnpm test:e2e:extension     # smoke E2E headless (butuh playwright, PLAYWRIGHT_PATH opsional)
```

## Dokumentasi

- `IMPLEMENTATION_PLAN.md` — rencana implementasi lengkap
- `docs/` — tata kelola konten, lisensi aset, kebijakan privasi, store listing
