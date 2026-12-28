import { useState } from 'react';
import type { LocationState } from '@pengingat-shalat/core';
import { cities, type City } from '@pengingat-shalat/content';
import { saveLocation } from '../../lib/storage';

const CSS = `
html,body{margin:0;background:#07322d}
.ob{width:100%;min-width:272px;max-width:420px;margin:0 auto;box-sizing:border-box;padding:20px 16px;color:#F7F5EF;
  background:radial-gradient(120% 70% at 50% -10%,#1b7a6e 0%,#0F514A 45%,#07322d 100%);
  font-family:system-ui,"Segoe UI",sans-serif;font-size:13px}
.ob-hero{text-align:center;margin-bottom:14px}
.ob-hero img{width:56px;height:56px;border-radius:16px;box-shadow:0 6px 18px rgba(0,0,0,.3)}
.ob-hero h1{margin:8px 0 2px;font-size:18px}
.ob-hero p{margin:0;font-size:11.5px;opacity:.7}
.ob-gps{width:100%;padding:11px;border:0;border-radius:12px;cursor:pointer;font-size:13px;font-weight:700;color:#07322d;
  background:linear-gradient(135deg,#f3d9a2,#C89D54);box-shadow:0 6px 16px rgba(200,157,84,.35);transition:transform .1s}
.ob-gps:active{transform:scale(.98)}
.ob-gps:disabled{opacity:.6;cursor:default}
.ob-or{display:flex;align-items:center;gap:10px;margin:12px 0;font-size:10px;letter-spacing:.14em;text-transform:uppercase;opacity:.55}
.ob-or::before,.ob-or::after{content:"";flex:1;height:1px;background:rgba(255,255,255,.25)}
.ob-in{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.15);
  background:rgba(0,0,0,.28);color:#F7F5EF;font-size:13px}
.ob-in::placeholder{color:rgba(247,245,239,.5)}
.ob-in:focus{outline:none;border-color:#E8C78A}
.ob-list{list-style:none;margin:8px 0 0;padding:0;max-height:180px;overflow-y:auto;border-radius:12px;
  background:rgba(0,0,0,.2);scrollbar-width:thin}
.ob-list button{all:unset;box-sizing:border-box;display:flex;justify-content:space-between;width:100%;padding:9px 12px;cursor:pointer}
.ob-list li+li{border-top:1px solid rgba(255,255,255,.07)}
.ob-list button:hover{background:rgba(232,199,138,.18)}
.ob-list span{opacity:.55;font-size:11px}
.ob-err{margin:10px 0 0;padding:7px 10px;border-radius:8px;background:rgba(0,0,0,.25);color:#ffb4a8;font-size:11.5px}
`;

/** Alur awal: lokasi (GPS atau pilih kota). */
export function OnboardingForm({ onDone }: { onDone: (loc: LocationState) => void }) {
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function useGps() {
    setBusy(true); setError('');
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 15_000 }));
      const city = nearest(pos.coords.latitude, pos.coords.longitude);
      const loc: LocationState = {
        mode: 'gps', latitude: pos.coords.latitude, longitude: pos.coords.longitude,
        accuracyMeters: pos.coords.accuracy, cityId: city.id,
        label: pos.coords.accuracy > 5000 ? `${city.name} (perkiraan)` : city.name,
        timezone: city.timezone, updatedAt: new Date().toISOString(),
      };
      await saveLocation(loc);
      await browser.runtime.sendMessage({ type: 'rebuild' });
      onDone(loc);
    } catch {
      setError('Izin lokasi ditolak atau gagal. Pilih kota manual saja.');
    } finally {
      setBusy(false);
    }
  }

  function pick(city: City) {
    const loc: LocationState = {
      mode: 'manual', latitude: city.latitude, longitude: city.longitude,
      cityId: city.id, label: city.name, timezone: city.timezone,
      updatedAt: new Date().toISOString(),
    };
    void saveLocation(loc);
    void browser.runtime.sendMessage({ type: 'rebuild' });
    onDone(loc);
  }

  const q = query.toLowerCase();
  const results = cities.filter((c) =>
    c.name.toLowerCase().includes(q) || c.province.toLowerCase().includes(q),
  ).slice(0, 10);

  return (
    <main className="ob">
      <style>{CSS}</style>
      <div className="ob-hero">
        <img src={browser.runtime.getURL('/icons/icon-128.png')} alt="" />
        <h1>Pengingat Shalat</h1>
        <p>Tentukan lokasi untuk jadwal shalat yang akurat. Lokasi hanya disimpan di perangkat ini,
          tidak pernah dikirim ke server. Ekstensi meminta izin lokasi (opsional), notifikasi, dan audio.</p>
      </div>
      <button className="ob-gps" onClick={useGps} disabled={busy}>
        {busy ? 'Mencari lokasi…' : '📍 Gunakan lokasi saya'}
      </button>
      {error && <p className="ob-err">{error}</p>}
      <div className="ob-or">atau pilih kota</div>
      <input
        className="ob-in" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder="Cari kota…" aria-label="Cari kota"
      />
      <ul className="ob-list">
        {results.map((c) => (
          <li key={c.id}>
            <button onClick={() => pick(c)}>{c.name}<span>{c.province}</span></button>
          </li>
        ))}
      </ul>
    </main>
  );
}

function nearest(lat: number, lon: number): City {
  let best = cities[0]; let bestD = Infinity;
  for (const c of cities) {
    const d = (c.latitude - lat) ** 2 + (c.longitude - lon) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}
