import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  computeDay, localDate, selectReminderHadith, type LocationState, type PrayerEvent,
  type ReminderSettings,
} from '@pengingat-shalat/core';
import { hadiths, sunnah } from '@pengingat-shalat/content';
import { useCountdown } from '../store';
import { ReminderToasts } from '../components/ReminderToasts';

const LABELS: Record<string, string> = {
  imsak: 'Imsak', fajr: 'Subuh', sunrise: 'Terbit', dhuha: 'Dhuha',
  dhuhr: 'Dzuhur', asr: 'Ashar', maghrib: 'Maghrib', isha: 'Isya',
};
const APPROVED_HADITHS = hadiths.filter((h) => h.status === 'approved');
const APPROVED_SUNNAH = sunnah.filter((s) => s.status === 'approved');

interface Props {
  location: LocationState;
  settings: ReminderSettings;
}

function readHandled(): Set<string> {
  try {
    const raw = localStorage.getItem('notifiedEvents.v1');
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function Home({ location, settings }: Props) {
  const today = localDate(location.timezone, new Date());
  const events = useMemo(
    () => computeDay(today, location, settings),
    [today, location, settings],
  );

  const now = new Date();
  const next = events.find((e) => e.kind === 'obligatory' && new Date(e.at) > now)
    ?? events.find((e) => new Date(e.at) > now);
  const countdown = useCountdown(next ? new Date(next.at) : null);
  const [missed, setMissed] = useState<string[]>([]);

  // Ringkasan shalat terlewat saat aplikasi dibuka setelah waktunya lewat (§7.6).
  useEffect(() => {
    const handled = readHandled();
    const t = Date.now();
    const lateMs = settings.lateToleranceMinutes * 60_000;
    const missedEvents = events.filter((e) =>
      e.kind === 'obligatory' && !handled.has(e.id)
      && t - new Date(e.at).getTime() > lateMs);
    if (missedEvents.length === 0) return;
    for (const e of missedEvents) handled.add(e.id);
    localStorage.setItem('notifiedEvents.v1', JSON.stringify([...handled].slice(-80)));
    setMissed(missedEvents.map((e) => `${LABELS[e.prayer]} (${e.atLocal})`));
  }, [events, settings.lateToleranceMinutes]);

  const todayHadith = useMemo(
    () => selectReminderHadith(`${today}:today`, next?.prayer ?? 'dhuhr', [], APPROVED_HADITHS),
    [today, next?.prayer],
  );
  const relatedSunnah = next
    ? APPROVED_SUNNAH.filter((s) => s.contexts.includes(next.prayer))
    : [];

  return (
    <main className="mx-auto max-w-md p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-primary-dark">Pengingat Shalat</h1>
          <p className="text-sm text-ink-soft">
            {location.label} · {location.timezone.replace('Asia/', '')}
          </p>
        </div>
        <Link to="/pengaturan" className="text-sm text-primary underline">Pengaturan</Link>
      </header>

      {missed.length > 0 && (
        <section className="mt-4 rounded-xl border border-accent bg-accent-light p-3 text-sm text-primary-dark" role="status">
          <b>Shalat terlewat:</b> {missed.join(', ')}. Semoga Allah memudahkan Anda menunaikannya.
        </section>
      )}

      {next && (
        <section className="mt-6 rounded-2xl bg-primary p-6 text-white" aria-live="polite">
          <p className="text-sm opacity-90">Shalat berikutnya</p>
          <p className="text-3xl font-bold">{LABELS[next.prayer]}</p>
          <p className="text-lg">{next.atLocal} {tzAbbr(location.timezone)}</p>
          {countdown && (
            <p className="mt-2 font-mono text-2xl tabular-nums" aria-label="Hitung mundur">
              {String(countdown.h).padStart(2, '0')}:
              {String(countdown.m).padStart(2, '0')}:
              {String(countdown.s).padStart(2, '0')}
            </p>
          )}
        </section>
      )}

      <section className="mt-6">
        <h2 className="font-semibold">Jadwal hari ini</h2>
        <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
          {events
            .filter((e) => !e.id.includes('tahajud') && !e.id.includes('witir'))
            .map((e) => <ScheduleRow key={e.id} event={e} />)}
        </ul>
        <p className="mt-3 text-xs text-ink-soft">
          Jadwal merupakan hasil hisab dan dapat berbeda satu-dua menit.
          Utamakan jadwal resmi Kemenag/kemenag daerah.
        </p>
      </section>

      {relatedSunnah.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">Amalan sunnah menjelang {LABELS[next?.prayer ?? '']}</h2>
          <ul className="mt-2 space-y-2">
            {relatedSunnah.map((s) => (
              <li key={s.id} className="rounded-xl border border-line bg-surface p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{s.title}</span>
                  {s.rakats && <span className="text-sm text-primary">{s.rakats}</span>}
                </div>
                <p className="mt-1 text-sm text-ink-soft">{s.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {todayHadith && (
        <section className="mt-6 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Hadits hari ini</h2>
            <Link to="/hadits" className="text-xs text-primary underline">Semua hadits</Link>
          </div>
          <p lang="ar" dir="rtl" className="mt-3 text-xl leading-relaxed text-primary-dark">
            {todayHadith.arabic}
          </p>
          <p className="mt-2 text-sm">“{todayHadith.translationId}”</p>
          <p className="mt-2 text-xs text-ink-soft">
            {todayHadith.source.collection}
            {todayHadith.source.number ? ` no. ${todayHadith.source.number}` : ''} · {todayHadith.grade}
          </p>
        </section>
      )}

      <nav className="mt-6 flex gap-3">
        <Link to="/sunnah" className="flex-1 rounded-lg border border-primary px-4 py-2 text-center text-primary hover:bg-primary-light">
          Amalan Sunnah
        </Link>
        <Link to="/hadits" className="flex-1 rounded-lg border border-primary px-4 py-2 text-center text-primary hover:bg-primary-light">
          Hadits
        </Link>
      </nav>

      <footer className="mt-8 flex items-center justify-between text-xs text-ink-soft">
        <span>Data lokasi &amp; setelan tersimpan lokal di perangkat.</span>
        <Link to="/privasi" className="text-primary underline">Privasi</Link>
      </footer>

      <ReminderToasts events={events} location={location} settings={settings} />
    </main>
  );
}

function ScheduleRow({ event }: { event: PrayerEvent }) {
  return (
    <li>
      <Link
        to={`/pengingat?event=${encodeURIComponent(event.id)}`}
        className={`flex items-center justify-between px-4 py-2.5 hover:bg-primary-light ${
          event.kind === 'obligatory' ? 'font-medium' : 'text-ink-soft'
        }`}
      >
        <span>{LABELS[event.prayer]}</span>
        <span className="tabular-nums">{event.atLocal} ›</span>
      </Link>
    </li>
  );
}

function tzAbbr(timezone: string): string {
  const fmt = new Intl.DateTimeFormat('id-ID', { timeZone: timezone, timeZoneName: 'short' });
  const parts = fmt.formatToParts(new Date());
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
}
