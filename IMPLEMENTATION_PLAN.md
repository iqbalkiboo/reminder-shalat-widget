# Rencana Implementasi: Pengingat Shalat Indonesia (Web + Ekstensi Browser + Widget Desktop)

> Status: Draft v2 · Tanggal: 23 Desember 2026
> Nama kerja: **Pengingat Shalat** · Domain contoh: `pengingatshalat.id` (belum final)
>
> **Catatan implementasi (28 Des 2026):** M0–M3 selesai; M4 dibangun dengan
> **GPUI (Rust native), bukan Tauri 2** (keputusan pengguna) sehingga beberapa
> bagian rencana §7.8/§13 yang menyebut Tauri/macOS/tray belum berlaku apa adanya.
> Pemetaan lengkap status & deviasi: **`docs/status.md`**; tata kelola konten:
> `docs/content-governance.md`; lisensi aset: `docs/licenses.md`.

Dokumen ini menjadi panduan eksekusi untuk membangun website pengingat shalat berbahasa Indonesia yang terhubung dengan ekstensi browser dan widget desktop Windows/macOS. Ketiga permukaan menangkap lokasi pengguna, menghitung jadwal shalat sesuai zona waktu Indonesia, menampilkan alarm dan suara adzan rekaman Masjidil Haram, menyajikan amalan sunnah, lalu menampilkan hadits pengingat setelah toast shalat.

---

## 1. Ringkasan Eksekutif

Produk terdiri dari tiga permukaan yang memakai satu inti bersama:

1. **Website (PWA)** — pengalaman lengkap: onboarding, jadwal shalat, hitung mundur, panduan sunnah, koleksi hadits, dan pengaturan.
2. **Ekstensi browser (Chrome/Edge, Manifest V3)** — popup ringkas, alarm latar belakang, notifikasi sistem, dan pemutar audio adzan. Ekstensi menjadi "pendamping" yang menempel di browser, bukan menggantikan website. Build lokalnya dapat langsung dimuat lewat `chrome://extensions/` dengan mode **Load unpacked**.
3. **Widget desktop (Windows & macOS)** — aplikasi ringan berbasis Tauri 2 yang menampilkan jadwal sebagai widget mengambang di desktop, berjalan di tray, serta dapat membunyikan adzan dan menampilkan toast + hadits selama aplikasi berjalan—termasuk saat browser ditutup.

Inti perhitungan, konten, dan komponen UI dibagikan lewat paket bersama di monorepo. Pada rilis pertama **tidak ada backend dan tidak ada akun**; seluruh perhitungan dan data pengguna diproses di perangkat.

**Hasil yang diharapkan:**

- Pengguna langsung melihat waktu shalat berikutnya dan hitung mundur begitu membuka web, popup ekstensi, atau widget desktop.
- Pada waktu shalat, ekstensi atau widget desktop menampilkan notifikasi dan memutar adzan rekaman Makkah (khusus Subuh memakai rekaman adzan Subuh yang benar).
- Setelah toast shalat, muncul toast hadits dengan teks Arab, terjemahan Indonesia, sumber, dan derajat hadits.
- Amalan sunnah relevan tampil kontekstual sebelum/sesudah shalat serta pada jendela Dhuha, Witir, dan Tahajud.
- Lokasi tidak pernah dikirim ke server; jika izin lokasi ditolak, pengguna tetap bisa memilih kota secara manual.
- Tersedia folder `dist/extension/chrome-unpacked/` yang siap dimuat di `chrome://extensions/` dan zip siap unggah ke Chrome Web Store/Edge Add-ons.
- Tersedia installer Windows (`.exe`/`.msi`) dan macOS (`.dmg`) yang menampilkan widget desktop dengan alarm, adzan, dan hadits.

---

## 2. Tujuan, Metrik Keberhasilan, dan Non-Tujuan

| Tujuan | Metrik / kriteria keberhasilan |
|---|---|
| Jadwal akurat untuk Indonesia | Selisih terhadap jadwal resmi Kemenag di kota uji ≤ 2 menit setelah penyesuaian ihtiyat yang disepakati; seluruh fixture test lulus |
| Alarm dapat diandalkan | Saat browser terbuka dan perangkat tidak tidur, alarm tampil dan audio diputar tepat satu kali; 0 duplikat pada test; alarm yang terlewat tidak diputar ulang di luar batas toleransi |
| Pengalaman cepat | Popup dapat digunakan < 300 ms pada laptop kelas menengah; jadwal berikutnya langsung terlihat tanpa membuka halaman tambahan |
| Konten dapat dipercaya | 100% hadits dan sunnah yang tayang memiliki sumber, derajat, penerjemah, dan peninjau tercatat |
| Privasi terjaga | 0 permintaan jaringan yang memuat koordinat lokasi; ekstensi tidak meminta izin `tabs` atau akses ke semua situs |
| Ekstensi lolos store | lolos review Chrome Web Store/Edge Add-ons dengan kebijakan privasi dan justifikasi izin yang jelas |
| Widget desktop berfungsi | Widget tampil di Windows 10/11 dan macOS 12+; alarm, adzan, toast, dan hadits berjalan saat aplikasi desktop aktif meski browser tertutup; tidak ada alarm ganda |
| Ekstensi siap dimuat lokal | Folder `chrome-unpacked` dapat dimuat lewat `chrome://extensions/` tanpa error di profil Chrome bersih; zip store memiliki `manifest.json` di root |

**Non-tujuan v1:** siaran adzan live dari Makkah, akun dan sinkronisasi cloud, konten buatan pengguna, fitur sosial, kiblat/kompas, aplikasi mobile native, injeksi widget ke sembarang halaman web, serta **widget native sistem operasi** (Windows 11 Widgets Board dan macOS WidgetKit). Pada v1 widget desktop berupa jendela mengambang lintas platform; integrasi native masuk roadmap.

---

## 3. Asumsi dan Keputusan Produk Awal

| Topik | Keputusan awal | Alasan |
|---|---|---|
| Browser target | Chrome dan Edge desktop (Manifest V3), Chrome/Edge 120+ | Dukungan `offscreen` dan `alarms` paling matang; Firefox/Safari masuk roadmap |
| Output ekstensi lokal | `dist/extension/chrome-unpacked/` untuk **Load unpacked** di `chrome://extensions/` dan `dist/extension/pengingat-shalat-chrome-<versi>.zip` untuk store | Memudahkan pengujian lokal tanpa store sekaligus menyiapkan unggahan produksi |
| Widget desktop | Aplikasi Tauri 2 untuk Windows 10 22H2+/11 (x64) dan macOS 12+ (Intel & Apple Silicon); widget mengambang always-on-top + tray | Satu basis kode React/Rust untuk kedua OS; widget native OS butuh kode terpisah dan ditunda |
| Web | Responsif dan installable sebagai PWA | Menjangkau pengguna mobile yang tidak bisa memasang ekstensi |
| Bahasa | Indonesia saja di v1, struktur i18n disiapkan | Fokus kualitas terjemahan dan istilah |
| Zona waktu | WIB (`Asia/Jakarta`), WITA (`Asia/Makassar`), WIT (`Asia/Jayapura`); otomatis dari lokasi dengan opsi override | Indonesia memiliki tiga zona waktu |
| Perhitungan | Hisab lokal memakai `adhan` dengan preset kustom mendekati kriteria Kemenag RI | Bekerja offline; tidak bergantung API pihak ketiga |
| Audio | Rekaman adzan Masjidil Haram berlisensi, dibundel di ekstensi dan aplikasi desktop; dua varian: adzan reguler dan adzan Subuh | Tidak bergantung jaringan; varian Subuh memuat lafaz yang khusus untuk Subuh |
| Konten | Dataset hadits dan sunnah statis yang dikurasi dan ditinjau ahli | Menjaga akurasi dan menghindari konten lemah/palsu |
| Toast | Toast dalam aplikasi (web, popup, halaman pengingat, widget desktop) + notifikasi OS; bukan overlay di situs lain | Menghindari izin invasif dan menjaga privasi |
| Akun | Tanpa akun, tanpa sinkronisasi lintas perangkat | Mengurangi lingkup dan risiko privasi |
| Nama/domain | "Pengingat Shalat" dan domain contoh bersifat sementara | Perlu konfirmasi pemilik produk |

---

## 4. Ruang Lingkup

### 4.1 Termasuk dalam v1

