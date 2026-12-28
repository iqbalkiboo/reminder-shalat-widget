// Jadwal puasa sunnah/wajib berbasis kalender Hijriah (Umm al-Qura via Intl).
// Catatan: awal bulan Hijriah di Indonesia ditetapkan Kemenag (sidang isbat) dan bisa
// berbeda 1 hari dari perhitungan ini. Anggap hasilnya perkiraan.

export const HIJRI_MONTHS = [
  'Muharram', 'Safar', "Rabiul Awal", "Rabiul Akhir", 'Jumadil Awal', 'Jumadil Akhir',
  'Rajab', "Sya'ban", 'Ramadan', 'Syawal', "Dzulqa'dah", 'Dzulhijjah',
] as const;

export interface HijriDate { year: number; month: number; day: number }

export type FastingKind =
  | 'ramadan' | 'arafah' | 'tasua' | 'asyura' | 'ayyamul-bidh' | 'syawal' | 'monday' | 'thursday';

export interface FastingItem { kind: FastingKind; label: string; wajib?: boolean }

export interface FastingDay {
  /** YYYY-MM-DD (kalender Masehi, tanggal lokal). */
  date: string;
  hijri: HijriDate;
  items: FastingItem[];
}

const HIJRI_FMT = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
  day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC',
});

/** Tanggal Hijriah untuk tanggal Masehi `YYYY-MM-DD`. */
export function toHijri(dateStr: string): HijriDate {
  const parts: Record<string, string> = {};
  for (const p of HIJRI_FMT.formatToParts(new Date(`${dateStr}T12:00:00Z`))) parts[p.type] = p.value;
  return { year: +parts.year, month: +parts.month, day: +parts.day };
}

export function formatHijri(h: HijriDate): string {
  return `${h.day} ${HIJRI_MONTHS[h.month - 1]} ${h.year} H`;
}

function weekdayOf(dateStr: string): number {
  return new Date(`${dateStr}T12:00:00Z`).getUTCDay(); // 0 = Minggu
}

/** Puasa yang dianjurkan/wajib pada tanggal tersebut (kosong bila tidak ada). */
export function fastingFor(dateStr: string): FastingDay {
  const h = toHijri(dateStr);
  const items: FastingItem[] = [];
  const dow = weekdayOf(dateStr);

  // Hari yang diharamkan berpuasa: 1 Syawal dan hari tasyrik (11-13 Dzulhijjah) + 10 Dzulhijjah.
  const forbidden = (h.month === 10 && h.day === 1) || (h.month === 12 && h.day >= 10 && h.day <= 13);

  if (h.month === 9) {
    items.push({ kind: 'ramadan', label: 'Puasa Ramadan', wajib: true });
  } else if (!forbidden) {
    if (h.month === 12 && h.day === 9) items.push({ kind: 'arafah', label: 'Puasa Arafah' });
    if (h.month === 1 && h.day === 9) items.push({ kind: 'tasua', label: "Puasa Tasu'a" });
    if (h.month === 1 && h.day === 10) items.push({ kind: 'asyura', label: 'Puasa Asyura' });
    if (h.day >= 13 && h.day <= 15) items.push({ kind: 'ayyamul-bidh', label: 'Ayyamul Bidh' });
    if (h.month === 10 && h.day >= 2) items.push({ kind: 'syawal', label: 'Puasa 6 hari Syawal' });
    if (dow === 1) items.push({ kind: 'monday', label: 'Puasa Senin' });
    if (dow === 4) items.push({ kind: 'thursday', label: 'Puasa Kamis' });
  }
  return { date: dateStr, hijri: h, items };
}

function addDays(dateStr: string, n: number): string {
  return new Date(new Date(`${dateStr}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
}

/** `count` hari puasa terdekat mulai dari `fromDate` (inklusif). */
export function upcomingFasting(fromDate: string, count = 3, horizonDays = 400): FastingDay[] {
  const out: FastingDay[] = [];
  for (let i = 0; i < horizonDays && out.length < count; i++) {
    const day = fastingFor(addDays(fromDate, i));
    if (day.items.length > 0) out.push(day);
  }
  return out;
}

/** Selisih hari kalender dari `fromDate` ke `date` (0 = hari ini). */
export function daysBetween(fromDate: string, date: string): number {
  return Math.round(
    (new Date(`${date}T12:00:00Z`).getTime() - new Date(`${fromDate}T12:00:00Z`).getTime()) / 86_400_000,
  );
}

/** Teks relatif: "Hari ini", "Besok", "3 hari lagi". */
export function relativeDay(fromDate: string, date: string): string {
  const d = daysBetween(fromDate, date);
  if (d === 0) return 'Hari ini';
  if (d === 1) return 'Besok';
  return `${d} hari lagi`;
}
