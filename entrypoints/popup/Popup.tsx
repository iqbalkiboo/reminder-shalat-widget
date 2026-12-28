import { useEffect, useState } from 'react';
import {
  computeDay, localDate, selectReminderHadith, upcomingFasting, relativeDay, HIJRI_MONTHS, type Hadith, type LocationState, type ReminderSettings,
} from '@pengingat-shalat/core';
import { hadiths } from '@pengingat-shalat/content';
import { getSettings, getLocation, getSchedule, saveSchedule } from '../../lib/storage';
import { ensureLocation } from '../../lib/device';

const LABELS: Record<string, string> = {
  fajr: 'Subuh', sunrise: 'Terbit', dhuhr: 'Dzuhur', asr: 'Ashar', maghrib: 'Maghrib', isha: 'Isya',
};
const ICONS: Record<string, string> = {
  fajr: '🌙', dhuhr: '☀️', asr: '🌤️', maghrib: '🌇', isha: '✨',
};

const APPROVED = hadiths.filter((h) => h.status === 'approved');

const CSS = `
html,body{margin:0;background:#07322d}
.pp{position:relative;overflow:hidden;width:272px;padding:14px;box-sizing:border-box;color:#F7F5EF;
  background:radial-gradient(120% 80% at 50% -10%,#1b7a6e 0%,#0F514A 45%,#07322d 100%);
  font-family:system-ui,"Segoe UI",sans-serif}
.pp::before{content:"";position:absolute;inset:0;opacity:.07;pointer-events:none;
  background-image:radial-gradient(circle at 1px 1px,#fff 1px,transparent 0);background-size:14px 14px}
.pp>*{position:relative}
.pp-top{display:flex;justify-content:space-between;align-items:center;font-size:11px}
.pp-loc{background:rgba(255,255,255,.1);padding:3px 9px;border-radius:999px;backdrop-filter:blur(4px)}
.pp-top a{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,.1);
  color:#E8C78A;text-decoration:none;font-size:13px}
.pp-top a:hover{background:rgba(255,255,255,.2)}
.pp-hero{margin:12px 0 12px;text-align:center}
.pp-n{font-size:11px;letter-spacing:.14em;text-transform:uppercase;opacity:.7}
.pp-t{font:700 30px ui-monospace,"Cascadia Mono",Consolas,monospace;margin:4px 0 2px;letter-spacing:.02em;
  background:linear-gradient(180deg,#fff0cf,#E8C78A 60%,#C89D54);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 2px 8px rgba(232,199,138,.35))}
.pp-s{font-size:14px;font-weight:600}
.pp-bar{height:3px;border-radius:3px;background:rgba(255,255,255,.12);margin:12px 6px 0;overflow:hidden}
.pp-bar i{display:block;height:100%;background:linear-gradient(90deg,#C89D54,#fff0cf);border-radius:3px;transition:width 1s linear}
.pp-row{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:14px}
.pp-c{text-align:center;padding:7px 0 6px;border-radius:11px;background:rgba(255,255,255,.08);
  border:1px solid rgba(255,255,255,.06);font-size:9.5px;opacity:.85}
.pp-c em{display:block;font-style:normal;font-size:13px;line-height:1.2}
.pp-c b{display:block;font-size:11px;font-weight:600;margin-top:2px;font-variant-numeric:tabular-nums}
.pp-c.past{opacity:.45}
.pp-c.on{opacity:1;background:linear-gradient(160deg,#E8C78A,#C89D54);color:#07322d;border-color:transparent;
  box-shadow:0 4px 14px rgba(200,157,84,.4)}
.pp-btns{display:flex;gap:6px}
.pp-btns button,.pp-toggles button{flex:1;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:8px 0;font-size:12px;cursor:pointer;
  background:rgba(255,255,255,.09);color:#F7F5EF;transition:background .15s,transform .1s}
.pp-btns button:hover,.pp-toggles button:hover{background:rgba(255,255,255,.2)}
.pp-btns button:active,.pp-toggles button:active{transform:scale(.96)}
.pp-btns button.stop{background:#B4453A;border-color:transparent}
.pp-btns button.stop:hover{background:#cc5448}
.pp-toggles{display:flex;gap:6px;margin-top:6px}
.pp-toggles button{font-size:10.5px;padding:6px 0;opacity:.65}
.pp-toggles button.on{opacity:1;border-color:rgba(232,199,138,.55);color:#fff0cf;background:rgba(232,199,138,.14)}
.pp-h{position:relative;margin-top:12px;padding:10px 12px 9px;border-radius:14px;
  background:linear-gradient(160deg,rgba(255,255,255,.09),rgba(0,0,0,.18));border:1px solid rgba(232,199,138,.22)}
.pp-h::before{content:"❝";position:absolute;top:-2px;left:10px;font-size:26px;line-height:1;color:rgba(232,199,138,.25)}
.pp-h-top{display:none}
.pp-h-top button{all:unset;cursor:pointer;font-size:12px;width:18px;height:18px;text-align:center;line-height:18px;
  border-radius:50%;color:#E8C78A;background:rgba(255,255,255,.08);transition:transform .3s}
.pp-h-top button:hover{background:rgba(255,255,255,.2);transform:rotate(180deg)}
.pp-ar{margin:0 0 6px;font-size:14px;line-height:1.7;text-align:center;color:#fff0cf;
  font-family:'Traditional Arabic','Amiri','Scheherazade New','Segoe UI',serif}
.pp-orn{height:1px;margin:0 18px 6px;background:linear-gradient(90deg,transparent,rgba(232,199,138,.6),transparent)}
.pp-id{margin:0;font-size:10.5px;line-height:1.45;text-align:center;opacity:.88;font-style:italic}
.pp-src{margin-top:6px;font-size:9px;text-align:center;letter-spacing:.06em;color:#E8C78A;opacity:.7}
.pp-f{margin-top:12px;padding:8px 12px;border-radius:12px;background:rgba(0,0,0,.2);border:1px solid rgba(255,255,255,.08)}
.pp-f-t{font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:#E8C78A;margin-bottom:5px}
.pp-f-r{display:flex;align-items:baseline;gap:8px;padding:2px 0;font-size:11.5px}
.pp-f-r.first{font-size:12.5px;font-weight:600}
.pp-f-d{min-width:58px;color:#E8C78A}
.pp-f-l{flex:1}
.pp-f-h{font-size:10px;opacity:.55;white-space:nowrap}
.pp-msg{margin-top:10px;font-size:11px;text-align:center;line-height:1.4;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.25)}
.pp-msg.err{color:#ffb4a8}
.pp-msg.ok{color:#a8f0cf}
`;