- Onboarding web, ekstensi, dan desktop: lokasi, konfirmasi zona waktu, metode perhitungan, izin notifikasi, tes audio.
- Penangkapan lokasi via Geolocation API dan pemilihan kota/kabupaten manual di seluruh Indonesia.
- Jadwal harian: Imsak, Subuh, Terbit/Syuruq, Dhuha, Dzuhur, Ashar, Maghrib, Isya; jendela Tahajud dan Witir.
- Alarm adzan untuk lima shalat fardhu, notifikasi, dan pengingat sebelum adzan opsional.
- Pemutar audio adzan Makkah di ekstensi melalui offscreen document, termasuk volume dan tombol berhenti.
- Katalog amalan sunnah kontekstual dan checklist harian yang tersimpan lokal.
- Toast shalat yang diikuti toast hadits; halaman pengingat saat notifikasi diklik.
- Perpustakaan hadits dan pengaturan (metode, koreksi menit, audio, notifikasi, lokasi).
- PWA offline untuk jadwal, konten, dan halaman utama.
- Widget desktop Windows dan macOS: jadwal ringkas + hitung mundur, selalu di atas, tray, notifikasi, adzan, toast shalat, dan hadits; alarm berjalan selama aplikasi desktop berjalan.
- Build lokal ekstensi Chrome: folder unpacked siap **Load unpacked** di `chrome://extensions/` dan zip siap unggah ke Chrome Web Store/Edge Add-ons.

### 4.2 Tidak termasuk dalam v1

- Siaran live adzan Makkah dan video.
- Firefox, Safari, dan ekstensi mobile.
- Notifikasi push saat web/browser dan aplikasi desktop sama-sama tertutup.
- Widget native sistem operasi: Windows 11 Widgets Board dan macOS Notification Center/WidgetKit (v1 memakai widget desktop mengambang; integrasi native ada di roadmap).
- Sinkronisasi pengaturan antarperangkat, login, atau cloud backup.
- CMS konten, terjemahan bahasa lain, dan antarmuka admin.
- Penentuan arah kiblat, jadwal puasa, zakat, atau konten fikih lain di luar pengingat shalat.
- Pelacakan lokasi di latar belakang saat ekstensi tidak dibuka.

---

## 5. Pengalaman Pengguna

### 5.1 Alur pertama kali (web)

1. **Selamat datang** — penjelasan singkat nilai produk dan komitmen privasi.
2. **Lokasi** — tombol "Gunakan lokasi saat ini" (meminta izin saat diklik) atau pencarian kota/kabupaten.
3. **Konfirmasi** — tampilkan nama wilayah, koordinat kasar/akurasi, zona waktu, dan metode perhitungan; pengguna dapat mengubah.
4. **Izin dan tes** — aktifkan notifikasi, lalu "Tes adzan" agar audio diputar dari gestur pengguna.
5. **Selesai** — langsung ke beranda yang menampilkan waktu shalat berikutnya.

### 5.2 Alur pertama kali (ekstensi)

1. Pengguna memasang ekstensi, ikon muncul di toolbar, lalu popup terbuka.
2. Popup menjelaskan tiga izin yang dibutuhkan beserta alasannya: lokasi, notifikasi, dan pemutaran audio.
3. Pengguna menekan "Aktifkan lokasi" → pilih lokasi/kota → "Izinkan notifikasi" → "Tes adzan".
4. Status berubah menjadi **Aktif**; jadwal hari ini dan alarm hari berikutnya langsung dijadwalkan.
5. Jika izin lokasi ditolak, pengguna memilih kota manual dan ekstensi tetap berfungsi.

### 5.3 Alur widget desktop (Windows & macOS)

1. Pengguna memasang aplikasi dari installer Windows (`.exe`/`.msi`) atau macOS (`.dmg`), lalu membukanya.
2. Onboarding singkat: pilih lokasi/kota, konfirmasi zona waktu, izin notifikasi, lalu "Tes adzan".
3. Widget ringkas muncul di desktop (selalu di atas dapat diatur), ikon tray aktif, dan autostart saat login tersedia sebagai opsi nonaktif.
4. Saat waktu shalat tiba dan aplikasi desktop sedang berjalan—termasuk ketika browser ditutup—notifikasi dan adzan berbunyi, lalu toast shalat dan hadits tampil di widget/halaman pengingat.
5. Menutup jendela widget menyembunyikannya ke tray; keluar dari tray menghentikan alarm. Setelah perangkat bangun dari sleep, event terlewat ditangani dengan aturan toleransi yang sama seperti ekstensi.

### 5.4 Alur harian

- **Membuka popup/web/widget:** melihat shalat berikutnya, hitung mundur, lokasi dan zona waktu, toggle cepat audio/notifikasi, serta "Hadits hari ini".
- **Saat alarm berbunyi:** notifikasi OS muncul; adzan diputar sekali (jika audio aktif); hadits dicatat sebagai hadits pengingat untuk event tersebut.
- **Mengklik notifikasi:** membuka halaman pengingat berisi toast shalat, tombol hentikan/putar ulang adzan, kartu sunnah terkait, dan toast hadits di bawahnya.
- **Terlambat/terlewat:** jika browser/aplikasi desktop baru dibuka setelah waktu shalat lewat dari batas toleransi, tidak ada adzan yang diputar ulang; ditampilkan satu ringkasan "shalat terlewat" dan satu hadits.
- **Mengganti lokasi atau pengaturan:** jadwal dan alarm dihitung ulang.

### 5.5 Daftar layar

| Permukaan | Layar / isi |
|---|---|
| Web | Beranda, Onboarding, Jadwal, Sunnah, Perpustakaan Hadits, Pengaturan, Pengingat |
| Popup ekstensi | Ringkasan berikutnya, hitung mundur, jadwal ringkas, toggle audio/notifikasi, hadits hari ini, tautan ke web |
| Options ekstensi | Semua pengaturan, lokasi, metode, koreksi menit, audio, izin, diagnostik |
| Halaman pengingat | Detail event, kontrol audio, sunnah, toast/toko hadits |
| Offscreen document | Tanpa UI; hanya memutar audio dan melaporkan status |
| Service worker | Tanpa UI; menjadwalkan alarm, menampilkan notifikasi, memilih hadits |
| Widget desktop | Shalat berikutnya + hitung mundur, jadwal ringkas, lokasi/zona waktu, tombol Jadwal/Hadits/Setelan, toast shalat dan hadits |
| Tray desktop | Tampilkan/sembunyikan widget, buka pengaturan, tes adzan, keluar |
| Pengaturan desktop | Lokasi, metode hisab, koreksi menit, audio, notifikasi, autostart, diagnostik |

---

## 6. Arsitektur Solusi

```mermaid
flowchart LR
  subgraph Device["Perangkat pengguna"]
    subgraph Web["Web App / PWA"]
      WUI["React UI"]
    end
    subgraph Ext["Ekstensi MV3 (Chrome/Edge)"]
      EUI["Popup / Options / Reminder"]
      SW["Background service worker"]
      OFF["Offscreen document (audio)"]
    end
    subgraph Desk["Widget Desktop (Tauri 2)"]
      DUI["React UI: widget + pengaturan"]
      DRUST["Rust shell: tray, window, scheduler, audio"]
    end
  end
  CORE["packages/core: hisab, waktu, alarm plan, pemilih hadits"]
  CONTENT["packages/content: hadits & sunnah terverifikasi"]
  ASSETS["packages/assets: audio adzan berlisensi"]
  HOST["Hosting statis + CDN"]
  WUI --> CORE
  WUI --> CONTENT
  EUI --> CORE
  SW --> CORE
  SW --> CONTENT
  SW --> API["chrome.alarms / chrome.notifications"]
  SW --> OFF
  OFF --> ASSETS
  DUI --> CORE
  DUI --> CONTENT
  DUI -->|"alarm timestamps"| DRUST
  DRUST --> DNA["Notifikasi Windows / macOS"]
  DRUST --> ASSETS
  WUI --> ASSETS
  HOST --> WUI
```

