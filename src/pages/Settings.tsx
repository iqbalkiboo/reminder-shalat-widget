import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { LocationState, PrayerKey, ReminderSettings } from '@pengingat-shalat/core';
import { detectPosition } from '../store';
import { nearestCity, searchCities } from '../geo';
import { playAdzan, stopAdzan } from '../lib/audio';

interface Props {
  location: LocationState | null;
  settings: ReminderSettings;
  onSaveLocation: (loc: LocationState) => void;
  onUpdateSettings: (patch: Partial<ReminderSettings>) => void;
}

const TZ_OPTIONS = [
  { value: 'Asia/Jakarta', label: 'WIB — Asia/Jakarta (UTC+7)' },
  { value: 'Asia/Makassar', label: 'WITA — Asia/Makassar (UTC+8)' },
  { value: 'Asia/Jayapura', label: 'WIT — Asia/Jayapura (UTC+9)' },
];
const ADJ_KEYS: { key: PrayerKey; label: string }[] = [
  { key: 'fajr', label: 'Subuh' },
  { key: 'dhuhr', label: 'Dzuhur' },
  { key: 'asr', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isya' },
];
const hasNotif = () => typeof Notification !== 'undefined';

export function Settings({ location, settings, onSaveLocation, onUpdateSettings }: Props) {
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [notifState, setNotifState] = useState<NotificationPermission>(
    hasNotif() ? Notification.permission : 'denied',
  );

  async function requestNotif() {
    if (!hasNotif()) return;
    setNotifState(await Notification.requestPermission());
  }

  function testNotif() {
    if (!hasNotif()) return;
    if (Notification.permission !== 'granted') {
      setNotifState(Notification.permission);
      return;
    }
    new Notification('Pengingat Shalat', { body: 'Notifikasi berfungsi dengan baik ✓' });
  }

  async function useGps() {
    setError('');
    try {
      const pos = await detectPosition();
      const city = nearestCity(pos.latitude, pos.longitude);
      onSaveLocation({
        mode: 'gps',
        latitude: pos.latitude,
        longitude: pos.longitude,
        accuracyMeters: pos.accuracyMeters,
        cityId: city.id,
        label: pos.accuracyMeters > 5000 ? `${city.name} (perkiraan)` : city.name,
        timezone: city.timezone,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold text-primary-dark">Pengaturan</h1>
      <Link to="/" className="text-sm text-primary underline">← Kembali</Link>

      <section className="mt-6">
        <h2 className="font-semibold">Lokasi</h2>
        {location && (
          <p className="mt-1 text-sm text-ink-soft">
            Saat ini: {location.label} · {location.timezone}
          </p>
        )}
        <button
          onClick={useGps}
          className="mt-2 w-full rounded-lg bg-primary px-4 py-2 text-white hover:bg-primary-dark"
        >
          Perbarui lokasi (GPS)
        </button>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ganti kota manual…"
          className="mt-2 w-full rounded-lg border border-line px-3 py-2"
          aria-label="Ganti kota"
        />
        <ul className="mt-1 max-h-48 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          {searchCities(query).slice(0, 10).map((c) => (
            <li key={c.id}>
              <button
                className="w-full px-3 py-2 text-left text-sm hover:bg-primary-light"
                onClick={() => {
                  onSaveLocation({
                    mode: 'manual',
                    latitude: c.latitude,
                    longitude: c.longitude,
                    cityId: c.id,
                    label: c.name,
                    timezone: c.timezone,
                    updatedAt: new Date().toISOString(),
                  });
                  setQuery('');
                }}
              >
                {c.name} · {c.province}
              </button>
            </li>
          ))}
        </ul>
        {location && (
          <label className="mt-3 block text-sm">
            Zona waktu (manual)
            <select
              className="mt-1 w-full rounded-lg border border-line px-3 py-2"
              value={location.timezone}
              onChange={(e) => onSaveLocation({
                ...location, timezone: e.target.value, updatedAt: new Date().toISOString(),
              })}
            >
              {TZ_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Perhitungan</h2>
        <label className="mt-2 block text-sm">
          Metode hisab
          <select
            className="mt-1 w-full rounded-lg border border-line px-3 py-2"
            value={settings.calculationMethod}
            onChange={(e) => onUpdateSettings({
              calculationMethod: e.target.value as ReminderSettings['calculationMethod'],
            })}
          >
            <option value="kemenag">Kemenag RI (Fajr 20°, Isya 18°)</option>
            <option value="mwl">Muslim World League</option>
            <option value="umm-al-qura">Umm al-Qura</option>
          </select>
        </label>
        <label className="mt-3 block text-sm">
          Mazhab Ashar
          <select
            className="mt-1 w-full rounded-lg border border-line px-3 py-2"
            value={settings.asrMadhhab}
            onChange={(e) => onUpdateSettings({
              asrMadhhab: e.target.value as ReminderSettings['asrMadhhab'],
            })}
          >
            <option value="shafi">Syafi'i</option>
            <option value="hanafi">Hanafi</option>
          </select>
        </label>
        <label className="mt-3 block text-sm">
          Imsak (menit sebelum Subuh)
          <select
            className="mt-1 w-full rounded-lg border border-line px-3 py-2"
            value={settings.imsakMinutesBefore}
            onChange={(e) => onUpdateSettings({ imsakMinutesBefore: Number(e.target.value) })}
          >
            <option value={5}>5 menit</option>
            <option value={10}>10 menit</option>
            <option value={15}>15 menit</option>
          </select>
        </label>
        <fieldset className="mt-3">
          <legend className="text-sm">Koreksi menit per waktu (ihtiyat)</legend>
          <div className="mt-1 grid grid-cols-5 gap-2">
            {ADJ_KEYS.map(({ key, label }) => (
              <label key={key} className="text-center text-xs text-ink-soft">
                {label}
                <input
                  type="number"
                  min={-10}
                  max={10}
                  step={1}
                  aria-label={`Koreksi ${label} (menit)`}
                  className="mt-1 w-full rounded-lg border border-line px-1 py-1.5 text-center text-sm text-ink"
                  value={settings.adjustments[key] ?? 0}
                  onChange={(e) => onUpdateSettings({
                    adjustments: {
                      ...settings.adjustments,
                      [key]: Math.max(-10, Math.min(10, Number(e.target.value) || 0)),
                    },
                  })}
                />
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Audio &amp; notifikasi</h2>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.notificationsEnabled}
            onChange={(e) => onUpdateSettings({ notificationsEnabled: e.target.checked })}
          />
          Tampilkan notifikasi browser
        </label>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.audioEnabled}
            onChange={(e) => onUpdateSettings({ audioEnabled: e.target.checked })}
          />
          Putar adzan otomatis saat waktu shalat tiba
        </label>
        <label className="mt-3 block text-sm">
          Volume adzan: <b>{Math.round(settings.volume * 100)}%</b>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
            className="mt-1 w-full"
          />
        </label>
        <label className="mt-3 block text-sm">
          Pengingat sebelum adzan
          <select
            className="mt-1 w-full rounded-lg border border-line px-3 py-2"
            value={settings.preReminderMinutes}
            onChange={(e) => onUpdateSettings({
              preReminderMinutes: Number(e.target.value) as ReminderSettings['preReminderMinutes'],
            })}
          >
            <option value={0}>Nonaktif</option>
            <option value={5}>5 menit</option>
            <option value={10}>10 menit</option>
            <option value={15}>15 menit</option>
          </select>
        </label>
        <label className="mt-3 block text-sm">
          Batas toleransi keterlambatan
          <select
            className="mt-1 w-full rounded-lg border border-line px-3 py-2"
            value={settings.lateToleranceMinutes}
            onChange={(e) => onUpdateSettings({ lateToleranceMinutes: Number(e.target.value) })}
          >
            <option value={5}>5 menit</option>
            <option value={10}>10 menit</option>
            <option value={15}>15 menit</option>
          </select>
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => playAdzan('dhuhr', settings.volume)}
            className="rounded-lg bg-primary px-4 py-2 text-sm text-white hover:bg-primary-dark"
          >
            ▶ Tes adzan
          </button>
          <button
            onClick={() => stopAdzan()}
            className="rounded-lg border border-line px-4 py-2 text-sm"
          >
            Hentikan
          </button>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Notifikasi browser</h2>
        <p className="mt-1 text-sm text-ink-soft">Status izin: {notifState}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {notifState !== 'granted' && (
            <button
              onClick={() => void requestNotif()}
              className="rounded-lg border border-primary px-4 py-2 text-sm text-primary hover:bg-primary-light"
            >
              Izinkan notifikasi
            </button>
          )}
          <button
            onClick={testNotif}
            className="rounded-lg border border-line px-4 py-2 text-sm"
          >
            Tes notifikasi
          </button>
        </div>
        {notifState === 'denied' && (
          <p className="mt-2 text-xs text-danger">
            Izin notifikasi diblokir browser. Ubah di pengaturan situs pada browser Anda.
          </p>
        )}
      </section>

      <p className="mt-8 text-xs text-ink-soft">
        Data lokasi dan pengaturan hanya tersimpan di perangkat ini.{' '}
        <Link to="/privasi" className="text-primary underline">Kebijakan Privasi</Link>
      </p>
    </main>
  );
}
