# Pengingat Shalat — Desktop Widget (GPUI)

Widget jadwal shalat desktop untuk Windows, ditulis native dalam Rust memakai
[GPUI](https://github.com/zed-industries/gpui) (tanpa WebView/React): jendela mengambang
dengan jadwal hari ini, hitung mundur, notifikasi sistem, audio adzan, dan toast hadits.

Dipisah dari monorepo asal `pengingat-shalat`; logika hisab di-port dari `packages/core`
(TypeScript) dan data kota/hadits (`packages/content`) disalin ke folder `data/` dan
di-embed saat kompilasi.

## Fitur

- Jendela biasa dengan title bar native (minimize/maximize/close), tidak always-on-top
- Jadwal hari ini: Imsak, Subuh, Terbit, Dhuha, Dzuhur, Ashar, Maghrib, Isya, Tahajud, Witir
- Hitung mundur ke waktu shalat berikutnya (update tiap detik)
- Notifikasi sistem + audio adzan (audio MP3 yang sama dengan ekstensi)
- Pemilih kota (24 kota, data `data/cities.json` di-embed saat kompilasi)
- Setelan & kota tersimpan di `%APPDATA%\PengingatShalat\settings.json`

## Prasyarat build (Windows)

- Rust — versi di-pin lewat `rust-toolchain.toml` (1.100.0, wajib untuk `gpui_scheduler`)
- Toolchain MinGW UCRT (`BrechtSanders.WinLibs.POSIX.UCRT` via winget), dipakai linker
- Shader D3D11 precompiled GPUI — arahkan `GPUI_SHADERS_DIR` ke folder berisi `.cso`

## Build

```bash
node scripts/build-desktop.mjs         # build release (cargo build --release)
node scripts/build-desktop.mjs --dev   # cargo check saja
```

Override env: `MINGW_BIN` (folder bin MinGW) dan `GPUI_SHADERS_DIR` (folder shader .cso).

## Dokumentasi

- `IMPLEMENTATION_PLAN.md` — rencana implementasi lengkap
- `docs/` — tata kelola konten, lisensi aset, kebijakan privasi, status