### 6.1 Pilihan teknologi

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Bahasa | TypeScript strict | Kontrak data dan perhitungan waktu lebih aman |
| Web | Vite + React + Tailwind CSS + Radix Primitives, `vite-plugin-pwa` | Ringan, statis, mudah di-host; komponen aksesibel |
| Ekstensi | WXT (berbasis Vite), API `browser.*` | Dukungan MV3 dan lintas browser di masa depan |
| Widget desktop | Tauri 2 (Rust) + React bersama; plugin notification, autostart, single-instance, store | Aplikasi ringan untuk Windows & macOS dengan satu UI; timer dan audio berada di proses native |
| Inti | `adhan`, `date-fns-tz`/`@date-fns/tz`, `tz-lookup`, Zod | Hisab lokal, konversi zona waktu, validasi skema |
| Konten | JSON + skrip validasi Zod di CI | Konten ikut versi rilis, mudah ditinjau lewat PR |
| Test | Vitest, Testing Library, Playwright; smoke test Tauri di CI | Unit, komponen, E2E termasuk ekstensi; build desktop diuji di Windows/macOS |
| CI/CD | GitHub Actions; hosting statis (Cloudflare Pages sebagai default); matriks build Windows/macOS | Preview per PR, artefak `chrome-unpacked` + zip ekstensi, installer/dmg desktop |
| Penyimpanan | `chrome.storage.local` + `.sync` untuk setelan non-sensitif; Tauri Store di desktop; localStorage/IndexedDB di web | Koordinat tidak pernah disinkronkan |
| Observabilitas | Diagnostik lokal 10 event terakhir (termasuk log scheduler desktop); analitik/Sentry opsional tanpa PII | Cukup untuk debug tanpa mengorbankan privasi |

### 6.2 Struktur repositori

```text
pengingat-shalat/
├─ apps/
│  ├─ web/                       # situs + PWA
│  ├─ extension/
│  │  ├─ entrypoints/background.ts
│  │  ├─ entrypoints/popup/
│  │  ├─ entrypoints/options/
│  │  ├─ entrypoints/reminder/
│  │  └─ entrypoints/offscreen/
│  └─ desktop/
│     ├─ src/                    # React: widget, pengaturan, halaman pengingat
│     └─ src-tauri/              # Rust: tray, window, scheduler, audio, notifikasi
├─ packages/
│  ├─ core/                      # perhitungan, jadwal, alarm, pemilihan hadits
│  ├─ content/                   # hadits.json, sunnah.json, kota.json, validator
│  ├─ ui/                        # Toast, HadithCard, ScheduleList, dll.
│  └─ assets/                    # audio adzan, font, lisensi
├─ scripts/                      # verifikasi manifest, packaging zip, build desktop
├─ dist/                         # artefak build (git-ignored)
│  └─ extension/
│     ├─ chrome-unpacked/        # Load unpacked di chrome://extensions/
│     └─ pengingat-shalat-chrome-<versi>.zip
├─ docs/                         # rencana ini, kebijakan privasi, panduan konten
├─ package.json                  # pnpm workspaces
└─ pnpm-workspace.yaml
```

**Aturan ketergantungan:** `apps/*` boleh bergantung pada `packages/*`; `packages/core` tidak boleh bergantung pada React atau API browser. Semua logika yang menyangkut waktu, alarm, dan pemilihan hadits harus berupa fungsi murni agar mudah diuji. Aplikasi desktop memakai ulang `packages/core` untuk menghitung jadwal, lalu menyerahkan timestamp alarm ke shell Rust.

**Perintah build utama:** `pnpm build:extension:chrome` (menghasilkan `dist/extension/chrome-unpacked/`), `pnpm package:extension:chrome` (zip store), `pnpm build:web`, dan `pnpm build:desktop` (installer Windows / dmg macOS melalui Tauri). Detail ekstensi lokal ada di 7.9.

---

## 7. Spesifikasi Fitur

### 7.1 Lokasi, kota, dan zona waktu

- **Urutan sumber lokasi:** override manual (jika diaktifkan) → GPS (`navigator.geolocation.getCurrentPosition`) → prompt pilih kota.
- **Akurasi:** tampilkan `accuracy` dalam meter. Jika akurasi lebih buruk dari 5 km, tampilkan saran untuk mencoba lagi, tetapi jadwal tetap dihitung dan diberi label "perkiraan".
- **Penyimpanan:** koordinat disimpan di `chrome.storage.local` (ekstensi) atau localStorage/IndexedDB (web), tidak di storage sync.
- **Pembaruan:** lokasi diambil saat onboarding, saat tombol "Perbarui lokasi" ditekan, dan opsional saat popup dibuka jika lokasi tersimpan lebih dari 15 menit. Jika perpindahan melebihi 2 km, jadwal dibangun ulang. Tidak ada pelacakan latar belakang.
- **Zona waktu:** `tz-lookup` dari koordinat; fallback ke `Intl.DateTimeFormat().resolvedOptions().timeZone`; pengguna dapat memilih WIB/WITA/WIT secara manual. Wilayah di luar Indonesia memakai zona IANA lokasi dan metode perhitungan yang dapat dipilih.
- **Kota manual:** dataset seluruh kabupaten/kota Indonesia berisi nama, provinsi, lintang, bujur, dan zona waktu. Sumber data publik yang lisensinya jelas; validasi duplikat dan cakupan wilayah di CI.

### 7.2 Perhitungan jadwal shalat

| Waktu | Sifat | Alarm adzan default |
|---|---|---|
| Imsak | Informasi (Fajr dikurangi 10 menit, dapat dikonfigurasi) | Tidak |
| Subuh | Fardhu | Ya, adzan varian Subuh |
| Terbit/Syuruq | Informasi | Tidak |
| Dhuha | Jendela sunnah (Syuruq + 15 menit hingga Dzuhur − 5 menit) | Tidak; tampil sebagai kartu |
| Dzuhur | Fardhu | Ya |
| Ashar | Fardhu | Ya |
| Maghrib | Fardhu | Ya |
| Isya | Fardhu | Ya |
| Tahajud | Jendela sunnah (sepertiga malam terakhir, dihitung dari Maghrib hingga Subuh berikutnya) | Tidak; tampil sebagai kartu |
| Witir | Jendela sunnah (setelah Isya hingga sebelum Subuh) | Tidak; tampil sebagai kartu |

**Konfigurasi hisab awal:**

- Preset kustom mendekati Kemenag RI: sudut Fajr 20° dan Isya 18°; Ashar memakai mazhab Syafi'i (standar).
- Ihtiyat dan koreksi menit per waktu shalat dapat diatur; nilai bawaan harus diverifikasi terhadap contoh jadwal resmi Kemenag sebelum rilis.
- Zona waktu Indonesia tidak memakai DST, tetapi semua konversi tetap memakai IANA zone agar aman untuk pengguna yang bepergian.
- Tanggal Hijriah opsional ditampilkan dengan `Intl` (Umm al-Qura) dan diberi label "perkiraan".
- **Validasi:** bandingkan output dengan jadwal resmi Kemenag untuk kota uji (Sabang, Jakarta, Pontianak, Balikpapan, Makassar, Jayapura) pada beberapa tanggal termasuk Ramadan dan pergantian tahun. Selisih di luar ambang batas harus diselesaikan lewat preset/koreksi atau didokumentasikan.
- **Disclaimer di UI:** jadwal merupakan hasil hisab dan dapat berbeda satu-dua menit; jadwal resmi Kemenag/kemenag daerah tetap menjadi rujukan utama.

### 7.3 Alarm dan notifikasi

- **Jenis alarm:** (a) pengingat sebelum adzan, opsional 5/10/15 menit dan default nonaktif; (b) alarm adzan pada waktu shalat; (c) rebuild otomatis untuk hari berikutnya.
- **Default:** kelima alarm fardhu aktif, notifikasi aktif, audio aktif dengan volume 80%, toleransi keterlambatan 10 menit.
- **Penjadwalan:** alarm satu kali (`when`) untuk setiap event, bukan alarm periodik. Simpan maksimal event terdekat yang dibutuhkan (mis. 10 event) untuk mengurangi risiko alarm usang.
- **Saat alarm terpicu:**
  - Jika terlambat ≤ 10 menit: tampilkan notifikasi, putar adzan (sekali), simpan status event.
  - Jika terlambat > 10 menit: tandai terlewat, jangan putar adzan; tampilkan satu ringkasan saat pengguna membuka popup/halaman pengingat.
