import { Link } from 'react-router-dom';

export function Privacy() {
  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold text-primary-dark">Kebijakan Privasi</h1>
      <Link to="/" className="text-sm text-primary underline">← Kembali</Link>

      <section className="mt-4 space-y-3 text-sm leading-relaxed text-ink">
        <p>
          Pengingat Shalat menghormati privasi Anda. Aplikasi ini tidak memiliki server
          dan tidak mengirim data pribadi ke pihak mana pun.
        </p>
        <h2 className="pt-2 font-semibold text-primary-dark">Data yang diproses</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Lokasi</b> — hanya jika Anda menekan tombol lokasi/GPS atau memilih kota. Koordinat dipakai di perangkat untuk menghitung jadwal shalat dan menentukan zona waktu.</li>
          <li><b>Pengaturan</b> — metode hisab, koreksi menit, volume audio, status notifikasi, dan preferensi lain.</li>
          <li><b>Riwayat lokal</b> — daftar hadits pengingat terakhir agar tidak berulang dan daftar centang amalan sunnah harian.</li>
        </ul>
        <h2 className="pt-2 font-semibold text-primary-dark">Penyimpanan &amp; pengiriman</h2>
        <p>
          Semua data disimpan di perangkat Anda (localStorage pada web, chrome.storage.local
          pada ekstensi, dan berkas setelan lokal pada widget desktop). Tidak ada permintaan
          jaringan yang mengirim koordinat atau data lain. Konten hadits dan jadwal kota
          tertanam di dalam aplikasi.
        </p>
        <h2 className="pt-2 font-semibold text-primary-dark">Izin ekstensi</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>storage</b> — menyimpan lokasi &amp; pengaturan secara lokal.</li>
          <li><b>alarms</b> — menjadwalkan pengingat waktu shalat.</li>
          <li><b>notifications</b> — menampilkan notifikasi saat waktu shalat tiba.</li>
          <li><b>offscreen</b> — memutar audio adzan di latar belakang.</li>
          <li><b>geolocation</b> — opsional, hanya saat Anda meminta lokasi otomatis.</li>
        </ul>
        <p>
          Ekstensi tidak meminta akses ke tab, riwayat penjelajahan, maupun konten situs web lain.
        </p>
        <h2 className="pt-2 font-semibold text-primary-dark">Menghapus data</h2>
        <p>
          Hapus data situs melalui pengaturan browser, hapus ekstensi, atau hapus berkas
          setelan widget desktop untuk menghapus seluruh data yang tersimpan.
        </p>
        <h2 className="pt-2 font-semibold text-primary-dark">Konten keagamaan</h2>
        <p>
          Jadwal merupakan hasil hisab dan dapat berbeda satu-dua menit dari jadwal resmi.
          Hadits disajikan sebagai pengingat dengan menyebutkan sumber; tetap utamakan
          bimbingan guru/ulama setempat.
        </p>
      </section>
    </main>
  );
}
