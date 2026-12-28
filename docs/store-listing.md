# Materi Toko Ekstensi (Chrome Web Store / Edge Add-ons)

Draf materi listing untuk penerbitan. Versi: 0.1.0.

## Nama

Pengingat Shalat

## Ringkasan singkat (≤132 karakter)

Pengingat jadwal shalat Indonesia: hitung mundur, notifikasi, audio adzan Makkah, dan hadits pengingat.

## Deskripsi panjang

Pengingat Shalat membantu Anda mengikuti shalat tepat waktu sesuai lokasi Anda.

Fitur:
- Hitung mundur ke waktu shalat berikutnya di popup.
- Notifikasi sistem saat waktu shalat dan (opsional) beberapa menit sebelumnya.
- Audio adzan rekaman Masjidil Haram (Subuh & reguler) — dapat dimatikan.
- Hadits pengingat setiap kali waktu shalat tiba, dari koleksi yang ditinjau.
- Jadwal lengkap: Imsak, Subuh, Terbit, Dhuha, Dzuhur, Ashar, Maghrib, Isya.
- Metode hisab preset Kemenag RI (Subuh 20°, Isya 18°), koreksi menit ihtiyat.
- 100% lokal: lokasi dan setelan tidak pernah dikirim ke server mana pun.

Catatan: jadwal merupakan hasil hisab dan dapat berbeda 1–2 menit dari jadwal
resmi; utamakan jadwal Kemenag setempat.

## Single purpose

Menampilkan pengingat jadwal shalat sesuai lokasi pengguna, termasuk notifikasi,
audio adzan, dan hadits pengingat.

## Justifikasi izin (untuk formulir review)

- `storage`: menyimpan lokasi dan preferensi pengguna secara lokal.
- `alarms`: menjadwalkan alarm satu kali untuk setiap waktu shalat.
- `notifications`: menampilkan notifikasi saat waktu shalat/pre-reminder tiba.
- `offscreen`: memutar audio adzan ketika popup tertutup.
- `geolocation`: opsional, hanya saat pengguna menekan tombol lokasi otomatis.

Tidak ada izin `tabs`, host permission, atau `<all_urls>`. Ekstensi tidak
menyuntikkan konten ke situs web lain.

## Privasi

- Data tidak dijual/dibagikan; tidak ada server; tidak ada analitik.
- Kebijakan privasi: tautkan `docs/privacy-policy.md` (sajikan sebagai halaman web).
- Deklarasi: "Data tidak digunakan atau ditransfer di luar fungsionalitas utama produk."

## Aset visual (perlu dibuat sebelum submit)

- [ ] Ikon 128×128 (sudah ada: `apps/extension/public/icons/icon-128.png`)
- [ ] Screenshot 1280×800 atau 640×400 ×1–5 (popup, options, reminder, hadits)
- [ ] Marquee/promo kecil (opsional)
- [ ] Video demo (opsional)

## Checklist pra-rilis

- [ ] Lisensi audio adzan terverifikasi (lihat `docs/licenses.md`) — **blokir rilis**
- [ ] Peninjauan ahli konten keagamaan (lihat `docs/content-governance.md`) — **blokir rilis**
- [ ] Uji instalasi di Chrome & Edge versi stable
- [ ] Kebijakan privasi di-Hosting (mis. GitHub Pages) dan URL-nya diisi