- **Idempotensi:** catat `lastFiredEventId`; handler yang terpanggil dua kali tidak boleh menampilkan notifikasi atau memutar audio dua kali.
- **Rebuild:** dipicu oleh instalasi, startup browser, perubahan lokasi, perubahan pengaturan, pergantian hari, dan setelah alarm selesai ditangani. Alarm milik ekstensi dibersihkan dulu sebelum dijadwalkan ulang.
- **Keterbatasan yang harus dikomunikasikan:** `chrome.alarms` tidak menjamin ketepatan detik dan dapat tertunda saat perangkat tidur atau browser ditutup. Ekstensi tidak dapat membunyikan adzan bila browser tidak berjalan. Gunakan bahasa UI "adzan diputar saat browser aktif", bukan janji alarm pasti.
- **Notifikasi:** judul "Waktunya Shalat Dzuhur", isi "12:00 WIB · Jakarta Selatan · Klik untuk melihat hadits pengingat"; tombol "Putar Adzan" (jika audio belum/gagal diputar) dan "Lihat Hadits". Klik utama membuka halaman pengingat dengan parameter event.

### 7.4 Audio adzan Makkah

- **Aset:** dua rekaman berlisensi dari Masjidil Haram: `adzan-reguler` (untuk Dzuhur, Ashar, Maghrib, Isya) dan `adzan-subuh` (memuat lafaz *ash-shalatu khairum minan naum*). Jangan memakai rekaman Subuh untuk shalat lain.
- **Format:** MP3 mono 96 kbps atau format lain yang kompatibel luas; target ukuran total ≤ 6 MB. Audio dibundel dalam paket ekstensi agar tetap berfungsi offline.
- **Lisensi:** catat sumber, pemilik hak, dasar izin, dan batasan penggunaan di `packages/assets/LICENSES.md`. Pengadaan lisensi adalah pekerjaan hari pertama, bukan urusan belakangan. Jika lisensi belum tersedia saat pengembangan, gunakan audio placeholder yang jelas ditandai dan tidak boleh dirilis.
- **Pemutaran di ekstensi:** service worker tidak memiliki DOM, jadi audio diputar di offscreen document (`chrome.offscreen.createDocument` dengan alasan `AUDIO_PLAYBACK`). Dengan begitu, menutup popup tidak menghentikan adzan.
- **Kontrol:** volume dari pengaturan, tombol berhenti di halaman pengingat, batas pengaman durasi (durasi file + 5 detik), dan tidak ada pemutaran tumpang tindih.
- **Fallback:** bila offscreen/audio gagal, notifikasi tetap tampil dengan tombol "Putar Adzan" yang memutar audio dari halaman pengingat (gestur pengguna). Jangan mengulang otomatis lebih dari sekali.
- **Tes audio:** wajib ada di onboarding dan pengaturan; hasil tes disimpan sebagai penanda bahwa pengguna pernah berhasil memutar audio.
- **Bukan live stream:** siaran langsung Makkah tidak sinkron dengan waktu shalat lokal dan bergantung jaringan, sehingga tidak dipakai di v1.

### 7.5 Amalan sunnah

Konten sunnah bersifat edukatif dan kontekstual, bukan kewajiban atau penilaian. Cakupan awal (detail final ditetapkan peninjau konten):

| Konteks | Contoh amalan yang ditampilkan |
|---|---|
| Sebelum Subuh | Qobliyah Subuh 2 rakaat |
| Setelah Subuh | Dzikir pagi, tilawah, doa |
| Dhuha | Dhuha 2–12 rakaat pada jendela waktunya |
| Dzuhur | Qobliyah 4 rakaat dan ba'diyah 2 rakaat |
| Ashar | Qobliyah 4 rakaat (amalan hasan; ditampilkan sebagai pilihan) |
| Maghrib | Ba'diyah 2 rakaat, dzikir petang |
| Isya | Ba'diyah 2 rakaat, Witir |
| Malam | Tahajud pada sepertiga malam terakhir |
| Setelah shalat | Dzikir dan doa setelah shalat |

- Setiap item memiliki `evidenceHadithIds` yang merujuk hadits dengan sumber dan derajat yang sudah ditinjau.
- **Checklist sunnah** disimpan lokal per hari, dapat disembunyikan, dan tidak memakai streak publik atau pengingat yang mempermalukan pengguna.
- Sunnah tampil di beranda, halaman pengingat, dan tab Sunnah. Tidak ada alarm tambahan untuk sunnah di v1; pengingat sunnah opsional dapat dipertimbangkan di v1.1 setelah evaluasi.
- Istilah "sunnah" dan "hasan" dipakai konsisten; tidak ada klaim hukum baru dari tim produk.

### 7.6 Toast shalat dan hadits pengingat

**Urutan yang diinginkan pengguna:**

```text
┌─ Toast shalat ─────────────────────────────┐
│ Waktunya Shalat Dzuhur · 12:00 WIB         │
│ Jakarta Selatan                            │
└────────────────────────────────────────────┘
            ↓ setelah toast shalat ditutup
┌─ Hadits pengingat ─────────────────────────┐
│ [Teks Arab, RTL]                           │
│ "Terjemahan hadits dalam bahasa Indonesia" │
│ HR. ... no. ... · Sahih                    │
│ [Baca detail]  [Hadits lain]               │
└────────────────────────────────────────────┘
```

- **Durasi:** toast shalat tampil 6 detik; setelah ditutup, toast hadits tampil 10 detik. Hover/fokus pengguna menghentikan hitung mundur. Jika pengguna menekan "Baca detail", buka halaman pengingat/modal, bukan menutup paksa.
- **Satu event, satu hadits:** tidak ada lebih dari satu toast shalat dan satu toast hadits per event. Jika beberapa event terlewat, tampilkan satu ringkasan + satu hadits.
- **Notifikasi OS:** isi notifikasi dibatasi; hadits lengkap ditampilkan di halaman pengingat yang dibuka saat notifikasi diklik. Jika ingin menampilkan cuplikan, gunakan terjemahan pendek dan pastikan tidak terpotong di tengah kalimat.
- **Pemilihan hadits:** hanya dari daftar `approved`; seed deterministik dari `event.id` + nomor urut pengingat + tag konteks (mis. `umum`, `shalat`, `waktu`, `kebaikan`); hindari hadits yang sama dalam 7 pengingat terakhir. Tombol "Hadits lain" memilih hadits terverifikasi berikutnya tanpa pengulangan berdekatan.
- **Tampilan:** teks Arab dengan `lang="ar" dir="rtl"`, terjemahan, sumber kitab dan nomor, derajat, serta nama peninjau tidak perlu tampil di toast (cukup di detail). Toast memakai `aria-live="polite"`, tidak merebut fokus, dan menghormati `prefers-reduced-motion`.
- **Batasan teknis:** toast hanya muncul di UI milik produk (web, popup, halaman pengingat, widget desktop). Ekstensi tidak menyuntikkan toast ke situs lain di v1 agar tidak meminta izin host yang invasif.

### 7.7 Permukaan web, ekstensi, dan desktop

| Permukaan | Tanggung jawab |
|---|---|
| Web | Onboarding, jadwal penuh, sunnah, perpustakaan hadits, pengaturan, pengingat dalam aplikasi, CTA pemasangan ekstensi dan unduhan desktop |
| Popup | Ringkasan berikutnya + hitung mundur, jadwal ringkas, toggle cepat, hadits hari ini, tombol buka web |
| Options | Semua pengaturan, pencarian kota, metode hisab, koreksi menit, tes audio, izin, diagnostik |
| Halaman pengingat | Detail event, kontrol audio, kartu sunnah, hadits lengkap, tombol tutup |
| Service worker | Rebuild jadwal/alarm, handler alarm, notifikasi, pemilihan hadits, orkestrasi audio |
| Widget desktop | Ringkasan berikutnya + hitung mundur, jadwal ringkas, kontrol cepat, toast shalat, hadits, tombol buka jadwal/pengaturan |
| Tray desktop | Tampilkan/sembunyikan widget, buka pengaturan, tes adzan, keluar |
| Pengaturan desktop | Lokasi, metode hisab, koreksi menit, audio, notifikasi, autostart, diagnostik |

Ekstensi boleh membuka halaman web melalui tautan biasa. Integrasi "web mendeteksi ekstensi terpasang" (mis. `externally_connectable`) tidak termasuk v1. Setelan desktop disimpan lokal dan tidak disinkronkan otomatis dengan web/ekstensi pada v1.

### 7.8 Widget desktop Windows dan macOS

**Definisi v1.** "Widget" pada rilis pertama adalah jendela ringan mengambang di desktop (tanpa bingkai, dapat digeser, opsional selalu di atas) yang dibuat dengan Tauri 2. Ini **bukan** widget native Windows 11 Widgets Board atau macOS WidgetKit. Keduanya direncanakan sebagai integrasi native terpisah di roadmap karena membutuhkan WinUI 3/MSIX di Windows dan SwiftUI/WidgetKit di macOS.

