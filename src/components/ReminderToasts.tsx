import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  selectReminderHadith, type Hadith, type LocationState, type PrayerEvent, type ReminderSettings,
} from '@pengingat-shalat/core';
import { hadiths } from '@pengingat-shalat/content';
import { playAdzan, stopAdzan } from '../lib/audio';

const LABELS: Record<string, string> = {
  fajr: 'Subuh', dhuhr: 'Dzuhur', asr: 'Ashar', maghrib: 'Maghrib', isha: 'Isya',
};
const APPROVED = hadiths.filter((h) => h.status === 'approved');

const HANDLED_KEY = 'notifiedEvents.v1';
const HISTORY_KEY = 'hadithHistory.v1';

function loadHandled(): string[] {
  try {
    const raw = localStorage.getItem(HANDLED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}
function saveHandled(ids: Set<string>): void {
  localStorage.setItem(HANDLED_KEY, JSON.stringify([...ids].slice(-80)));
}
function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface ToastState {
  event: PrayerEvent;
  phase: 'shalat' | 'hadith';
  hadith: Hadith | null;
}

interface Props {
  events: PrayerEvent[];
  location: LocationState;
  settings: ReminderSettings;
}

/**
 * Toast dalam aplikasi saat waktu shalat tiba (§7.6): toast shalat (6 dtk) →
 * toast hadits pengingat (10 dtk). Hover/fokus menjeda; tombol tutup mempercepat.
 */
export function ReminderToasts({ events, location, settings }: Props) {
  const [, setTick] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [paused, setPaused] = useState(false);
  const queueRef = useRef<PrayerEvent[]>([]);
  const handledRef = useRef<Set<string>>(new Set(loadHandled()));

  // Pastikan pemeriksaan tetap jalan tiap detik meski countdown utama berhenti.
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => { clearInterval(t); stopAdzan(); };
  }, []);

  function announce(ev: PrayerEvent) {
    if (settings.audioEnabled) playAdzan(ev.prayer, settings.volume);
    if (
      settings.notificationsEnabled
      && typeof Notification !== 'undefined'
      && Notification.permission === 'granted'
    ) {
      try {
        new Notification(`Waktunya Shalat ${LABELS[ev.prayer] ?? ev.prayer}`, {
          body: `${ev.atLocal} · ${location.label}`,
          tag: `shalat-${ev.id}`,
        });
      } catch {
        // Notifikasi browser gagal (mis. konteks tidak aman); toast tetap tampil.
      }
    }
    setPaused(false);
    setToast({ event: ev, phase: 'shalat', hadith: null });
  }

  function toHadith(state: ToastState) {
    const hist = loadHistory();
    const hadith = selectReminderHadith(state.event.id, state.event.prayer, hist.slice(-7), APPROVED);
    if (hadith) {
      localStorage.setItem(HISTORY_KEY, JSON.stringify([...hist.slice(-6), hadith.id]));
    }
    setPaused(false);
    setToast({ ...state, phase: 'hadith', hadith: hadith ?? null });
  }

  // Deteksi event wajib yang waktunya baru lewat dan belum ditangani.
  useEffect(() => {
    const now = Date.now();
    const tolerance = settings.lateToleranceMinutes * 60_000;
    const due = events.filter((e) =>
      e.kind === 'obligatory'
      && !handledRef.current.has(e.id)
      && now >= new Date(e.at).getTime()
      && now - new Date(e.at).getTime() <= tolerance);
    if (due.length === 0) return;
    for (const e of due) handledRef.current.add(e.id);
    saveHandled(handledRef.current);
    for (const e of due) queueRef.current.push(e);
    if (!toast && queueRef.current.length > 0) {
      announce(queueRef.current.shift()!);
    }
  });

  // Durasi toast: shalat 6 detik, hadits 10 detik; jeda saat hover/fokus.
  useEffect(() => {
    if (!toast || paused) return;
    const ms = toast.phase === 'shalat' ? 6000 : 10000;
    const t = setTimeout(() => {
      if (toast.phase === 'shalat') toHadith(toast);
      else setToast(null);
    }, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast, paused]);

  // Setelah toast selesai, lanjut ke event berikutnya dalam antrean.
  useEffect(() => {
    if (!toast && queueRef.current.length > 0) {
      announce(queueRef.current.shift()!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  if (!toast) return null;

  function otherHadith(current: Hadith | null) {
    const others = APPROVED.filter((h) => h.id !== current?.id);
    if (others.length > 0) {
      setToast({ ...toast!, hadith: others[Math.floor(Math.random() * others.length)] });
      setPaused(false);
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      tabIndex={0}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="fixed inset-x-4 bottom-4 z-50 rounded-2xl border border-line bg-surface p-4 shadow-xl sm:left-auto sm:w-96"
    >
      {toast.phase === 'shalat' ? (
        <>
          <p className="text-xs font-medium uppercase tracking-wide text-accent">Waktunya Shalat</p>
          <p className="mt-1 text-xl font-bold text-primary-dark">
            {LABELS[toast.event.prayer] ?? toast.event.prayer} · {toast.event.atLocal}
          </p>
          <p className="text-sm text-ink-soft">{location.label}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="rounded-lg bg-primary px-3 py-1.5 text-sm text-white hover:bg-primary-dark"
              onClick={() => playAdzan(toast.event.prayer, settings.volume)}
            >
              Putar Adzan
            </button>
            <button
              className="rounded-lg border border-line px-3 py-1.5 text-sm"
              onClick={() => stopAdzan()}
            >
              Hentikan
            </button>
            <Link
              to={`/pengingat?event=${encodeURIComponent(toast.event.id)}`}
              className="rounded-lg border border-primary px-3 py-1.5 text-sm text-primary hover:bg-primary-light"
            >
              Lihat Pengingat
            </Link>
            <button
              className="ml-auto text-sm text-ink-soft underline"
              onClick={() => toHadith(toast)}
            >
              Tutup
            </button>
          </div>
          <div className="mt-3 h-1 overflow-hidden rounded bg-line">
            <div className="h-full w-full origin-left animate-[shrink_6s_linear_forwards] bg-accent" />
          </div>
        </>
      ) : toast.hadith ? (
        <>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wide text-accent">Hadits pengingat</p>
            <button
              className="text-xs text-ink-soft underline"
              onClick={() => otherHadith(toast.hadith)}
            >
              Hadits lain
            </button>
          </div>
          <p lang="ar" dir="rtl" className="mt-2 text-xl leading-relaxed text-primary-dark">
            {toast.hadith.arabic}
          </p>
          <p className="mt-2 text-sm">“{toast.hadith.translationId}”</p>
          <p className="mt-2 text-xs text-ink-soft">
            {toast.hadith.source.collection}
            {toast.hadith.source.number ? ` no. ${toast.hadith.source.number}` : ''} · {toast.hadith.grade}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Link
              to={`/pengingat?event=${encodeURIComponent(toast.event.id)}`}
              className="rounded-lg border border-primary px-3 py-1.5 text-sm text-primary hover:bg-primary-light"
            >
              Lihat Pengingat
            </Link>
            <button
              className="ml-auto text-sm text-ink-soft underline"
              onClick={() => setToast(null)}
            >
              Tutup
            </button>
          </div>
          <div className="mt-3 h-1 overflow-hidden rounded bg-line">
            <div className="h-full w-full origin-left animate-[shrink_10s_linear_forwards] bg-accent" />
          </div>
        </>
      ) : null}
    </div>
  );
}
