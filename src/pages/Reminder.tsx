import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  computeDay, selectReminderHadith, type LocationState, type ReminderSettings,
} from '@pengingat-shalat/core';
import { hadiths, sunnah } from '@pengingat-shalat/content';
import { playAdzan, stopAdzan } from '../lib/audio';

const LABELS: Record<string, string> = {
  imsak: 'Imsak', fajr: 'Subuh', sunrise: 'Terbit', dhuha: 'Dhuha',
  dhuhr: 'Dzuhur', asr: 'Ashar', maghrib: 'Maghrib', isha: 'Isya',
};
const APPROVED_HADITHS = hadiths.filter((h) => h.status === 'approved');
const APPROVED_SUNNAH = sunnah.filter((s) => s.status === 'approved');
const HISTORY_KEY = 'hadithHistory.v1';

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface Props {
  location: LocationState;
  settings: ReminderSettings;
}

export function Reminder({ location, settings }: Props) {
  const [params] = useSearchParams();
  const eventId = params.get('event') ?? '';

  useEffect(() => stopAdzan, []);

  const event = useMemo(() => {
    const [date] = eventId.split(':');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return null;
    const events = computeDay(date, location, settings);
    return events.find((e) => e.id === eventId)
      ?? events.find((e) => e.id.split('#')[0] === eventId)
      ?? null;
  }, [eventId, location, settings]);

  const initialHadith = useMemo(() => {
    if (event) {
      return selectReminderHadith(event.id, event.prayer, loadHistory().slice(-7), APPROVED_HADITHS);
    }
    return selectReminderHadith(
      `missed:${new Date().toDateString()}`, 'dhuhr', loadHistory().slice(-7), APPROVED_HADITHS,
    );
  }, [event]);

  const [hadith, setHadith] = useState(initialHadith);
  useEffect(() => setHadith(initialHadith), [initialHadith]);

  function nextHadith() {
    if (!hadith) return;
    const idx = APPROVED_HADITHS.findIndex((h) => h.id === hadith.id);
    const next = APPROVED_HADITHS[(idx + 1) % APPROVED_HADITHS.length];
    if (next) {
      setHadith(next);
      localStorage.setItem(HISTORY_KEY, JSON.stringify([...loadHistory().slice(-6), next.id]));
    }
  }

  const relatedSunnah = event
    ? APPROVED_SUNNAH.filter((s) => s.contexts.includes(event.prayer))
    : [];

  return (
    <main className="mx-auto max-w-md p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-primary-dark">Pengingat Shalat</h1>
        <Link to="/" className="text-sm text-primary underline">← Beranda</Link>
      </header>

      {event ? (
        <section className="mt-6 rounded-2xl bg-primary p-6 text-white">
          <p className="text-sm opacity-90">Waktunya Shalat</p>
          <p className="text-3xl font-bold">{LABELS[event.prayer]}</p>
          <p className="text-lg">{event.atLocal} · {location.label}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              className="rounded-lg bg-white px-3 py-1.5 font-medium text-primary-dark"
              onClick={() => playAdzan(event.prayer, settings.volume)}
            >
              Putar adzan
            </button>
            <button
              className="rounded-lg border border-white px-3 py-1.5"
              onClick={() => stopAdzan()}
            >
              Hentikan
            </button>
            <Link
              to="/"
              className="ml-auto rounded-lg border border-white px-3 py-1.5"
            >
              Tutup
            </Link>
          </div>
        </section>
      ) : (
        <section className="mt-6 rounded-2xl border border-accent bg-accent-light p-5 text-primary-dark">
          <p className="font-semibold">Shalat terlewat</p>
          <p className="mt-1 text-sm">
            Detail waktu shalat tidak ditemukan untuk tautan ini. Berikut hadits pengingat untuk Anda.
          </p>
        </section>
      )}

      {hadith && (
        <section className="mt-6 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Hadits pengingat</h2>
            <button className="text-xs text-primary underline" onClick={nextHadith}>
              Hadits lain
            </button>
          </div>
          <p lang="ar" dir="rtl" className="mt-3 text-xl leading-relaxed text-primary-dark">
            {hadith.arabic}
          </p>
          <p className="mt-2 text-sm">“{hadith.translationId}”</p>
          <p className="mt-2 text-xs text-ink-soft">
            {hadith.source.collection}
            {hadith.source.number ? ` no. ${hadith.source.number}` : ''} · Derajat: {hadith.grade}
          </p>
          <p className="mt-1 text-xs text-ink-soft">Ditinjau: {hadith.reviewedBy} ({hadith.reviewedAt})</p>
        </section>
      )}

      {relatedSunnah.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">Amalan sunnah terkait</h2>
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

      <Link to="/hadits" className="mt-6 inline-block text-sm text-primary underline">
        Lihat semua hadits
      </Link>
    </main>
  );
}
