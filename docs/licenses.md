# Lisensi & Atribusi Aset

## Status

| Aset | Lokasi | Status lisensi |
|---|---|---|
| Audio adzan `adzan-reguler.mp3`, `adzan-subuh.mp3` | `apps/extension/public/assets/audio/`, `apps/web/public/assets/audio/`, `apps/desktop/assets/audio/` | **BELUM TERCATAT** — berkas MP3 (1,4 MB & 3,0 MB) ditambahkan 23 Des 2026 tanpa catatan sumber. **Wajib diverifikasi lisensinya sebelum rilis publik** (rekaman Masjidil Haram umumnya berhak-cipta). Ganti dengan rekaman berlisensi bebas/izin resmi. |
| Data kota (24 kota, koordinat, zona) | `packages/content/data/cities.json` | Data fakta (koordinat) — bukan subjek hak cipta. Sumber: kompilasi manual. |
| Hadits (teks Arab + terjemahan Indonesia) | `packages/content/data/hadiths.json` | Teks Arab: domain publik. Terjemahan Indonesia: ditulis ulang (parafrasa) oleh tim, bukan salinan verbatim penerbit. Rujukan penyusunan: artikel Mozaik Inilah. |
| Sunnah | `packages/content/data/sunnah.json` | Ditulis sendiri; status draft. |
| Ikon produk | `apps/*/public/icons`, `apps/web/public/icon.svg` | Dibuat oleh skrip `scripts/make-icons.mjs` (milik proyek). |
| Font | — | Menggunakan font sistem; tidak ada font pihak ketiga. |
| Pustaka (pnpm/cargo) | `pnpm-lock.yaml`, `apps/desktop/Cargo.lock` | Lisensi masing-masing paket (MIT/Apache-2.0/BSD dkk.); audit `pnpm licenses list` sebelum rilis. |

## Tindakan pra-rilis

1. Verifikasi/ganti lisensi audio adzan (blokir rilis).
2. Jalankan audit lisensi dependensi dan salin hasilnya ke berkas `THIRD-PARTY-LICENSES`.
3. Tambahkan berkas `LICENSE` proyek (belum diputuskan; kandidat: MIT).