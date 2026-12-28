import {
  buildAlarmPlan, computeDay, localDate, selectReminderHadith,
  type LocationState, type PrayerEvent,
} from '@pengingat-shalat/core';
import { hadiths } from '@pengingat-shalat/content';
import {
  getSchedule, getSettings, getLocation, saveLocation, pushDiagnostic, saveSchedule,
  KEYS, type ScheduleCache,
} from '../lib/storage';

import { cityForTimezone, deviceTimezone, locationFromCity } from '../lib/device';

const APPROVED = hadiths.filter((h) => h.status === 'approved');

// API offscreen belum ada di tipe webextension-polyfill 0.12; akses aman via cast.
type OffscreenApi = {
  createDocument(opts: {
    url: string;
    reasons: string[];
    justification: string;
  }): Promise<void>;
};
const offscreenApi = (browser as unknown as { offscreen?: OffscreenApi }).offscreen;

// browser.tabs.create tidak butuh izin "tabs" (izin itu hanya untuk membaca URL/judul tab).
const tabsApi = (browser as unknown as { tabs?: { create(o: { url: string }): void } }).tabs;

/** Versi cache: perubahan lokasi/pengaturan membatalkan event usang (§9). */
function versionOf(loc: LocationState | null, settings: unknown): string {
  return JSON.stringify({ loc, settings });
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void getLocation().then(async (l) => {
      if (!l) {
        const city = cityForTimezone(deviceTimezone());
        await saveLocation(locationFromCity(city));
      }
      await rebuildSchedule(new Date());
    });
  });
  browser.runtime.onStartup.addListener(() => { void rebuildSchedule(new Date()); });
  browser.alarms.onAlarm.addListener((alarm) => { void onAlarm(alarm); });

  // Perintah dari popup/options: bangun ulang jadwal atau putar adzan.
  browser.runtime.onMessage.addListener(((msg: unknown, _sender: unknown, sendResponse: (r: unknown) => void) => {
    const m = msg as { type?: string; prayer?: string } | undefined;
    if (m?.type === 'rebuild') {
      rebuildSchedule(new Date())
        .then(() => sendResponse({ ok: true }))
        .catch((e) => {
          void pushDiagnostic(`rebuild error: ${String(e)}`);
          sendResponse({ ok: false, error: String(e) });
        });
      return true;
    }
    if (m?.type === 'adhanState') {
      const mm = msg as { playing?: boolean; asset?: string };
      void browser.storage.local.set({ 'adhan.v1': { playing: !!mm.playing, asset: mm.asset ?? null, at: Date.now() } });
      return undefined;
    }
    if (m?.type === 'testNotify') {
      (async () => {
        const level = await (browser.notifications as unknown as { getPermissionLevel(): Promise<string> }).getPermissionLevel();
        if (level !== 'granted') { sendResponse({ ok: false, level }); return; }
        await browser.notifications.create('test-' + Date.now(), {
          type: 'basic',
          iconUrl: browser.runtime.getURL('/icons/icon-128.png'),
          title: 'Pengingat Shalat',
          message: 'Notifikasi berfungsi dengan baik ✓',
        });
        sendResponse({ ok: true, level });
      })().catch((e) => sendResponse({ ok: false, error: String(e) }));
      return true;
    }
    if (m?.type === 'stopAdhan') {
      playAdhan('stop')
        .then(() => browser.storage.local.set({ 'adhan.v1': { playing: false, asset: null, at: Date.now() } }))
        .then(() => sendResponse({ ok: true }))
        .catch((e) => sendResponse({ ok: false, error: String(e) }));
      return true;
    }
    if (m?.type === 'playAdhan') {
      playAdhan(m.prayer ?? 'dhuhr')
        .then(() => sendResponse({ ok: true }))
        .catch((e) => sendResponse({ ok: false, error: String(e) }));
      return true;
    }
    return undefined;
  }) as never);
});

export async function rebuildSchedule(now: Date): Promise<void> {
  const loc = await getLocation();
  const settings = await getSettings();
  if (!loc) return;

  const version = versionOf(loc, settings);
  const tz = loc.timezone;
  const today = localDate(tz, now);
  const events: PrayerEvent[] = [];
  // 3 hari ke depan (hari ini, besok, lusa) dalam tanggal lokal (§9).
  const base = new Date(`${today}T12:00:00Z`).getTime();
  for (let i = 0; i < 3; i++) {
    const dateStr = new Date(base + i * 86_400_000).toISOString().slice(0, 10);
    events.push(...computeDay(dateStr, loc, settings));
  }

  const plan = buildAlarmPlan(events, now);
  await browser.alarms.clearAll();
  // Alarm penjaga: membangun ulang jadwal tiap 15 menit agar tidak ada alarm yang hilang.
  await browser.alarms.create('sync', { periodInMinutes: 15, delayInMinutes: 15 });
  for (const spec of plan) {
    await browser.alarms.create(spec.name, { when: spec.at.getTime() });
  }

  // Pertahankan flag handled agar event yang sudah fired tidak dobel (§7.3),
  // termasuk flag pre-reminder (pre:<eventId>).
  const prev = await getSchedule();
  const handled: Record<string, boolean> = {};
  for (const e of events) {
    if (prev.handled[e.id]) handled[e.id] = true;
    if (prev.handled[`pre:${e.id}`]) handled[`pre:${e.id}`] = true;
  }
  const cache: ScheduleCache = { version, events, handled };
  await saveSchedule(cache);
  await pushDiagnostic(`rebuild: ${plan.length} alarm, ${events.length} event`);
}