**Platform dan arsitektur**

- Windows 10 22H2+ dan Windows 11 x64; macOS 12+ dengan satu paket universal untuk Intel dan Apple Silicon.
- UI memakai React bersama (`packages/ui`, `packages/core`, `packages/content`). Shell Rust menangani tray, posisi/ukuran jendela, always-on-top, single-instance, autostart, notifikasi, dan pemutaran audio.
- **Penjadwalan alarm:** UI menghitung event tiga hari ke depan memakai `packages/core`, lalu mengirim daftar timestamp alarm ke Rust. Rust menyimpan jadwal di Tauri Store dan memicu event pada waktunya. Perubahan lokasi atau pengaturan mengirim ulang jadwal dan membatalkan timer lama. Widget yang disembunyikan ke tray tetap memicu alarm karena proses Rust tetap berjalan.
- **Audio:** diputar dari proses native (mis. `rodio` dengan decoder audio) memakai aset yang sama dengan ekstensi, sehingga tidak bergantung pada kebijakan autoplay WebView. UI mengirim perintah `play`, `stop`, dan volume; varian `adzan-subuh` dipakai untuk Subuh.
- **Notifikasi:** memakai plugin notifikasi Tauri; klik notifikasi membuka jendela pengingat di aplikasi. Urutan toast shalat lalu toast hadits mengikuti aturan 7.6.
- **Data:** lokasi, pengaturan, dan riwayat hadits tersimpan lokal di perangkat (Tauri Store/SQLite); tidak ada koordinat yang dikirim ke jaringan. Tidak ada sinkronisasi otomatis dengan web/ekstensi di v1; pengguna melakukan onboarding singkat di desktop.
- **Lokasi:** pengguna dapat memakai lokasi saat ini melalui plugin geolokasi Tauri (dengan izin OS) atau memilih kota manual. Opsi manual selalu tersedia jika izin ditolak.

**Tampilan dan perilaku widget**

- Ukuran ringkas sekitar 320 × 180 px (dapat diubah), drag bebas, mengingat posisi terakhir, serta mendukung multi-monitor dan DPI scaling.
- Isi: nama shalat berikutnya, hitung mundur, jam lokal dan zona waktu, lokasi, beberapa waktu berikutnya, serta tombol "Jadwal", "Hadits", dan "Setelan".
- Saat tiba waktu shalat: widget menampilkan toast shalat; setelah toast ditutup, muncul toast hadits. Halaman pengingat desktop menampilkan kontrol hentikan/putar ulang adzan, sunnah terkait, dan hadits lengkap.
- Tray: Tampilkan/Sembunyikan widget, Buka pengaturan, Tes adzan, Keluar. Menutup jendela widget menyembunyikannya ke tray dan alarm tetap aktif; keluar dari tray menghentikan alarm.
- Autostart saat login bersifat opsional dan default nonaktif. Jika diaktifkan, aplikasi mulai tersembunyi di tray dan widget muncul setelah login.

**Batasan dan distribusi**

- Alarm hanya berbunyi selama aplikasi desktop berjalan (termasuk saat berada di tray). Jika aplikasi ditutup, perangkat dimatikan, atau proses dihentikan OS, tidak ada alarm; batasan ini ditampilkan jelas di UI.
- Build rilis: Windows NSIS `.exe`/MSI x64 dan macOS `.dmg` universal. Untuk distribusi publik, build Windows harus ditandatangani Authenticode, sedangkan build macOS harus ditandatangani Developer ID serta dinotarisasi dan di-staple. Build tanpa tanda tangan hanya untuk pengujian internal.
- Distribusi v1 langsung melalui situs unduhan. Microsoft Store, Mac App Store, dan auto-update masuk roadmap.
- Integrasi native berikutnya: Windows 11 Widgets Board memerlukan provider C#/WinUI 3 + paket MSIX; macOS memerlukan ekstensi WidgetKit SwiftUI + App Group. Keduanya tidak termasuk estimasi v1.

### 7.9 Build lokal ekstensi Chrome (Load unpacked) dan paket unggah

**Tujuan:** setiap build ekstensi Chrome menghasilkan folder lokal yang bisa langsung dimuat tanpa Chrome Web Store, sekaligus zip yang siap diunggah ke store.

**Perintah:**

- `pnpm install`
- `pnpm build:extension:chrome` — build production WXT target Chrome (MV3), lalu menyalin output ke `dist/extension/chrome-unpacked/`.
- `pnpm verify:extension:chrome` — memeriksa `manifest.json` di root folder, `manifest_version: 3`, service worker terdaftar, aset audio/ikon lengkap, tidak ada URL dev server/`localhost`, dan daftar permission sesuai kebijakan minimum.
- `pnpm package:extension:chrome` — menjalankan verifikasi lalu membuat `dist/extension/pengingat-shalat-chrome-<versi>.zip` dengan `manifest.json` di root zip.

**Isi wajib folder `chrome-unpacked/`:**

```text
dist/extension/chrome-unpacked/
├─ manifest.json          # manifest MV3, harus di root folder
├─ background.js          # service worker
├─ popup.html + aset
├─ options.html + aset
├─ reminder.html + aset
├─ offscreen.html + aset
├─ assets/audio/adzan-reguler.mp3
├─ assets/audio/adzan-subuh.mp3
└─ icons/
```

**Langkah memuat di Chrome (lokal):**

1. Jalankan `pnpm build:extension:chrome` sampai selesai tanpa error.
2. Buka `chrome://extensions/` di Chrome desktop.
3. Aktifkan **Developer mode / Mode pengembang** di pojok kanan atas.
4. Klik **Load unpacked / Muat yang belum dikemas**.
5. Pilih folder `dist/extension/chrome-unpacked` (folder yang langsung berisi `manifest.json`), bukan folder induk dan bukan file zip.
6. Sematkan ikon ekstensi, buka popup, aktifkan lokasi/notifikasi, lalu jalankan "Tes adzan".
7. Setelah mengubah kode dan build ulang, klik ikon **Reload** pada kartu ekstensi di `chrome://extensions/`.

**Catatan penting:**

- Build yang dimuat lewat Load unpacked adalah build production, bukan dev server; tidak boleh ada ketergantungan pada `localhost` atau hot reload.
- ID ekstensi pada mode unpacked diturunkan Chrome dari lokasi folder, sehingga ID dapat berbeda di komputer lain; ini normal untuk pengujian lokal.
- Jika muncul error "Manifest file is missing or unreadable", pastikan folder yang dipilih adalah `chrome-unpacked`, bukan `dist/extension` atau hasil ekstrak zip yang bersarang satu folder lagi.
- Untuk Chrome Web Store/Edge Add-ons, unggah zip dan pastikan `manifest.json` berada di root zip (bukan di dalam folder induk).
- Artefak `chrome-unpacked/` dan zip diunggah sebagai artifact CI pada setiap rilis, sehingga penguji dapat memuat versi lokal tanpa membangun sendiri.

---

## 8. Model Data dan Kontrak

```ts
export type PrayerKey =
  | 'imsak' | 'fajr' | 'sunrise' | 'dhuha'
  | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface LocationState {
  mode: 'gps' | 'manual';
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  cityId?: string;
  label: string;          // "Jakarta Selatan" / "Kota Makassar"
  timezone: string;       // IANA, mis. "Asia/Jakarta"
  updatedAt: string;      // ISO 8601
}

export interface PrayerEvent {
  id: string;             // "2026-12-23:fajr"
  prayer: PrayerKey;
  at: string;             // instant UTC ISO 8601
  atLocal: string;        // "04:32"
  timezone: string;
  kind: 'obligatory' | 'sunnah-window' | 'info';
  adhanEnabled: boolean;
  preReminderAt?: string;
}

export interface Hadith {
  id: string;
  arabic: string;
  translationId: string;
  narrator?: string;
  source: { collection: string; book?: string; number: string };
  grade: 'sahih' | 'hasan' | 'sahih li ghairih' | 'hasan li ghairih';
  gradeSource: string;
  tags: string[];
  reviewedBy: string;
  reviewedAt: string;     // ISO date
  status: 'draft' | 'approved';
}

export interface SunnahPractice {
  id: string;
  title: string;
  contexts: PrayerKey[];
  timing: 'before' | 'after' | 'window' | 'anytime';
  rakats?: string;
  description: string;
  evidenceHadithIds: string[];
  status: 'draft' | 'approved';
}

export interface ReminderSettings {
  notificationsEnabled: boolean;
  audioEnabled: boolean;
  volume: number;                    // 0..1
  preReminderMinutes: 0 | 5 | 10 | 15;
  lateToleranceMinutes: number;      // default 10
  calculationMethod: 'kemenag' | 'mwl' | 'umm-al-qura' | 'custom';
  adjustments: Partial<Record<PrayerKey, number>>; // menit
  asrMadhhab: 'shafi' | 'hanafi';
}
```

