# Kebijakan Privasi — Pengingat Shalat

Terakhir diperbarui: 28 Desember 2026.

## Prinsip

Pengingat Shalat **tidak memiliki server** dan **tidak mengumpulkan data pribadi**.
Semua pemrosesan terjadi di perangkat pengguna.

## Data yang diproses

| Data | Sumber | Penyimpanan | Dikirim ke mana pun? |
|---|---|---|---|
| Lokasi (koordinat, nama kota, zona waktu) | GPS (opsional, atas permintaan pengguna) atau pilihan kota | localStorage (web), `chrome.storage.local` (ekstensi), `%APPDATA%\PengingatShalat\settings.json` (desktop) | Tidak |
| Pengaturan (metode hisab, koreksi menit, volume, notifikasi, toleransi) | Pengguna | Sama seperti di atas | Tidak |
| Riwayat hadits pengingat (ID terakhir) | Otomatis, agar hadits tidak berulang | Sama seperti di atas | Tidak |
| Checklist amalan sunnah harian | Pengguna (web) | localStorage | Tidak |

Tidak ada analitik, telemetri, iklan, atau cookie pelacakan.

## Permintaan jaringan

Aplikasi tidak melakukan permintaan jaringan apa pun setelah diunduh:

- Konten kota, hadits, dan sunnah **tertanam** di dalam bundle (lihat `packages/content`).
- Jadwal dihitung lokal dengan pustaka `adhan` (web/ekstensi) atau `prayer-times-calculator` (desktop).
- Audio adzan dilayani dari aset lokal; pada web di-cache oleh Service Worker agar tersedia offline.

Pemeriksaan otomatis: `pnpm check:privacy` (CI menjalankan skrip ini).

## Izin ekstensi (Chrome/Edge, MV3)

| Izin | Alasan |
|---|---|
| `storage` | Menyimpan lokasi & pengaturan secara lokal |
| `alarms` | Menjadwalkan alarm satu kali per waktu shalat |
| `notifications` | Notifikasi saat waktu shalat/pre-reminder tiba |
| `offscreen` | Memutar audio adzan saat popup tertutup |
| `geolocation` | Opsional — hanya saat pengguna menekan "gunakan lokasi saat ini" |

Ekstensi **tidak** meminta izin `tabs`, host permission, `<all_urls>`, atau
menyuntikkan konten ke situs lain. Diverifikasi otomatis oleh
`pnpm verify:extension:chrome`.

## Penghapusan data

- **Web**: hapus data situs lewat pengaturan browser (localStorage).
- **Ekstensi**: hapus ekstensi, atau hapus data ekstensi di `chrome://extensions`.
- **Desktop**: hapus folder `%APPDATA%\PengingatShalat`.

## Konten keagamaan

Jadwal adalah hasil hisab dan dapat berbeda 1–2 menit dari jadwal resmi; utamakan
jadwal Kemenag setempat. Hadits ditampilkan dengan sumber dan derajat; status
`approved` diberikan setelah peninjauan (lihat `docs/content-governance.md`).