async function onAlarm(alarm: { name: string }): Promise<void> {
  if (alarm.name === 'sync') {
    await rebuildSchedule(new Date());
    return;
  }
  const now = new Date();
  const cache = await getSchedule();
  const settings = await getSettings();
  const loc = await getLocation();

  const isPre = alarm.name.startsWith('pre:');
  const eventId = alarm.name.replace(/^(pre|adhan):/, '');
  const event = cache.events.find((e) => e.id === eventId);

  if (!event) {
    // Event usang (lokasi/pengaturan berubah): bangun ulang, jangan bunyi apa pun.
    await pushDiagnostic(`stale alarm ${alarm.name}`);
    await rebuildSchedule(now);
    return;
  }

  if (isPre) {
    const preKey = `pre:${event.id}`;
    if (cache.handled[preKey]) return; // idempoten
    cache.handled[preKey] = true;
    await saveSchedule(cache);
    if (settings.notificationsEnabled) {
      await notify(event, loc, 'pre', 'Pengingat: shalat sebentar lagi',
        `${event.atLocal} · ${loc?.label ?? ''}`);
    }
    await pushDiagnostic(`pre-fired: ${event.id}`);
    return;
  }
  if (cache.handled[event.id]) return; // idempoten (§7.3)

  const late = now.getTime() - new Date(event.at).getTime();
  if (late > settings.lateToleranceMinutes * 60_000) {
    cache.handled[event.id] = true;
    await saveSchedule(cache);
    await pushDiagnostic(`missed: ${event.id}`);
    return;
  }

  cache.handled[event.id] = true;
  await saveSchedule(cache);

  // Pilih hadits pengingat (hanya approved) hindari 7 riwayat terakhir (§7.6).
  const all = await browser.storage.local.get(KEYS.hadithHistory);
  const prevHistory = (all[KEYS.hadithHistory] as string[] | undefined) ?? [];
  const hadith = selectReminderHadith(event.id, event.prayer, prevHistory.slice(-7), APPROVED);
  if (hadith) {
    const history = prevHistory.slice(-6);
    history.push(hadith.id);
    await browser.storage.local.set({ [KEYS.hadithHistory]: history });
  }

  if (settings.notificationsEnabled) {
    await notify(event, loc, 'adhan', `Waktunya Shalat ${labelOf(event.prayer)}`,
      `${event.atLocal} · ${loc?.label ?? ''} · Klik untuk melihat hadits pengingat`);
  }

  if (settings.audioEnabled) {
    await playAdhan(event.prayer).catch(async () => {
      await pushDiagnostic(`audio gagal: ${event.id}`);
    });
  }
  await pushDiagnostic(`fired: ${event.id}`);
  await rebuildSchedule(now);
}

async function notify(
  event: PrayerEvent, loc: LocationState | null, kind: 'pre' | 'adhan', title: string, body: string,
): Promise<void> {
  const options: Record<string, unknown> = {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icons/icon-128.png'),
    title,
    message: body,
  };
  // Tombol aksi untuk alarm adzan (§7.3): putar adzan manual & buka halaman pengingat.
  if (kind === 'adhan') {
    options.buttons = [
      { title: 'Putar Adzan' },
      { title: 'Lihat Hadits' },
    ];
  }
  const id = kind === 'adhan' ? `evt-${event.id}` : `pre-${event.id}`;
  await browser.notifications.create(id, options as never);
}

function openReminder(eventId: string): void {
  const url = `${browser.runtime.getURL('/')}reminder.html?event=${encodeURIComponent(eventId)}`;
  if (tabsApi) tabsApi.create({ url });
  else void browser.runtime.openOptionsPage();
}

browser.notifications.onClicked.addListener((notifId: string) => {
  if (notifId.startsWith('evt-') || notifId.startsWith('pre-')) {
    openReminder(notifId.slice(4));
  }
});

browser.notifications.onButtonClicked.addListener((notifId: string, buttonIndex: number) => {
  if (!notifId.startsWith('evt-')) return;
  const eventId = notifId.slice(4);
  if (buttonIndex === 0) {
    // Tombol "Putar Adzan": fallback gestur pengguna bila audio otomatis gagal/diblokir.
    const prayer = eventId.split(':').pop() ?? 'dhuhr';
    void playAdhan(prayer).catch(() => {});
    void browser.notifications.clear(notifId);
  } else {
    openReminder(eventId);
  }
});

export async function playAdhan(prayer: string): Promise<void> {
  if (prayer === 'stop') {
    await browser.runtime.sendMessage({ type: 'stop' }).catch(() => {});
    return;
  }
  // Pastikan offscreen document ada, lalu perintah PLAY (§7.4).
  if (offscreenApi) {
    const contexts = await browser.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT' as never],
    }).catch(() => []);
    if (contexts.length === 0) {
      const ready = new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 3000);
        const l = (m: unknown) => {
          if ((m as { type?: string })?.type === 'offscreenReady') {
            clearTimeout(t); browser.runtime.onMessage.removeListener(l); resolve();
          }
        };
        browser.runtime.onMessage.addListener(l);
      });
      await offscreenApi.createDocument({
        url: 'offscreen.html',
        reasons: ['AUDIO_PLAYBACK'],
        justification: 'Memutar audio adzan saat waktu shalat tiba',
      });
      await ready;
    }
  }
  await browser.runtime.sendMessage({
    type: 'play',
    asset: prayer === 'fajr' ? 'adzan-subuh' : 'adzan-reguler',
    volume: (await getSettings()).volume,
  });
}

export function labelOf(prayer: string): string {
  const map: Record<string, string> = {
    fajr: 'Subuh', dhuhr: 'Dzuhur', asr: 'Ashar', maghrib: 'Maghrib', isha: 'Isya',
  };
  return map[prayer] ?? prayer;
}
