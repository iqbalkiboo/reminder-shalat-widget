import { CalculationParameters, Madhab, PrayerTimes } from 'adhan';
import type { LocationState, PrayerEvent, PrayerKey, ReminderSettings } from './types';
import { FARDHU } from './types';
import {
  addDays, localDate, localDateParts, localTime, zonedTimeToUtc,
} from './time';

/** Preset hisab per metode. Kemenag: Fajr 20°, Isya 18° (sesuai rencana 7.2). */
function paramsFor(settings: ReminderSettings): CalculationParameters {
  switch (settings.calculationMethod) {
    case 'mwl':
      return new CalculationParameters('MuslimWorldLeague', 18, 17);
    case 'umm-al-qura':
      return new CalculationParameters('UmmAlQura', 18.5, 18);
    case 'kemenag':
    default:
      // Preset kustom mendekati Kemenag RI: Fajr 20°, Isya 18°.
      return new CalculationParameters('Other', 20, 18);
  }
}

function prayerTimesFor(date: Date, loc: LocationState, settings: ReminderSettings) {
  const params = paramsFor(settings);
  params.madhab = settings.asrMadhhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  return new PrayerTimes(
    { latitude: loc.latitude, longitude: loc.longitude },
    date,
    params,
  );
}

const MIN = 60_000;

/**
 * Hitung seluruh event untuk satu tanggal lokal ("YYYY-MM-DD") di zona lokasi.
 * Semua instant disimpan sebagai UTC; tampilan lokal lewat localTime.
 */
export function computeDay(
  localDateString: string,
  location: LocationState,
  settings: ReminderSettings,
): PrayerEvent[] {
  const tz = location.timezone;
  const [y, m, d] = localDateString.split('-').map(Number);
  // Titik tengah hari lokal untuk mengambil times hari tersebut.
  const noon = zonedTimeToUtc(tz, y, m, d, 12, 0);
  const pt = prayerTimesFor(noon, location, settings);
  const adj = (k: PrayerKey) => (settings.adjustments[k] ?? 0) * MIN;

  const mk = (prayer: PrayerKey, at: Date, kind: PrayerEvent['kind'], adhanEnabled: boolean): PrayerEvent => ({
    id: `${localDateString}:${prayer}`,
    prayer,
    at: at.toISOString(),
    atLocal: localTime(tz, at),
    timezone: tz,
    kind,
    adhanEnabled,
    preReminderAt: adhanEnabled && settings.preReminderMinutes > 0
      ? new Date(at.getTime() - settings.preReminderMinutes * MIN).toISOString()
      : undefined,
  });

  const events: PrayerEvent[] = [];
  const fajr = pt.fajr;
  const sunrise = pt.sunrise;
  const dhuhr = pt.dhuhr;
  const asr = pt.asr;
  const maghrib = pt.maghrib;
  const isha = pt.isha;

  // Imsak: Fajr - N menit (default 10).
  const imsak = new Date(fajr.getTime() - settings.imsakMinutesBefore * MIN);
  events.push(mk('imsak', imsak, 'info', false));
  events.push(mk('fajr', fajr, 'obligatory', true));
  events.push(mk('sunrise', sunrise, 'info', false));

  // Dhuha: jendela Syuruq+15m hingga Dzuhur-5m; event ditandai di awal jendela.
  const dhuhaStart = new Date(sunrise.getTime() + 15 * MIN);
  if (dhuhaStart < dhuhr) {
    events.push(mk('dhuha', dhuhaStart, 'sunnah-window', false));
  }

  for (const key of ['dhuhr', 'asr', 'maghrib', 'isha'] as const) {
    const at = { dhuhr, asr, maghrib, isha }[key];
    events.push(mk(key, new Date(at.getTime() + adj(key)), 'obligatory', true));
  }

  // Terapkan adjustment fajr (fardhu lain sudah memakai adj di atas).
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.kind === 'obligatory' && e.prayer === 'fajr') {
      const at = new Date(fajr.getTime() + adj('fajr'));
      events[i] = mk('fajr', at, 'obligatory', true);
    }
  }

  // Tahajud & Witir: jendela malam dari Maghrib ke Subuh berikutnya.
  const tomorrow = addDays(localDateString, 1);
  const nextFajr = prayerTimesFor(
    zonedTimeToUtc(tz, ...tomorrow.split('-').map(Number) as [number, number, number], 12, 0),
    location, settings,
  ).fajr;
  const night = nextFajr.getTime() - maghrib.getTime();
  // Sepertiga malam terakhir: mulai Maghrib + (2/3 malam).
  const tahajudStart = new Date(maghrib.getTime() + Math.round((night * 2) / 3));
  const witirStart = new Date(isha.getTime() + 60 * MIN);
  for (const [id, at] of [['tahajud', tahajudStart], ['witir', witirStart]] as const) {
    events.push({
      id: `${localDateString}:${id}`,
      prayer: 'isha',
      at: at.toISOString(),
      atLocal: localTime(tz, at),
      timezone: tz,
      kind: 'sunnah-window',
      adhanEnabled: false,
    });
  }

  // Sortir berdasarkan waktu; id unik dengan sufiks bila perlu.
  events.sort((a, b) => a.at.localeCompare(b.at));
  const seen = new Map<string, number>();
  for (const e of events) {
    const n = seen.get(e.id) ?? 0;
    seen.set(e.id, n + 1);
    if (n > 0) e.id = `${e.id}#${n}`;
  }
  return events;
}

/**
 * Bangun rencana alarm: hanya event fardhu dengan alarm adzan
 * dan pre-reminder yang waktunya masih di masa depan.
 * Maks `limit` event terdekat (default 10) sesuai rencana 7.3.
 */
export function buildAlarmPlan(
  events: PrayerEvent[],
  now: Date,
  limit = 10,
): { name: string; at: Date }[] {
  const specs: { name: string; at: Date; sort: number }[] = [];
  for (const e of events) {
    const at = new Date(e.at);
    if (at.getTime() <= now.getTime()) continue;
    if (e.preReminderAt) {
      const pre = new Date(e.preReminderAt);
      if (pre.getTime() > now.getTime()) {
        specs.push({ name: `pre:${e.id}`, at: pre, sort: pre.getTime() });
      }
    }
    if (e.adhanEnabled) {
      specs.push({ name: `adhan:${e.id}`, at, sort: at.getTime() });
    }
  }
  specs.sort((a, b) => a.sort - b.sort);
  return specs.slice(0, limit).map(({ name, at }) => ({ name, at }));
}

/**
 * Pilih hadits pengingat secara deterministik dari eventId.
 * Hindari hadits yang ada di recentIds; fallback ke seluruh daftar approved.
 */
export function selectReminderHadith<T extends { id: string; status: string; tags: string[] }>(
  eventId: string,
  prayer: PrayerKey,
  recentIds: string[],
  approved: T[],
): T | undefined {
  const pool = approved.filter((h) => !recentIds.includes(h.id));
  const candidates = pool.length > 0 ? pool : approved;
  if (candidates.length === 0) return undefined;
  // Hash sederhana dari eventId + tag konteks.
  let hash = 0;
  const seed = `${eventId}:${prayer}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return candidates[hash % candidates.length];
}

export { FARDHU };
