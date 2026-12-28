# Pengingat Shalat — Web (PWA)

Website pengingat jadwal shalat untuk Indonesia: onboarding, jadwal shalat, hitung mundur,
panduan sunnah, koleksi hadits, dan pengaturan. PWA — konten (kota/hadits/sunnah) tertanam
di bundle, tanpa backend, lokasi tidak pernah dikirim ke server.

Dipisah dari monorepo asal `pengingat-shalat`; paket bersama `packages/core` (hisab jadwal,
preset Kemenag) dan `packages/content` (data kota/hadits/sunnah) disalin ke repo ini agar
standalone.

## Develop

```bash
pnpm install
pnpm dev          # vite dev server
pnpm build        # build produksi ke dist/
pnpm preview      # preview build
```

## Kualitas

```bash
pnpm typecheck
pnpm test                 # unit test packages/core & packages/content
pnpm validate:content     # validasi dataset konten
pnpm check:web:budget     # budget bundle ≤ 250 KB gzip (setelah build)
pnpm check:privacy        # tanpa permintaan jaringan di kode sumber
pnpm test:e2e:web         # smoke E2E (butuh playwright, PLAYWRIGHT_PATH opsional)
```

## Dokumentasi

- `IMPLEMENTATION_PLAN.md` — rencana implementasi lengkap
- `docs/` — tata kelola konten, lisensi aset, kebijakan privasi, status

---

> **Catatan repo:** repo GitHub `iqbalkiboo/reminder-shalat-widget` memuat tiga bagian produk
> dalam satu repo (dipecah dari monorepo asal):
> - branch `main` — **web** (PWA, isi repo ini)
> - branch `extension` — **ekstensi browser** (Chrome/Edge MV3)
> - branch `apps` — **widget desktop** (Rust/GPUI)
