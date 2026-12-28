import { useEffect, useState, type ReactNode } from 'react';
import type { LocationState, PrayerKey, ReminderSettings } from '@pengingat-shalat/core';
import { getSettings, getLocation, saveLocation } from '../../lib/storage';
import { cities, type City } from '@pengingat-shalat/content';
import { ensureLocation } from '../../lib/device';

const ADJ_KEYS: { key: PrayerKey; label: string }[] = [
  { key: 'fajr', label: 'Subuh' },
  { key: 'dhuhr', label: 'Dzuhur' },
  { key: 'asr', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isya' },
];

function nearest(lat: number, lon: number): City {
  let best = cities[0]; let bestD = Infinity;
  for (const c of cities) {
    const d = (c.latitude - lat) ** 2 + (c.longitude - lon) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

export const OPTIONS_CSS = `
html,body{margin:0;min-height:100%;background:#07322d}
.op{min-height:100vh;box-sizing:border-box;padding:28px 16px 48px;color:#F7F5EF;
  background:radial-gradient(90% 50% at 50% -5%,#1b7a6e 0%,#0F514A 40%,#07322d 100%);
  font-family:system-ui,"Segoe UI",sans-serif;font-size:14px}
.op-wrap{max-width:520px;margin:0 auto}
.op-head{display:flex;align-items:center;gap:12px;margin-bottom:20px}
.op-head img{width:44px;height:44px;border-radius:12px}
.op-head h1{margin:0;font-size:22px;font-weight:700;letter-spacing:.01em}
.op-head p{margin:2px 0 0;font-size:12px;opacity:.7}
.op-card{margin-bottom:14px;padding:16px 18px;border-radius:16px;
  background:linear-gradient(160deg,rgba(255,255,255,.10),rgba(0,0,0,.16));
  border:1px solid rgba(232,199,138,.18);box-shadow:0 8px 24px rgba(0,0,0,.18)}
.op-card h2{margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#E8C78A}
.op-field{display:block;margin-bottom:12px}
.op-field:last-child{margin-bottom:0}
.op-lbl{display:block;margin-bottom:5px;font-size:12px;opacity:.75}
.op select{appearance:none;-webkit-appearance:none;width:100%;box-sizing:border-box;padding:10px 36px 10px 12px;
  border-radius:10px;border:1px solid rgba(255,255,255,.14);color:#F7F5EF;font-size:13px;cursor:pointer;
  background:rgba(0,0,0,.28) url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'><path d='M1 1l5 5 5-5' fill='none' stroke='%23E8C78A' stroke-width='2' stroke-linecap='round'/></svg>") no-repeat right 12px center}
.op select:hover,.op select:focus{border-color:#E8C78A;outline:none}
.op select option{background:#0A3D37;color:#F7F5EF}
.op-loc{display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:10px;background:rgba(0,0,0,.22);
  font-size:13px;margin-bottom:12px}
.op-loc small{opacity:.6;margin-left:auto}
.op-switch{display:flex;align-items:center;justify-content:space-between;cursor:pointer;margin-bottom:14px}
.op-switch input{display:none}
.op-switch i{position:relative;width:42px;height:24px;border-radius:999px;background:rgba(255,255,255,.18);transition:background .2s;flex:none}
.op-switch i::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;
  transition:transform .2s;box-shadow:0 2px 5px rgba(0,0,0,.3)}
.op-switch input:checked+i{background:linear-gradient(135deg,#E8C78A,#C89D54)}
.op-switch input:checked+i::after{transform:translateX(18px)}
.op-range{display:flex;align-items:center;gap:12px}
.op-range input{flex:1;accent-color:#E8C78A;height:4px;cursor:pointer}
.op-range b{min-width:40px;text-align:right;font-variant-numeric:tabular-nums;color:#E8C78A}
.op-btn{width:100%;margin-top:4px;padding:10px;border-radius:10px;border:1px solid rgba(232,199,138,.4);cursor:pointer;
  background:rgba(232,199,138,.12);color:#F7F5EF;font-size:13px;transition:background .15s}
.op-btn:hover{background:rgba(232,199,138,.25)}
.op-pre{margin:0;max-height:160px;overflow-y:auto;font-size:10px;white-space:pre-wrap;opacity:.7}
.op-num{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.14);
  background:rgba(0,0,0,.28);color:#F7F5EF;font-size:13px}
.op-num:focus{outline:none;border-color:#E8C78A}
.op-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.op-grid label{display:flex;flex-direction:column;gap:4px;font-size:10.5px;opacity:.8;text-align:center}
.op-msg{margin:6px 0 0;font-size:11px;line-height:1.4;padding:6px 9px;border-radius:8px;background:rgba(0,0,0,.25)}
.op-msg.ok{color:#a8f0cf}
.op-msg.err{color:#ffb4a8}
`;

function Switch({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="op-switch">
      <span>{children}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i />
    </label>
  );
}

export function Options() {
  const [loc, setLoc] = useState<LocationState | null | undefined>(undefined);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    void Promise.all([ensureLocation(), getSettings()]).then(([l, s]) => {
      setLoc(l); setSettings(s);
    });
  }, []);

  if (loc === undefined || !settings) {
    return <div className="op"><style>{OPTIONS_CSS}</style><div className="op-wrap">Memuat…</div></div>;
  }
  if (!loc) return null;

  async function update(patch: Partial<ReminderSettings>) {
    const next = { ...settings!, ...patch };
    setSettings(next);
    await browser.storage.local.set({ 'settings.v1': next });
    await browser.runtime.sendMessage({ type: 'rebuild' });
  }

  async function testNotify() {
    setMsg(null);
    try {
      const r = (await browser.runtime.sendMessage({ type: 'testNotify' })) as
        { ok?: boolean; level?: string; error?: string } | undefined;
      if (r?.ok) setMsg({ text: 'Notifikasi tes terkirim ✓', ok: true });
      else if (r?.level && r.level !== 'granted') setMsg({ text: 'Izin notifikasi belum diberikan.', ok: false });
      else setMsg({ text: `Gagal: ${r?.error ?? 'tidak diketahui'}`, ok: false });
    } catch (e) {
      setMsg({ text: `Gagal: ${String(e)}`, ok: false });
    }
  }

  async function useGps() {
    setMsg(null);
    setLoc((prev) => {
      if (!prev) return prev;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const c = nearest(pos.coords.latitude, pos.coords.longitude);
          const next: LocationState = {
            ...prev, mode: 'gps', cityId: c.id,
            latitude: pos.coords.latitude, longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy, label: c.name, timezone: c.timezone,
            updatedAt: new Date().toISOString(),
          };
          void saveLocation(next);
          setLoc(next);
          void browser.runtime.sendMessage({ type: 'rebuild' });
          setMsg({ text: `Lokasi diperbarui: ${c.name}`, ok: true });
        },
        () => setMsg({ text: 'Izin lokasi ditolak atau gagal. Pilih kota manual saja.', ok: false }),
        { timeout: 15_000, maximumAge: 60_000 },
      );
      return prev;
    });
  }

  return (
    <div className="op">
      <style>{OPTIONS_CSS}</style>
      <div className="op-wrap">
        <header className="op-head">
          <img src={browser.runtime.getURL('/icons/icon-128.png')} alt="" />
          <div>
            <h1>Pengaturan</h1>
            <p>Pengingat Shalat</p>
          </div>
        </header>

        <section className="op-card">
          <h2>Lokasi</h2>
          <div className="op-loc">📍 {loc.label}<small>{loc.timezone}</small></div>
          <label className="op-field">
            <span className="op-lbl">Ganti kota</span>
            <select
              value={loc.cityId ?? ''}
              onChange={(e) => {
                const c = cities.find((x) => x.id === e.target.value);
                if (!c) return;
                const next = { ...loc, mode: 'manual' as const, cityId: c.id, label: c.name,
                  latitude: c.latitude, longitude: c.longitude, timezone: c.timezone,
                  updatedAt: new Date().toISOString() };
                void saveLocation(next); setLoc(next);
                void browser.runtime.sendMessage({ type: 'rebuild' });
              }}
            >
              <option value="" disabled>Pilih kota…</option>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.province}</option>)}
            </select>
          </label>
          <button className="op-btn" onClick={() => void useGps()}>📍 Perbarui lokasi (GPS)</button>
          {msg && <p className={`op-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</p>}
        </section>

        <section className="op-card">
          <h2>Perhitungan</h2>
          <label className="op-field">
            <span className="op-lbl">Metode hisab</span>
            <select value={settings.calculationMethod}
              onChange={(e) => void update({ calculationMethod: e.target.value as ReminderSettings['calculationMethod'] })}>
              <option value="kemenag">Kemenag RI (Fajr 20°, Isya 18°)</option>
              <option value="mwl">Muslim World League</option>
              <option value="umm-al-qura">Umm al-Qura</option>
            </select>
          </label>
          <label className="op-field">
            <span className="op-lbl">Mazhab Ashar</span>
            <select value={settings.asrMadhhab}
              onChange={(e) => void update({ asrMadhhab: e.target.value as ReminderSettings['asrMadhhab'] })}>
              <option value="shafi">Syafi'i</option>
              <option value="hanafi">Hanafi</option>
            </select>
          </label>
          <label className="op-field">
            <span className="op-lbl">Imsak (menit sebelum Subuh)</span>
            <select value={settings.imsakMinutesBefore}
              onChange={(e) => void update({ imsakMinutesBefore: Number(e.target.value) })}>
              <option value={5}>5 menit</option>
              <option value={10}>10 menit</option>
              <option value={15}>15 menit</option>
            </select>
          </label>
          <div className="op-field">
            <span className="op-lbl">Koreksi menit per waktu (ihtiyat)</span>
            <div className="op-grid">
              {ADJ_KEYS.map(({ key, label }) => (
                <label key={key}>
                  {label}
                  <input className="op-num" type="number" min={-10} max={10} step={1}
                    value={settings.adjustments[key] ?? 0}
                    onChange={(e) => void update({
                      adjustments: { ...settings.adjustments, [key]: Math.max(-10, Math.min(10, Number(e.target.value) || 0)) },
                    })} />
                </label>
              ))}
            </div>
          </div>
        </section>

        <section className="op-card">
          <h2>Audio &amp; notifikasi</h2>
          <Switch checked={settings.notificationsEnabled} onChange={(v) => void update({ notificationsEnabled: v })}>
            Tampilkan notifikasi
          </Switch>
          <Switch checked={settings.audioEnabled} onChange={(v) => void update({ audioEnabled: v })}>
            Putar adzan otomatis
          </Switch>
          <div className="op-field">
            <span className="op-lbl">Volume</span>
            <div className="op-range">
              <input type="range" min={0} max={1} step={0.05} value={settings.volume}
                onChange={(e) => void update({ volume: Number(e.target.value) })} />
              <b>{Math.round(settings.volume * 100)}%</b>
            </div>
          </div>
          <label className="op-field">
            <span className="op-lbl">Pengingat sebelum adzan</span>
            <select value={settings.preReminderMinutes}
              onChange={(e) => void update({ preReminderMinutes: Number(e.target.value) as ReminderSettings['preReminderMinutes'] })}>
              <option value={0}>Nonaktif</option>
              <option value={5}>5 menit</option>
              <option value={10}>10 menit</option>
              <option value={15}>15 menit</option>
            </select>
          </label>
          <label className="op-field">
            <span className="op-lbl">Batas toleransi keterlambatan</span>
            <select value={settings.lateToleranceMinutes}
              onChange={(e) => void update({ lateToleranceMinutes: Number(e.target.value) })}>
              <option value={5}>5 menit</option>
              <option value={10}>10 menit</option>
              <option value={15}>15 menit</option>
            </select>
          </label>
          <button className="op-btn"
            onClick={() => void browser.runtime.sendMessage({ type: 'playAdhan', prayer: 'dhuhr' })}>
            ▶ Tes adzan
          </button>
          <button className="op-btn" onClick={() => void browser.runtime.sendMessage({ type: 'stopAdhan' })}>
            ⏹ Hentikan adzan
          </button>
          <button className="op-btn" onClick={() => void testNotify()}>
            🔔 Tes notifikasi
          </button>
        </section>

        <Diagnostics />
      </div>
    </div>
  );
}

function Diagnostics() {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    void browser.storage.local.get('diagnostics.v1').then((all) => {
      const diagnostics = all['diagnostics.v1'] as string[] | undefined;
      setLines((diagnostics ?? []).slice().reverse());
    });
  }, []);
  return (
    <section className="op-card">
      <h2>Diagnostik</h2>
      <pre className="op-pre">{lines.join('\n') || '(kosong)'}</pre>
    </section>
  );
}