**Kunci penyimpanan (ekstensi):**

| Kunci | Area | Isi |
|---|---|---|
| `settings.v1` | `local` (default) / `sync` opsional untuk setelan non-sensitif | `ReminderSettings`, preferensi tampilan |
| `location.v1` | `local` | `LocationState`; tidak pernah disinkronkan |
| `schedule.v1` | `local` | Cache event + versi pengaturan/lokasi |
| `hadithHistory.v1` | `local` | ID hadits yang baru tampil |
| `sunnahChecks.v1` | `local` | Checklist per tanggal lokal |
| `diagnostics.v1` | `local` | 10 hasil alarm terakhir tanpa koordinat |

**Kunci penyimpanan aplikasi desktop:** skema setelan, lokasi, jadwal, riwayat hadits, checklist sunnah, dan diagnostik yang sama disimpan di Tauri Store/SQLite lokal. Tidak ada data yang disinkronkan ke cloud atau ke ekstensi.

**Aturan validasi konten di CI:** ID unik; `source`, `grade`, `gradeSource`, `reviewedBy`, `reviewedAt` wajib; `status: approved` hanya boleh jika semua field terisi; `evidenceHadithIds` harus merujuk hadits `approved`; gagal validasi = build gagal.

---

## 9. Algoritma dan Alur Teknis

Fungsi inti di `packages/core`:

```ts
computeDay(input: {
  localDate: string; location: LocationState; settings: ReminderSettings;
}): PrayerEvent[];

buildAlarmPlan(events: PrayerEvent[], now: Date): AlarmSpec[];
selectReminderHadith(input: {
  eventId: string; prayer: PrayerKey; recentIds: string[]; approved: Hadith[];
}): Hadith;
resolveLocation(current: LocationState | null, settings: ReminderSettings): Promise<LocationState>;
```

**Rebuild jadwal (ringkasan):**

```text
rebuildSchedule(now):
  loc = lokasi aktif
  dates = [hari ini, besok, lusa] dalam zona waktu loc
  events = dates.flatMap(d => computeDay(d, loc, settings))
  plan = events yang membutuhkan alarm dan waktunya > now
  hapus alarm milik ekstensi
  untuk setiap preReminder (jika aktif) dan adzan pada plan terdekat:
      chrome.alarms.create(namaUnik, { when })
  simpan schedule.v1 beserta versi pengaturan dan lokasi
```

**Handler alarm (ringkasan):**

```text
onAlarm(alarm):
  event = cari event dari schedule.v1
  jika tidak ada atau sudah pernah ditangani: return
  jika alarm pengingat-sebelum: tampilkan notifikasi singkat; return
  now = Date.now()
  jika now - event.at > toleransi:
      tandai terlewat; jangan putar audio; return
  tampilkan notifikasi event
  jika audio aktif: pastikan offscreen ada, kirim perintah PLAY dengan aset
      (fajr → adzan-subuh; lainnya → adzan-reguler)
  simpan hadith terpilih + status event
  rebuildSchedule(now)
```

- Semua perbandingan tanggal memakai tanggal lokal zona waktu lokasi, bukan `Date` UTC mentah, untuk menghindari bug pergantian hari.
- Handler alarm harus tahan terhadap service worker yang dimatikan dan dimulai ulang; sumber kebenaran ada di storage, bukan di memori.
- Jika lokasi berubah tetapi alarm lama belum dibersihkan, versi lokasi pada cache membuat handler membatalkan event usang dan membangun ulang jadwal.

---

## 10. Kebutuhan Nonfungsional

| Area | Ketentuan |
|---|---|
| Privasi | Koordinat hanya di perangkat; tidak ada iklan atau penjualan data; kebijakan privasi menjelaskan penggunaan lokasi, notifikasi, dan audio; permintaan izin dilakukan saat pengguna menekan tombol |
| Keamanan | Izin minimum: `storage`, `alarms`, `notifications`, `offscreen`, `geolocation`; tanpa `tabs`, tanpa `<all_urls>`; CSP ketat; tidak ada remote code; dependensi diaudit; input pengaturan divalidasi Zod |
| Aksesibilitas | Target WCAG 2.1 AA; navigasi keyboard, kontras cukup, fokus terlihat, `aria-live` untuk toast, teks Arab `dir="rtl"`, dukungan reduced motion dan ukuran font |
| Performa | JS awal web ≤ 250 KB gzip; popup terasa instan (< 300 ms); audio total ≤ 6 MB; kalkulasi harian < 10 ms |
| Keandalan | Tidak ada alarm/notifikasi ganda pada test; rebuild otomatis; fallback audio; diagnostik lokal untuk 10 event terakhir |
| Kompatibilitas | Chrome/Edge 120+ desktop (Windows, macOS, Linux); widget desktop: Windows 10 22H2+/11 x64 dan macOS 12+ (Intel & Apple Silicon); web: dua versi terakhir Chrome, Edge, Firefox, Safari; responsif 360–1440 px |
| Offline | Web shell, jadwal, konten, dan audio yang pernah dimuat dapat diakses tanpa jaringan; ekstensi dan widget desktop selalu offline untuk fitur inti |
| Penandatanganan rilis | Build publik Windows ditandatangani Authenticode; build publik macOS ditandatangani Developer ID, dinotarisasi, dan di-staple; build lokal tanpa tanda tangan hanya untuk pengujian internal |
| Bahasa | Seluruh teks UI Indonesia; format waktu 24 jam; tanggal memakai `id-ID` |

---

## 11. Konten, Lisensi, dan Kepatuhan

### 11.1 Tata kelola konten hadits dan sunnah

1. **Draft** oleh content owner dengan template yang mewajibkan teks Arab, terjemahan, sumber kitab/nomor, derajat, dan tautan rujukan.
2. **Verifikasi sumber** oleh peninjau yang memahami hadits (ustadz/ahli hadits yang disepakati). Fokus v1: hadits sahih/hasan yang masyhur dan relevan; tidak memuat hadits lemah/palsu.
3. **Terjemahan** ditulis sendiri atau memakai terjemahan berlisensi; hindari menyalin terjemahan berhak cipta tanpa izin.
4. **Approval** dicatat di field `reviewedBy`/`reviewedAt`; PR konten tidak bisa digabung tanpa status `approved`.
5. **Rilis** konten mengikuti rilis aplikasi; koreksi darurat dapat dirilis sebagai patch.

Target konten awal: minimal 24 hadits lintas tema (shalat, waktu, kebaikan, akhlak, sabar, sedekah, ilmu, jalan Allah) dan 9–12 kelompok amalan sunnah. Setiap hadits diberi tag agar relevan dengan konteks pengingat.

### 11.2 Lisensi audio dan data

- Rekaman adzan: lisensi tertulis dari penyedia/rekaman yang sah; catat atribusi dan batasan komersial/nonkomersial.
- Data kota: sumber publik dengan lisensi yang mengizinkan redistribusi; cantumkan atribusi.
- Font Arab/Latin: hanya font dengan lisensi terbuka (mis. OFL) atau font sistem.
- Jangan melakukan hotlink/streaming dari sumber pihak ketiga tanpa izin.

### 11.3 Disclaimer dan kepatuhan store

- Disclaimer jadwal: "Jadwal merupakan hasil hisab dan dapat berbeda dari jadwal resmi. Utamakan jadwal Kemenag/kemenag daerah."
- Disclaimer konten: "Konten sunnah dan hadits disediakan untuk pengingat; bukan pengganti bimbingan ulama."
- Halaman kebijakan privasi menjelaskan: data apa yang diproses (lokasi, pengaturan), di mana disimpan, mengapa izin diminta, dan cara menghapus data (uninstall/clear storage).
- Justifikasi izin dan deskripsi single-purpose disiapkan untuk Chrome Web Store dan Edge Add-ons; siapkan screenshot, ikon, dan versi bahasa Indonesia.

---

## 12. Rencana Pengujian

