# Tata Kelola Konten (Hadits & Sunnah)

Rujukan: `IMPLEMENTATION_PLAN.md` §8 dan §11.1.

## Status konten

| Dataset | Jumlah | Status | Catatan |
|---|---|---|---|
| Hadits | 29 | `approved` | Rujukan artikel Mozaik Inilah "Hadis Pendek dan Artinya" (diambil 23 Des 2026). Artikel #29 ("Ash-shalah 'imadud-diin") **dikecualikan** karena atribusi tidak akurat. |
| Sunnah | 10 | `draft` | Menunggu peninjau ahli + hadits bukti yang disetujui. |
| Kota | 24 | aktif | MVP; target rencana: seluruh kabupaten/kota Indonesia. |

## Aturan governance (ditegakkan oleh `pnpm validate:content`)

1. Hanya item berstatus `approved` yang ditampilkan di UI (web, ekstensi, desktop).
2. Hadits `approved` wajib punya:
   - `reviewedBy` non-kosong dan bukan `PENDING_REVIEW`;
   - `reviewedAt` berformat ISO date (`YYYY-MM-DD`);
   - teks Arab dan terjemahan Indonesia non-trivial.
3. `evidenceHadithIds` sunnah wajib merujuk hadits yang **ada dan approved**.
4. Sunnah `approved` wajib punya minimal satu hadits bukti.
5. Terjemahan Indonesia ditulis sendiri (parafrasa), bukan salinan verbatim
   terjemahan berhak-cipta.
6. Hadits lemah/didak/disengkan periwayatannya tidak boleh masuk (contoh:
   artikel #29 di atas).

## Derajat (grade)

- HR. Bukhari/Muslim → `sahih`.
- Dinilai sahih oleh Ibnu Hibban/Al-Albani → `sahih` (dicatat di `gradeSource`).
- HR. At-Tirmidzi → `hasan` (kecuali dinilai lain).
- HR. Ahmad/Abu Daud/At-Thabrani tanpa penilaian eksplisit → `hasan`, dengan
  `gradeSource` diawali `Rujukan: Mozaik Inilah (...)`.

## Tindakan yang masih dibutuhkan

- [ ] **Peninjauan ahli (ustadz) nyata** — saat ini `reviewedBy` adalah
      "Tim Pengembang Pengingat Shalat (rujukan: Mozaik Inilah)". Ganti dengan
      nama peninjau + tanggal saat review manusia dilakukan.
- [ ] Menambahkan hadits bukti untuk sunnah (qobliyah subuh, dhuha, dzikir pagi,
      witir, dll.) agar 9–12 sunnah dapat di-`approved` (target DoD §11.1).
- [ ] Perluasan dataset kota dari 24 → seluruh kabupaten/kota.
- [ ] Pembandingan jadwal vs jadwal resmi Kemenag untuk 6 kota uji (§7.2).