export function Popup() {
  const [loc, setLoc] = useState<LocationState | null | undefined>(undefined);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [hadithOverride, setHadithOverride] = useState<Hadith | null>(null);
  const [missed, setMissed] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);

  useEffect(() => {
    void Promise.all([ensureLocation(), getSettings()]).then(async ([l, s]) => {
      setLoc(l); setSettings(s);
      // Ringkasan shalat terlewat saat browser dibuka setelah waktu shalat lewat (§7.3).
      if (!l) return;
      const cache = await getSchedule();
      const today = localDate(l.timezone, new Date());
      const lateMs = s.lateToleranceMinutes * 60_000;
      const missedEvents = cache.events.filter((e) =>
        e.kind === 'obligatory' && e.id.startsWith(`${today}:`)
        && now - new Date(e.at).getTime() > lateMs && !cache.handled[e.id]);
      if (missedEvents.length > 0) {
        for (const e of missedEvents) cache.handled[e.id] = true;
        await saveSchedule(cache);
        setMissed(missedEvents.map((e) => `${LABELS[e.prayer] ?? e.prayer} (${e.atLocal})`));
      }
    });
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function testNotif() {
    try {
      const r = (await browser.runtime.sendMessage({ type: 'testNotify' })) as
        { ok?: boolean; level?: string; error?: string } | undefined;
      if (r?.ok) setMsg({ ok: true, t: 'Notifikasi tes terkirim ✓' });
      else if (r?.level && r.level !== 'granted') {
        setMsg({ ok: false, t: 'Notifikasi diblokir. Aktifkan di chrome://settings/content/notifications dan pengaturan notifikasi Windows (Chrome).' });
      } else setMsg({ ok: false, t: `Gagal: ${r?.error ?? 'tidak diketahui'}` });
    } catch (e) {
      setMsg({ ok: false, t: `Gagal: ${String(e)}` });
    }
  }

  async function toggle(patch: Partial<ReminderSettings>) {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    await browser.storage.local.set({ 'settings.v1': next });
    await browser.runtime.sendMessage({ type: 'rebuild' });
  }

  if (loc === undefined || !settings) return <main className="p-4 text-sm">Memuat…</main>;
  if (!loc) return <main className="p-4 text-sm">Memuat…</main>;

  const today = localDate(loc.timezone, new Date(now));
  const events = computeDay(today, loc, settings).filter((e) => e.kind === 'obligatory');
  const next = events.find((e) => new Date(e.at).getTime() > now);
  const prev = [...events].reverse().find((e) => new Date(e.at).getTime() <= now);
  const diff = next ? new Date(next.at).getTime() - now : 0;
  const pct = next && prev
    ? Math.min(100, Math.max(0, ((now - new Date(prev.at).getTime()) /
      (new Date(next.at).getTime() - new Date(prev.at).getTime())) * 100))
    : 0;
  const fasts = upcomingFasting(today, 2);
  const p = (n: number) => String(n).padStart(2, '0');
  const cd = `${p(Math.floor(diff / 3_600_000))}:${p(Math.floor((diff % 3_600_000) / 60_000))}:${p(Math.floor((diff % 60_000) / 1000))}`;

  // "Hadits hari ini" deterministik dari tanggal + shalat berikutnya (§7.6).
  const todayHadith = hadithOverride
    ?? (next ? selectReminderHadith(`${today}:today`, next.prayer, [], APPROVED) : APPROVED[0]);
  function otherHadith() {
    const others = APPROVED.filter((h) => h.id !== todayHadith?.id);
    if (others.length > 0) setHadithOverride(others[Math.floor(Math.random() * others.length)]);
  }

  return (
    <main className="pp">
      <style>{CSS}</style>
      <div className="pp-top">
        <span className="pp-loc">📍 {loc.label}</span>
        <a href="options.html" target="_blank" title="Pengaturan">⚙</a>
      </div>
      <div className="pp-hero">
        <div className="pp-n">{next ? 'Menuju waktu shalat' : 'Hari ini selesai'}</div>
        <div className="pp-t">{next ? cd : '--:--:--'}</div>
        {next && <div className="pp-s">{LABELS[next.prayer]} · {next.atLocal}</div>}
        {next && prev && <div className="pp-bar"><i style={{ width: `${pct}%` }} /></div>}
      </div>
      <div className="pp-row">
        {events.map((e) => {
          const cls = e === next ? ' on' : new Date(e.at).getTime() <= now ? ' past' : '';
          return (
            <div key={e.id} className={`pp-c${cls}`}>
              <em>{ICONS[e.prayer]}</em>{LABELS[e.prayer]}<b>{e.atLocal}</b>
            </div>
          );
        })}
      </div>
      {missed.length > 0 && <div className="pp-msg err">Terlewat: {missed.join(', ')}</div>}
      <div className="pp-btns">
        <button onClick={() => browser.runtime.sendMessage({ type: 'playAdhan', prayer: next?.prayer ?? 'dhuhr' })}>▶ Tes</button>
        <button className="stop" onClick={() => browser.runtime.sendMessage({ type: 'stopAdhan' })}>⏹ Stop</button>
        <button title="Tes notifikasi" onClick={() => { void testNotif(); }}>🔔 Notif</button>
      </div>
      <div className="pp-toggles">
        <button className={settings.audioEnabled ? 'on' : ''} aria-pressed={settings.audioEnabled}
          onClick={() => void toggle({ audioEnabled: !settings.audioEnabled })}>
          {settings.audioEnabled ? '🔊' : '🔇'} Adzan
        </button>
        <button className={settings.notificationsEnabled ? 'on' : ''} aria-pressed={settings.notificationsEnabled}
          onClick={() => void toggle({ notificationsEnabled: !settings.notificationsEnabled })}>
          {settings.notificationsEnabled ? '🔔' : '🔕'} Notifikasi
        </button>
      </div>
      {fasts.length > 0 && (
        <section className="pp-f">
          <div className="pp-f-t">🌙 Jadwal puasa</div>
          {fasts.map((f, i) => (
            <div key={f.date} className={`pp-f-r${i === 0 ? ' first' : ''}`}>
              <span className="pp-f-d">{relativeDay(today, f.date)}</span>
              <span className="pp-f-l">{f.items.map((x) => x.label).join(' · ')}</span>
              <span className="pp-f-h">{f.hijri.day} {HIJRI_MONTHS[f.hijri.month - 1].slice(0, 3)}</span>
            </div>
          ))}
        </section>
      )}
      {todayHadith && (
        <section className="pp-h">
          <div className="pp-h-top" style={{ display: 'none' }}></div>
          <p lang="ar" dir="rtl" className="pp-ar">{todayHadith.arabic}</p>
          <div className="pp-orn" />
          <p className="pp-id">{todayHadith.translationId}</p>
          <div className="pp-src">
            {todayHadith.source.collection}
            {todayHadith.source.number ? ` no. ${todayHadith.source.number}` : ''} · {todayHadith.grade}
          </div>
        </section>
      )}
      {msg && <div className={`pp-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.t}</div>}
    </main>
  );
}
