// Konversi waktu berbasis IANA zone tanpa dependensi eksternal.
// Semua fungsi murni dan deterministik.

const TZ_CACHE = new Map<string, { stdOffset: number; dstOffset: number; tz: string }>();

function zoneInfo(timeZone: string, date: Date) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) parts[p.type] = p.value;
  const asUtc = Date.UTC(
    +parts.year, +parts.month - 1, +parts.day,
    parts.hour === '24' ? 0 : +parts.hour, +parts.minute, +parts.second,
  );
  const offsetMs = asUtc - date.getTime();
  let info = TZ_CACHE.get(timeZone);
  if (!info) {
    info = { stdOffset: offsetMs, dstOffset: offsetMs, tz: timeZone };
    TZ_CACHE.set(timeZone, info);
  }
  // Offset terbesar dalam setahun = DST; terkecil = standar.
  info.dstOffset = Math.max(info.dstOffset, offsetMs);
  info.stdOffset = Math.min(info.stdOffset, offsetMs);
  return info;
}

/** Offset zona (ms) berlaku pada instant tertentu. */
export function tzOffsetMs(timeZone: string, instant: Date): number {
  const info = zoneInfo(timeZone, instant);
  // Iterasi sekali untuk konsistensi di batas transisi.
  const guess = instant.getTime() - info.dstOffset;
  const check = zoneInfo(timeZone, new Date(guess));
  return Math.abs(check.dstOffset - info.dstOffset) < Math.abs(check.stdOffset - info.dstOffset)
    ? check.dstOffset : check.stdOffset;
}

/** "YYYY-MM-DD" tanggal lokal di zona tertentu untuk instant UTC. */
export function localDate(timeZone: string, instant: Date): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  return fmt.format(instant);
}

/** "HH:mm" waktu lokal di zona tertentu. */
export function localTime(timeZone: string, instant: Date): string {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', hour12: false,
  });
  return fmt.format(instant);
}

/**
 * Instant UTC dari komponen tanggal-waktu lokal di zona tertentu.
 * Menangani DST dengan koreksi sekali jalan (zone Indonesia tanpa DST).
 */
export function zonedTimeToUtc(
  timeZone: string,
  y: number, m: number, d: number, hour: number, minute: number, second = 0,
): Date {
  const naive = Date.UTC(y, m - 1, d, hour, minute, second);
  const offset = tzOffsetMs(timeZone, new Date(naive));
  const utc = naive - offset;
  // Koreksi bila offset berubah di sekitar transisi.
  const offset2 = tzOffsetMs(timeZone, new Date(utc));
  if (offset2 !== offset) return new Date(naive - offset2);
  return new Date(utc);
}

/** Komponen tanggal lokal dari instant. */
export function localDateParts(timeZone: string, instant: Date) {
  const [y, m, d] = localDate(timeZone, instant).split('-').map(Number);
  return { year: y, month: m, day: d };
}

/** Tambah hari pada "YYYY-MM-DD". */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
