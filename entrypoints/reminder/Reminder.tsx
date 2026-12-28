import { useEffect, useState } from 'react';
import {
  selectReminderHadith, type Hadith, type LocationState, type PrayerEvent,
} from '@pengingat-shalat/core';
import { hadiths, sunnah } from '@pengingat-shalat/content';
import { getSchedule, getLocation } from '../../lib/storage';
import { labelOf } from '../background';

/** Halaman pengingat: detail event, kontrol audio, sunnah, hadits (§7.7). */
export function Reminder() {
  const params = new URLSearchParams(location.search);
  const eventId = params.get('event') ?? '';
  const [event, setEvent] = useState<PrayerEvent | null>(null);
  const [loc, setLoc] = useState<LocationState | null>(null);
  const [hadith, setHadith] = useState<Hadith | null>(null);
  const [missed, setMissed] = useState(false);

  useEffect(() => {
    void (async () => {
      const [cache, l] = await Promise.all([getSchedule(), getLocation()]);
      setLoc(l);
      const e = cache.events.find((x) => x.id === eventId);
      if (!e) { setMissed(true); return; }
      setEvent(e);
      const approved = hadiths.filter((h) => h.status === 'approved');
      const all = await browser.storage.local.get('hadithHistory.v1');
      const hadithHistory = all['hadithHistory.v1'] as string[] | undefined;
      const recent = ((hadithHistory as string[]) ?? []).slice(0, -1);
      setHadith(selectReminderHadith(e.id, e.prayer, recent, approved) ?? null);
    })();
  }, [eventId]);

  const related = sunnah.filter(
    (s) => s.status === 'approved' && event && s.contexts.includes(event.prayer),
  );

  return (
    <main className="mx-auto max-w-md p-6 text-sm">
      {missed && (
        <section className="rounded-xl bg-amber-50 p-4 text-amber-800">
          <p className="font-semibold">Shalat terlewat</p>
          <p>Browser baru dibuka setelah waktu shalat lewat dari batas toleransi,
            sehingga adzan tidak diputar ulang.</p>
        </section>
      )}

      {event && (
        <section className="rounded-2xl bg-teal-700 p-5 text-white">
          <p className="text-xs opacity-90">Waktunya Shalat</p>
          <p className="text-2xl font-bold">{labelOf(event.prayer)}</p>
          <p>{event.atLocal} · {loc?.label ?? ''}</p>
          <div className="mt-3 flex gap-2">
            <button
              className="rounded-lg bg-white px-3 py-1.5 font-medium text-teal-800"
              onClick={() => void browser.runtime.sendMessage({ type: 'playAdhan', prayer: event.prayer })}
            >
              Putar adzan
            </button>
            <button
              className="rounded-lg border border-white px-3 py-1.5"
              onClick={() => void browser.runtime.sendMessage({ type: 'stopAdhan' })}
            >
              Hentikan
            </button>
            <button
              className="ml-auto rounded-lg border border-white px-3 py-1.5"
              onClick={() => window.close()}
            >
              Tutup
            </button>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-4">
          <h2 className="font-semibold">Amalan terkait</h2>
          <ul className="mt-1 space-y-2">
            {related.map((s) => (
              <li key={s.id} className="rounded-lg border border-gray-200 p-3">
                <p className="font-medium">{s.title}{s.rakats ? ` · ${s.rakats}` : ''}</p>
                <p className="text-gray-600">{s.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hadith && (
        <section className="mt-4 rounded-xl border border-gray-200 p-4" aria-live="polite">
          <p className="text-xs font-semibold text-gray-500">Hadits pengingat</p>
          <p lang="ar" dir="rtl" className="mt-2 text-lg leading-relaxed">{hadith.arabic}</p>
          <p className="mt-2">"{hadith.translationId}"</p>
          <p className="mt-2 text-xs text-gray-500">
            {hadith.source.collection}
            {hadith.source.number ? ` no. ${hadith.source.number}` : ''} · Derajat: {hadith.grade}
          </p>
          <button
            className="mt-2 rounded-lg border border-teal-700 px-3 py-1 text-teal-700"
            onClick={() => {
              const approved = hadiths.filter((h) => h.status === 'approved');
              const others = approved.filter((h) => h.id !== hadith.id);
              if (others.length > 0) setHadith(others[Math.floor(Math.random() * others.length)]);
            }}
          >
            Hadits lain
          </button>
        </section>
      )}
    </main>
  );
}
