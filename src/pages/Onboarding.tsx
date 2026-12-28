import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { LocationState } from '@pengingat-shalat/core';
import { detectPosition } from '../store';
import { nearestCity, searchCities } from '../geo';
import { playAdzan, stopAdzan } from '../lib/audio';

interface Props {
  onSave: (loc: LocationState) => void;
}

const TZ_OPTIONS = [
  { value: 'Asia/Jakarta', label: 'WIB — Asia/Jakarta (UTC+7)' },
  { value: 'Asia/Makassar', label: 'WITA — Asia/Makassar (UTC+8)' },
  { value: 'Asia/Jayapura', label: 'WIT — Asia/Jayapura (UTC+9)' },
];

const notifSupported = () => typeof Notification !== 'undefined';

export function Onboarding({ onSave }: Props) {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pending, setPending] = useState<LocationState | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notif, setNotif] = useState<NotificationPermission>(
    notifSupported() ? Notification.permission : 'denied',
  );
  const results = searchCities(query).slice(0, 12);

  async function useGps() {
    setBusy(true);
    setError('');
    try {
      const pos = await detectPosition();
      const city = nearestCity(pos.latitude, pos.longitude);
      setPending({
        mode: 'gps',
        latitude: pos.latitude,
        longitude: pos.longitude,
        accuracyMeters: pos.accuracyMeters,
        cityId: city.id,
        label: pos.accuracyMeters > 5000 ? `${city.name} (perkiraan)` : city.name,
        timezone: city.timezone,
        updatedAt: new Date().toISOString(),
      });
      setStep(2);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function requestNotif() {
    if (!notifSupported()) return;
    setNotif(await Notification.requestPermission());
  }

  function finish() {
    if (!pending) return;
    onSave(pending);
    stopAdzan();
    navigate('/');
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <div className="flex items-center gap-2" aria-label={`Langkah ${step} dari 3`}>
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={`h-1.5 flex-1 rounded ${n <= step ? 'bg-primary' : 'bg-line'}`}
          />
        ))}
      </div>

      {step === 1 && (
        <>
          <h1 className="mt-6 text-2xl font-bold text-primary-dark">Selamat Datang</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Pengingat Shalat membantu Anda mengikuti jadwal shalat sesuai lokasi Anda.
            Lokasi hanya diproses di perangkat ini dan tidak pernah dikirim ke server.
          </p>

          <button
            onClick={useGps}
            disabled={busy}
            className="mt-6 w-full rounded-lg bg-primary px-4 py-3 font-medium text-white hover:bg-primary-dark disabled:opacity-50"
          >
            {busy ? 'Mencari lokasi…' : 'Gunakan lokasi saat ini'}
          </button>
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}

          <div className="mt-8">
            <h2 className="font-semibold">Atau pilih kota Anda</h2>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kota atau provinsi…"
              className="mt-2 w-full rounded-lg border border-line px-3 py-2"
              aria-label="Cari kota"
            />
            <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {results.map((c) => (
                <li key={c.id}>
                  <button
                    className="w-full px-3 py-2 text-left hover:bg-primary-light"
                    onClick={() => {
                      setPending({
                        mode: 'manual',
                        latitude: c.latitude,
                        longitude: c.longitude,
                        cityId: c.id,
                        label: c.name,
                        timezone: c.timezone,
                        updatedAt: new Date().toISOString(),
                      });
                      setStep(2);
                    }}
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="ml-2 text-sm text-ink-soft">{c.province}</span>
                  </button>
                </li>
              ))}
              {results.length === 0 && (
                <li className="px-3 py-2 text-sm text-ink-soft">Kota tidak ditemukan.</li>
              )}
            </ul>
          </div>
        </>
      )}

      {step === 2 && pending && (
        <>
          <h1 className="mt-6 text-2xl font-bold text-primary-dark">Konfirmasi Lokasi &amp; Waktu</h1>
          <div className="mt-4 rounded-xl border border-line bg-surface p-4 text-sm">
            <p className="font-semibold text-lg">{pending.label}</p>
            <p className="mt-1 text-ink-soft">
              Perkiraan koordinat: {pending.latitude.toFixed(4)}, {pending.longitude.toFixed(4)}
              {pending.accuracyMeters !== undefined
                ? ` · akurasi ±${Math.round(pending.accuracyMeters)} m`
                : ''}
            </p>
          </div>

          <label className="mt-4 block text-sm">
            Zona waktu
            <select
              className="mt-1 w-full rounded-lg border border-line px-3 py-2"
              value={pending.timezone}
              onChange={(e) => setPending({ ...pending, timezone: e.target.value })}
            >
              {TZ_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <span className="mt-1 block text-xs text-ink-soft">
              Pilih manual jika lokasi GPS berada di perbatasan zona waktu.
            </span>
          </label>

          <div className="mt-4 rounded-xl bg-primary-light p-3 text-sm text-primary-dark">
            Metode hisab: <b>Kemenag RI</b> (Subuh 20°, Isya 18°, Ashar Syafi&apos;i, Imsak 10 menit sebelum Subuh).
            Dapat diubah di Pengaturan.
          </div>

          <div className="mt-6 flex gap-3">
            <button
              onClick={() => setStep(1)}
              className="flex-1 rounded-lg border border-line px-4 py-2.5"
            >
              Kembali
            </button>
            <button
              onClick={() => setStep(3)}
              className="flex-1 rounded-lg bg-primary px-4 py-2.5 font-medium text-white hover:bg-primary-dark"
            >
              Lanjut
            </button>
          </div>
        </>
      )}

      {step === 3 && pending && (
        <>
          <h1 className="mt-6 text-2xl font-bold text-primary-dark">Izin &amp; Tes</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Opsional, tetapi disarankan agar pengingat terdengar dan terlihat saat waktu shalat tiba.
          </p>

          <section className="mt-5 rounded-xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Notifikasi</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Status izin: {notif === 'granted' ? 'diizinkan' : notif === 'denied' ? 'diblokir' : 'belum diminta'}
            </p>
            {notif !== 'granted' && (
              <button
                onClick={() => void requestNotif()}
                className="mt-2 rounded-lg border border-primary px-4 py-2 text-sm text-primary hover:bg-primary-light"
              >
                Izinkan notifikasi
              </button>
            )}
          </section>

          <section className="mt-4 rounded-xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Tes audio adzan</h2>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => playAdzan('dhuhr', 0.8)}
                className="rounded-lg bg-primary px-4 py-2 text-sm text-white hover:bg-primary-dark"
              >
                ▶ Putar tes adzan
              </button>
              <button
                onClick={() => stopAdzan()}
                className="rounded-lg border border-line px-4 py-2 text-sm"
              >
                Hentikan
              </button>
            </div>
          </section>

          <div className="mt-6 flex gap-3">
            <button
              onClick={() => { stopAdzan(); setStep(2); }}
              className="flex-1 rounded-lg border border-line px-4 py-2.5"
            >
              Kembali
            </button>
            <button
              onClick={finish}
              className="flex-1 rounded-lg bg-primary px-4 py-2.5 font-medium text-white hover:bg-primary-dark"
            >
              Selesai &amp; mulai
            </button>
          </div>
        </>
      )}

      <p className="mt-8 text-center text-xs text-ink-soft">
        Dengan melanjutkan Anda menyetujui{' '}
        <Link to="/privasi" className="text-primary underline">Kebijakan Privasi</Link>.
      </p>
    </main>
  );
}
