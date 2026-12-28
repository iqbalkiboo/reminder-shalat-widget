import { useState } from 'react';
import { localDate, type LocationState } from '@pengingat-shalat/core';
import { sunnah, hadiths } from '@pengingat-shalat/content';

const TIMING_LABEL: Record<string, string> = {
  before: 'Sebelum', after: 'Sesudah', window: 'Pada jendela waktu', anytime: 'Kapan saja',
};
const CHECK_KEY = 'sunnahChecks.v1';

function loadChecks(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(CHECK_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function Sunnah({ location }: { location: LocationState | null }) {
  const approved = sunnah.filter((s) => s.status === 'approved');
  const today = localDate(location?.timezone ?? 'Asia/Jakarta', new Date());
  const [checks, setChecks] = useState<Record<string, string[]>>(loadChecks);
  const doneToday = checks[today] ?? [];

  function toggle(id: string) {
    const nextToday = doneToday.includes(id)
      ? doneToday.filter((x) => x !== id)
      : [...doneToday, id];
    const next = { ...checks, [today]: nextToday };
    setChecks(next);
    localStorage.setItem(CHECK_KEY, JSON.stringify(next));
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold text-primary-dark">Amalan Sunnah</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Konten edukatif, bukan kewajiban. Bukan pengganti bimbingan ulama.
      </p>
      {approved.length > 0 && (
        <p className="mt-2 text-xs text-ink-soft">
          Centang amalan yang Anda lakukan hari ini ({doneToday.filter((id) => approved.some((s) => s.id === id)).length}/{approved.length}).
        </p>
      )}
      {approved.length === 0 ? (
        <p className="mt-6 rounded-lg bg-accent-light p-4 text-sm text-primary-dark">
          Belum ada amalan yang berstatus disetujui. Konten menunggu peninjau ahli
          sebelum ditayangkan (lihat docs/content-governance.md).
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {approved.map((s) => (
            <li key={s.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={doneToday.includes(s.id)}
                    onChange={() => toggle(s.id)}
                    aria-label={`Tandai ${s.title} sudah dikerjakan`}
                  />
                  <span className="font-semibold">{s.title}</span>
                </label>
                {s.rakats && <span className="text-sm text-primary">{s.rakats}</span>}
              </div>
              <p className="mt-1 text-sm text-ink-soft">{s.description}</p>
              <p className="mt-2 text-xs text-ink-soft">{TIMING_LABEL[s.timing]}</p>
              {s.evidenceHadithIds.length > 0 && (
                <p className="mt-1 text-xs text-ink-soft">
                  Rujukan: {s.evidenceHadithIds.join(', ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-ink-soft">
        {hadiths.filter((h) => h.status === 'approved').length} hadits disetujui tersedia di perpustakaan.
      </p>
    </main>
  );
}
