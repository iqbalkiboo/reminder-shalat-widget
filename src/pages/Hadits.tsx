import { Link } from 'react-router-dom';
import { hadiths } from '@pengingat-shalat/content';

export function Hadits() {
  const approved = hadiths.filter((h) => h.status === 'approved');
  return (
    <main className="mx-auto max-w-md p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-primary-dark">Perpustakaan Hadits</h1>
        <Link to="/" className="text-sm text-primary underline">← Beranda</Link>
      </div>
      {approved.length === 0 ? (
        <p className="mt-6 rounded-lg bg-accent-light p-4 text-sm text-primary-dark">
          Semua hadits masih berstatus draft dan menunggu peninjau ahli.
          Hanya hadits berstatus disetujui yang ditayangkan (lihat IMPLEMENTATION_PLAN §11.1).
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {approved.map((h) => (
            <li key={h.id} className="rounded-xl border border-line bg-surface p-4">
              <p lang="ar" dir="rtl" className="text-xl leading-relaxed">{h.arabic}</p>
              <p className="mt-2 text-sm">“{h.translationId}”</p>
              {h.narrator && <p className="mt-1 text-xs text-ink-soft">Perawi: {h.narrator}</p>}
              <p className="mt-2 text-xs text-ink-soft">{sourceLabel(h)}</p>
              <p className="mt-1 text-xs text-ink-soft">{h.gradeSource}</p>
              <p className="mt-2 border-t border-line pt-2 text-[11px] text-ink-soft">
                Ditinjau: {h.reviewedBy} · {h.reviewedAt}
                <span className="ml-2 rounded bg-primary-light px-1.5 py-0.5 text-primary">approved</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function sourceLabel(h: (typeof hadiths)[number]): string {
  const no = h.source.number ? ` no. ${h.source.number}` : '';
  return `${h.source.collection}${no} · Derajat: ${h.grade}`;
}
