# Status Implementasi & Deviasi terhadap Rencana

Diperbarui: 28 Desember 2026. Dokumen ini memetakan `IMPLEMENTATION_PLAN.md`
terhadap kondisi kode aktual, termasuk deviasi yang disengaja.

## Ringkasan milestone

| Milestone | Status | Catatan |
|---|---|---|
| M0 — Scaffold monorepo | ✅ Selesai | pnpm workspace; `packages/core`, `packages/content`, `apps/web`, `apps/extension`, `apps/desktop` |
| M1 — Inti bersama | ✅ Selesai | hisab `adhan` preset Kemenag; 20 unit test core + 4 content; validasi Zod konten |
| M2 — Web MVP | ✅ Selesai (MVP) | onboarding 3 langkah, home + hitung mundur + hadits hari ini, halaman pengingat `/pengingat`, toast shalat→hadits, sunnah checklist, perpustakaan hadits, pengaturan lengkap, halaman privasi, PWA offline (audio CacheFirst) |
| M3 — Ekstensi MVP | ✅ Selesai (MVP) | popup ringkas + toggle cepat, notifikasi + tombol aksi, offscreen audio, options lengkap, reminder page, ringkasan shalat terlewat; E2E Playwright di `e2e/` |
| M4 — Widget desktop | ⚠️ Selesai dengan deviasi | **GPUI, bukan Tauri 2** (keputusan pengguna). Build Windows OK; runtime belum terverifikasi di lingkungan ini |
| M5 — Hardening | 🔶 Sebagian | CI, budget check, privacy check, E2E, docs ada; Testing Library/a11y audit/benchmark belum |

## Deviasi disengaja dari rencana

1. **Desktop = GPUI (Rust native), bukan Tauri 2.**
   Alasan: keputusan pengguna (23 Des 2026); widget murni Rust tanpa WebView.
   Konsekuensi: macOS belum didukung; belum ada tray/autostart/settings UI penuh/panel hadits-sunnah;
   `IMPLEMENTATION_PLAN.md` masih menyebut Tauri di beberapa bagian.
2. **Konversi zona waktu via `Intl.DateTimeFormat`**, tanpa `date-fns-tz`/`tz-lookup`
   (Indonesia tanpa DST; lebih hemat bundle).
3. **Zod hanya di `packages/content` (gate CI) + `packages/core/src/schema.ts`**
   untuk validasi input pengaturan/lokasi dari storage. `packages/core` tetap
   nyaris tanpa dependensi (hanya `adhan` + `zod`).
4. **`packages/ui` dan `packages/assets` tidak dibuat** — UI ditulis per aplikasi
   (Tailwind di web, CSS tulis-ekstensi), aset audio disalin per aplikasi.
5. **Dataset kota 24 kota** (bukan seluruh kabupaten/kota) — MVP; perluasan terbuka.
6. **Hadits: 29 item approved** dari rujukan Mozaik Inilah; artikel #29 dikecualikan
   (atribusi tidak akurat). `reviewedBy` masih "Tim Pengembang" — **belum ada
   peninjau ahli manusia** (blokir rilis). Sunnah 10 item masih `draft`.
7. **Alarm penjaga periodik `sync` (15 menit)** di ekstensi — bukan alarm event;
   menjamin alarm tidak hilang. Alarm event tetap one-shot (§7.3).
8. **Audio adzan**: MP3 tanpa catatan lisensi — blokir rilis (lihat `docs/licenses.md`).

## Yang belum selesai (gap jujur)

### Konten
- [ ] Peninjauan ahli (ustadz) nyata untuk 29 hadits (ganti `reviewedBy`).
- [ ] Hadits bukti + approval untuk sunnah (target DoD: 9–12 sunnah approved).
- [ ] Dataset kota seluruh Indonesia; pembandingan vs jadwal resmi Kemenag (§7.2).

### Desktop (GPUI)
- [ ] Verifikasi runtime di Windows nyata (widget, notifikasi, audio, pre-reminder).
- [ ] Panel hadits & sunnah di widget; setelan lengkap (metode, koreksi, volume,
      pre-reminder, toleransi); tray/autostart; onboarding; macOS.
- [ ] CI build desktop (butuh MinGW UCRT + `GPUI_SHADERS_DIR` precompiled).

### Web
- [ ] Tes komponen (Vitest + Testing Library) — belum ada.
- [ ] Audit aksesibilitas (kontras, layar, keyboard) — belum diformalkan.
- [ ] Ikon PWA PNG 192/512 (kini hanya SVG).
- [ ] Hosting/deploy + domain final.

### Ekstensi
- [ ] Tes integrasi unit untuk logika background (saat ini dicakup via E2E).
- [ ] Tautan "buka web" di popup (menunggu URL produksi).
- [ ] Lisensi audio (blokir rilis) + materi toko final (lihat `docs/store-listing.md`).

### Umum
- [ ] Penandatanganan kode (signing) rilis; CHANGELOG berformat; `LICENSE` proyek.
- [ ] Benchmark performa render widget (rencana §12).

## Perintah verifikasi

```bash
pnpm validate:content        # gate konten (Zod + aturan governance)
pnpm typecheck               # 4 paket TS
pnpm test                    # 24 unit test (core 20 + content 4)
pnpm build:web && node scripts/check-web-budget.mjs   # ≤250 KB gzip
node scripts/check-privacy.mjs                        # tanpa permintaan jaringan
pnpm build:extension:chrome && pnpm verify:extension:chrome
pnpm package:extension:chrome                         # zip siap load-unpacked/store
PLAYWRIGHT_PATH=<node_modules/playwright> pnpm test:e2e:extension
node scripts/build-desktop.mjs                        # widget Windows (GPUI)
```