| Lapisan | Cakupan |
|---|---|
| Unit (Vitest) | `computeDay` untuk 6 kota uji dan berbagai tanggal; konversi zona waktu; perhitungan jendela Dhuha/Tahajud/Witir; `buildAlarmPlan`; pemilihan hadits |
| Properti | Tidak ada event ganda; semua alarm berada di masa depan saat dijadwalkan; hasil hisab monoton wajar; tanggal lokal tidak bergeser |
| Komponen | Toast berurutan, `aria-live`, fokus, hadits RTL, checklist sunnah |
| Integrasi | Handler alarm dengan fake timer: tepat waktu, terlambat ≤ toleransi, terlambat > toleransi, duplikat, startup setelah terlewat, ganti lokasi/pengaturan |
| E2E web | Onboarding, izin ditolak, pilih kota manual, tampilan jadwal, toast + hadits, offline |
| E2E ekstensi | Muat `chrome-unpacked` di Chromium via Playwright; buka popup, atur lokasi manual, picu handler alarm, verifikasi storage dan halaman pengingat |
| Paket ekstensi | `verify:extension:chrome` di CI; muat folder unpacked di profil Chrome bersih, pastikan tidak ada error, service worker aktif, popup terbuka, aset audio ditemukan, dan zip memiliki `manifest.json` di root |
| Desktop widget | Smoke test build Tauri di runner Windows dan macOS: widget tampil, tray berfungsi, jadwal terkirim ke Rust, handler alarm diuji dengan fake clock, audio/notifikasi diuji manual di mesin nyata |
| Manual | Chrome & Edge di Windows/macOS/Linux; Chrome bersih untuk Load unpacked; widget desktop di Windows 10/11 dan macOS 12+ (Intel & Apple Silicon); multi-monitor dan DPI scaling; autostart; browser/aplikasi ditutup; perangkat sleep; volume 0; notifikasi OS dimatikan; Do Not Disturb; audio gagal; jaringan putus |
| Akurasi | Perbandingan dengan jadwal resmi Kemenag untuk kota dan tanggal uji; selisih dicatat dan disetujui |
| Konten | 100% hadits/sunnah ditinjau; validasi skema; cek terjemahan dan atribusi |
| Aksesibilitas | Keyboard-only, screen reader dasar, kontras, zoom 200%, reduced motion |
| Performa | Budget ukuran bundle, waktu render popup, ukuran audio |

Skenario wajib sebelum rilis:

1. Izin lokasi diberikan → jadwal Jakarta tampil dengan WIB → alarm Dzuhur dijadwalkan.
2. Alarm terpicu saat browser terbuka → notifikasi tampil → adzan reguler diputar satu kali → hadits pengingat tersimpan dan tampil setelah toast shalat.
3. Alarm Subuh → aset `adzan-subuh` yang diputar.
4. Browser ditutup melewati waktu Subuh → saat dibuka kembali tidak ada adzan; ringkasan terlewat + satu hadits tampil.
5. Izin lokasi ditolak → pengguna memilih "Kota Makassar" → jadwal memakai WITA.
6. Ganti zona waktu manual → jadwal dan alarm dijadwalkan ulang tanpa duplikat.
7. Tidak ada koneksi → jadwal, konten, dan audio ekstensi tetap berfungsi.
8. Semua permintaan jaringan yang terekam pada test privasi tidak memuat koordinat.
9. Widget desktop berjalan di Windows dan macOS, browser ditutup, lalu alarm Ashar terpicu → notifikasi + adzan + toast shalat + hadits tampil tepat satu kali; mengklik notifikasi membuka halaman pengingat.
10. Folder `dist/extension/chrome-unpacked` dimuat lewat `chrome://extensions/` di profil Chrome bersih → tidak ada error, popup terbuka, lokasi dapat diatur, dan tes adzan berhasil.
11. Widget desktop ditutup ke tray lalu perangkat sleep melewati waktu shalat → setelah bangun, tidak ada adzan yang diputar terlambat; ringkasan terlewat + satu hadits ditampilkan.

---

## 13. Milestone dan Estimasi

Estimasi untuk **1 developer full-stack + 1 peninjau konten paruh waktu + desainer paruh waktu**; total sekitar **10–11 minggu kalender** (46 hari kerja). Jika ada developer kedua untuk aplikasi desktop dan pekerjaan dimulai paralel setelah M1, target dapat ditekan menjadi sekitar **7–8 minggu**. Jika satu orang mengerjakan semuanya, perkirakan 12 minggu. Peninjau konten, lisensi audio, akun developer Apple, dan sertifikat Authenticode berada di jalur kritis dan harus dimulai sejak hari pertama.

| Milestone | Durasi | Deliverable utama | Kriteria keluar |
|---|---|---|---|
| M0 — Kesiapan | 3 hari | Konfirmasi keputusan produk, daftar hadits/sunnah, pencarian lisensi audio, sketsa UI, pengurusan sertifikat signing/notarization | Lisensi audio tersedia atau rencana cadangan jelas; ruang lingkup disetujui; jalur signing disepakati |
| M1 — Inti | 5 hari | `packages/core`, dataset kota, fixture hisab, skema konten | Test unit hisab dan alarm plan lulus; selisih dengan Kemenag dalam ambang batas |
| M2 — Web MVP | 7 hari | Onboarding, jadwal, hitung mundur, sunnah, toast + hadits, pengaturan, PWA | Alur web lengkap dapat dipakai offline setelah kunjungan pertama |
| M3 — Ekstensi MVP | 10 hari | Popup, options, background alarm, notifikasi, offscreen audio, halaman pengingat, artefak `chrome-unpacked/` + zip store | Alarm dan audio berfungsi di Chrome dan Edge; tidak ada duplikasi; folder unpacked berhasil dimuat lewat `chrome://extensions/` di profil Chrome bersih |
| M4 — Widget desktop | 10 hari | Aplikasi Tauri 2 Windows/macOS: widget, tray, scheduler Rust, notifikasi, audio, toast + hadits, skrip build installer/dmg | Widget berfungsi di Windows 10/11 dan macOS 12+; alarm berbunyi saat browser ditutup selama aplikasi berjalan; tidak ada duplikasi |
| M5 — Hardening dan QA | 6 hari | E2E, audit aksesibilitas, uji manual lintas OS, review konten, kebijakan privasi, uji signing/notarization dan instalasi di mesin bersih | Semua skenario wajib lulus; konten 100% disetujui; build publik bertanda tangan dapat dipasang di mesin uji bersih |
| M6 — Beta dan rilis | 5 hari | Beta terbatas (10–20 pengguna), perbaikan, paket store, peluncuran web, rilis GitHub berisi `chrome-unpacked`, zip ekstensi, installer Windows, dan dmg macOS | Tidak ada bug blocker; pengajuan store dilakukan; rencana rollback siap |

---

## 14. Rilis dan Operasi

- **Lingkungan:** preview per pull request untuk web; setiap rilis menghasilkan artefak `dist/extension/chrome-unpacked/`, `pengingat-shalat-chrome-<versi>.zip`, installer Windows, dan dmg macOS yang dapat diunduh dari CI/GitHub Releases; produksi web dirilis dari tag.
- **CI:** lint, typecheck, unit test, validasi konten, build web, ekstensi, dan desktop; `verify:extension:chrome`; E2E; build installer/dmg di runner Windows dan macOS; unggah artefak. Publikasi ke store dilakukan manual setelah persetujuan.
- **Build lokal ekstensi:** artefak `chrome-unpacked` disertakan pada setiap rilis agar penguji dapat memuatnya langsung lewat **Load unpacked** di `chrome://extensions/`; zip store dibuat dari isi folder yang sama.
- **Penandatanganan:** Windows memakai Authenticode; macOS memakai Developer ID + notarization + staple. Kredensial disimpan sebagai secret CI dan hanya dapat diakses job rilis. Uji instalasi di mesin bersih (tanpa toolchain pengembang) sebelum publikasi.
- **Versioning:** semver untuk paket; `version` ekstensi dan aplikasi desktop naik otomatis dari tag; changelog berbahasa Indonesia.
- **Rollback:** web dapat dikembalikan ke deployment sebelumnya; ekstensi dan aplikasi desktop tidak dapat dipaksa turun versi, jadi rilis harus melalui beta. Auto-update desktop belum ada di v1, sehingga pengguna dapat memasang ulang installer versi sebelumnya secara manual bila diperlukan.
- **Operasi konten:** koreksi hadits/sunnah melalui PR dengan peninjau yang sama; rilis patch bila perlu. Perubahan API Chrome dan OS (Windows/macOS) dipantau setiap kuartal.
- **Dukungan pengguna:** tautan laporan bug di halaman pengaturan; diagnostik lokal (tanpa koordinat) dapat disalin pengguna secara manual saat melapor.
- **Metrik pasca-rilis (opsional, tanpa PII):** jumlah instalasi aktif, rasio pengguna yang berhasil mengaktifkan audio, rasio klik notifikasi, dan uninstall feedback dari store. Tidak ada analitik lokasi.

---

## 15. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Browser ditutup atau perangkat tidur saat waktu shalat | Adzan tidak berbunyi | Komunikasikan batasan; rebuild saat startup; ringkasan terlewat; arahkan pengguna PWA untuk mobile |
| Autoplay audio diblokir atau offscreen gagal | Tidak ada suara | Tes audio di onboarding; tombol "Putar Adzan" di notifikasi/halaman pengingat; fallback tanpa mengulang otomatis |
| Alarm Chrome tertunda | Adzan terlambat | Toleransi keterlambatan; hindari alarm periodik; uji lintas OS; jangan menjanjikan ketepatan detik |
| Izin lokasi ditolak atau tidak akurat | Lokasi salah | Pilihan kota manual; tampilkan akurasi; label perkiraan; mudah memperbarui lokasi |
| Jadwal berbeda dari Kemenag | Ketidakpercayaan pengguna | Preset dan ihtiyat terverifikasi; koreksi menit; uji fixture; disclaimer |
| Hadits salah sumber/terjemahan | Masalah serius | Kurasi ketat, reviewer ahli, validasi CI, hindari hadits lemah/palsu, koreksi cepat |
| Lisensi audio belum didapat | Rilis tertunda | Mulai hari pertama; siapkan audio placeholder untuk pengembangan; jangan rilis tanpa lisensi |
| Store menolak karena izin | Rilis tertunda | Izin minimum, tanpa host permission, kebijakan privasi, justifikasi izin, pre-review store |
| Notifikasi terlalu sering | Pengguna kesal/uninstall | Pre-reminder default nonaktif, satu hadits per event, tidak ada toast beruntun, mudah dimatikan |
| Scope creep (kiblat, live stream, CMS) | Jadwal molor | Kunci non-goals; semua permintaan baru masuk backlog v1.1+ |
| Harapan "widget" berbeda (native OS vs mengambang) | Ketidaksesuaian ekspektasi | Definisikan tegas di UI dan dokumen: v1 widget mengambang Tauri; widget native Windows Widgets Board/WidgetKit masuk roadmap dan diestimasi terpisah |
| Sertifikat signing/notarization belum tersedia | Rilis desktop tertunda atau diblokir macOS | Mulai pengurusan di M0, siapkan budget akun Apple Developer, uji notarization di M4/M5, siapkan build internal tanpa tanda tangan untuk pengujian |
| Aplikasi desktop ditutup saat waktu shalat | Alarm tidak berbunyi | Tampilkan batasan di UI; sarankan autostart dan biarkan berjalan di tray; jangan mengklaim pengganti alarm native |
| `chrome-unpacked` gagal dimuat atau zip ditolak store | Pengujian lokal/rilis ekstensi gagal | Skrip verifikasi di CI, manifest di root, tanpa URL dev server, uji muat di profil Chrome bersih setiap rilis |
| Zona waktu salah | Ibadah salah waktu | `tz-lookup` + override manual + fixture lintas zona + uji perjalanan |

---

## 16. Definisi Selesai (Definition of Done)

- [ ] Onboarding web, ekstensi, dan desktop selesai; izin diminta dengan konteks yang jelas dan penolakan izin tidak memblokir penggunaan.
- [ ] Jadwal lengkap tampil untuk lokasi GPS maupun kota manual, dengan zona waktu yang benar.
- [ ] Lima alarm fardhu, notifikasi, dan adzan bekerja di Chrome dan Edge saat browser aktif; Subuh memakai aset adzan Subuh.
- [ ] Tidak ada notifikasi/audio ganda pada pengujian; alarm terlewat tidak diputar ulang.
- [ ] Toast shalat diikuti toast hadits dengan teks Arab, terjemahan, sumber, dan derajat; hadits lengkap tersedia di halaman pengingat.
- [ ] Minimal 24 hadits dan 9–12 kelompok sunnah berstatus `approved` dan lolos validasi CI.
- [ ] Mode offline bekerja untuk jadwal, konten, dan audio ekstensi serta widget desktop.
- [ ] Folder `dist/extension/chrome-unpacked/` berhasil dimuat lewat `chrome://extensions/` di profil Chrome bersih tanpa error; zip store memiliki `manifest.json` di root.
- [ ] Widget desktop tampil di Windows 10/11 dan macOS 12+, dapat selalu di atas dan bersembunyi ke tray; alarm, adzan, toast shalat, dan hadits berfungsi saat browser ditutup selama aplikasi desktop berjalan.
- [ ] Build publik desktop bertanda tangan/notarized dan dapat dipasang di mesin bersih; batasan alarm saat aplikasi ditutup dijelaskan di UI.
- [ ] Audit privasi memastikan tidak ada koordinat yang dikirim melalui jaringan.
- [ ] Audit aksesibilitas dasar dan uji manual lintas OS lulus.
- [ ] Kebijakan privasi, disclaimer, atribusi lisensi, materi store, dan rencana rollback siap.

---

## 17. Roadmap Pasca-v1

| Prioritas | Fitur |
|---|---|
| Next | Dukungan Firefox; widget native Windows 11 Widgets Board (WinUI 3/MSIX) dan macOS WidgetKit (SwiftUI/App Group); ekspor/impor setelan JSON; pengingat sunnah opsional |
| Next | Auto-update aplikasi desktop; distribusi Microsoft Store/Mac App Store; konten hadits lebih banyak + pencarian/tag; bahasa Inggris; mode Ramadan |
| Later | Sinkronisasi akun opsional (setelan non-sensitif); notifikasi push mobile via backend; CMS konten dengan alur review |
| Later | Kompas kiblat, jadwal puasa, dan integrasi kalender; siaran live Makkah bila lisensi dan infrastruktur tersedia |

---

## 18. Keputusan yang Perlu Dikonfirmasi Sebelum M1

| Keputusan | Rekomendasi default | Dampak jika berubah |
|---|---|---|
| Browser yang wajib didukung saat rilis | Chrome + Edge desktop | Menambah Firefox/Safari memperbesar pekerjaan audio dan pengujian |
| Bentuk widget desktop | Widget mengambang lintas platform via Tauri 2 di v1; widget native OS di roadmap | Widget native Windows Widgets Board/macOS WidgetKit menambah pekerjaan kode native (WinUI 3/MSIX, SwiftUI/WidgetKit) dan pengujian terpisah |
| Sertifikat signing dan akun developer | Siapkan Authenticode serta Apple Developer ID + notarization sebelum beta | Tanpa itu pengguna melihat peringatan keamanan dan macOS memblokir aplikasi |
| Metode distribusi desktop | Installer langsung dari situs (exe/msi, dmg) di v1; store native ditunda | Menentukan pekerjaan packaging, review store, dan auto-update |
| Lokasi artefak ekstensi lokal | `dist/extension/chrome-unpacked/` untuk Load unpacked; zip store terpisah | Menjadi acuan CI, dokumentasi pengujian, dan proses unggah |
| Sumber dan lisensi audio adzan Makkah | Rekaman berlisensi, dua varian (reguler dan Subuh) | Menentukan biaya, atribusi, dan jadwal rilis |
| Peninjau konten hadits/sunnah | Satu ahli yang disetujui pemilik produk | Menjadi gate kualitas dan kecepatan rilis konten |
| Kriteria hisab Kemenag dan nilai ihtiyat | Preset kustom + koreksi yang diverifikasi | Mengubah hasil jadwal dan ekspektasi pengguna |
| Nama produk dan domain | "Pengingat Shalat" / domain contoh | Branding, materi store, dan aset |
| Analitik produk | Nonaktif di v1; evaluasi setelah rilis | Menambah pertimbangan privasi dan persetujuan pengguna |
| Pre-reminder sebelum adzan | Nonaktif secara default | Menambah notifikasi; dapat mengganggu jika terlalu agresif |

---

*Dokumen ini adalah living document. Setiap perubahan ruang lingkup, metode hisab, atau kebijakan konten harus dicatat di changelog dokumen ini dan disetujui pemilik produk.*
