import { describe, expect, it } from 'vitest';
import {
  computeDay, buildAlarmPlan, selectReminderHadith,
  DEFAULT_SETTINGS, type LocationState,
} from '../src/index';

const jakarta: LocationState = {
  mode: 'manual', latitude: -6.21, longitude: 106.85,
  label: 'Jakarta', timezone: 'Asia/Jakarta',
  updatedAt: '2026-12-23T00:00:00Z',
};
const makassar: LocationState = {
  mode: 'manual', latitude: -5.15, longitude: 119.43,
  label: 'Makassar', timezone: 'Asia/Makassar',
  updatedAt: '2026-12-23T00:00:00Z',
};

describe('computeDay', () => {
  it('menghasilkan event lengkap untuk Jakarta', () => {
    const events = computeDay('2026-12-23', jakarta, DEFAULT_SETTINGS);
    const prayers = events.map((e) => e.prayer);
    expect(prayers).toContain('imsak');
    expect(prayers).toContain('fajr');
    expect(prayers).toContain('sunrise');
    expect(prayers).toContain('dhuha');
    expect(prayers).toContain('dhuhr');
    expect(prayers).toContain('asr');
    expect(prayers).toContain('maghrib');
    expect(prayers).toContain('isha');
  });

  it('hanya 5 event obligatory dengan adhanEnabled', () => {
    const events = computeDay('2026-12-23', jakarta, DEFAULT_SETTINGS);
    const fardhu = events.filter((e) => e.kind === 'obligatory');
    expect(fardhu).toHaveLength(5);
    expect(fardhu.every((e) => e.adhanEnabled)).toBe(true);
  });

  it('waktu Subuh Jakarta wajar (04:00-05:00 WIB)', () => {
    const events = computeDay('2026-12-23', jakarta, DEFAULT_SETTINGS);
    const fajr = events.find((e) => e.prayer === 'fajr' && e.kind === 'obligatory')!;
    const hour = parseInt(fajr.atLocal.split(':')[0], 10);
    expect(hour).toBeGreaterThanOrEqual(4);
    expect(hour).toBeLessThanOrEqual(5);
  });

  it('Makassar memakai WITA (UTC+8), Subuh lebih awal dari Jakarta dalam UTC', () => {
    const evJkt = computeDay('2026-12-23', jakarta, DEFAULT_SETTINGS);
    const evMks = computeDay('2026-12-23', makassar, DEFAULT_SETTINGS);
    const fajrJkt = evJkt.find((e) => e.prayer === 'fajr' && e.kind === 'obligatory')!;
    const fajrMks = evMks.find((e) => e.prayer === 'fajr' && e.kind === 'obligatory')!;
    // Instant UTC fajr Makassar harus lebih awal ~1 jam dari Jakarta.
    expect(new Date(fajrMks.at).getTime()).toBeLessThan(new Date(fajrJkt.at).getTime());
    // Waktu lokal fajr Makassar sekitar 04:30-05:00 WITA.
    expect(fajrMks.atLocal).toMatch(/^0[45]:/);
  });

  it('event tersortir berdasarkan waktu dan id unik', () => {
    const events = computeDay('2026-12-23', jakarta, DEFAULT_SETTINGS);
    for (let i = 1; i < events.length; i++) {
      expect(events[i].at >= events[i - 1].at).toBe(true);
    }
    const ids = events.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('adjustment menit menggeser waktu fardhu', () => {
    const base = computeDay('2026-12-23', jakarta, DEFAULT_SETTINGS);
    const adjusted = computeDay('2026-12-23', jakarta, {
      ...DEFAULT_SETTINGS,
      adjustments: { dhuhr: 2 },
    });
    const dhuhrBase = base.find((e) => e.prayer === 'dhuhr' && e.kind === 'obligatory')!;
    const dhuhrAdj = adjusted.find((e) => e.prayer === 'dhuhr' && e.kind === 'obligatory')!;
    expect(new Date(dhuhrAdj.at).getTime() - new Date(dhuhrBase.at).getTime()).toBe(2 * 60_000);
  });

  it('preReminder muncul saat preReminderMinutes > 0', () => {
    const events = computeDay('2026-12-23', jakarta, {
      ...DEFAULT_SETTINGS, preReminderMinutes: 10,
    });
    const fajr = events.find((e) => e.prayer === 'fajr' && e.kind === 'obligatory')!;
    expect(fajr.preReminderAt).toBeDefined();
    expect(new Date(fajr.preReminderAt!).getTime())
      .toBe(new Date(fajr.at).getTime() - 10 * 60_000);
  });
});

describe('buildAlarmPlan', () => {
  it('hanya event masa depan, terurut, dibatasi limit', () => {
    const events = computeDay('2026-12-23', jakarta, DEFAULT_SETTINGS);
    const now = new Date('2026-12-23T02:00:00Z'); // pagi WIB
    const plan = buildAlarmPlan(events, now);
    expect(plan.every((p) => p.at.getTime() > now.getTime())).toBe(true);
    expect(plan.length).toBeLessThanOrEqual(10);
    for (let i = 1; i < plan.length; i++) {
      expect(plan[i].at.getTime()).toBeGreaterThanOrEqual(plan[i - 1].at.getTime());
    }
  });

  it('pre-reminder masuk plan saat aktif', () => {
    const events = computeDay('2026-12-23', jakarta, {
      ...DEFAULT_SETTINGS, preReminderMinutes: 5,
    });
    const now = new Date('2026-12-22T20:00:00Z');
    const plan = buildAlarmPlan(events, now, 100);
    expect(plan.some((p) => p.name.startsWith('pre:'))).toBe(true);
  });
});

describe('selectReminderHadith', () => {
  const approved = [
    { id: 'a', status: 'approved', tags: ['shalat'] },
    { id: 'b', status: 'approved', tags: ['waktu'] },
    { id: 'c', status: 'approved', tags: ['umum'] },
  ];

  it('deterministik: input sama, hasil sama', () => {
    const r1 = selectReminderHadith('2026-12-23:dhuhr', 'dhuhr', [], approved);
    const r2 = selectReminderHadith('2026-12-23:dhuhr', 'dhuhr', [], approved);
    expect(r1?.id).toBe(r2?.id);
  });

  it('menghindari recentIds bila masih ada kandidat', () => {
    const pick = selectReminderHadith('x:asr', 'asr', ['a', 'b'], approved);
    expect(pick?.id).toBe('c');
  });

  it('fallback ke seluruh daftar bila semua recent', () => {
    const pick = selectReminderHadith('x:maghrib', 'maghrib', ['a', 'b', 'c'], approved);
    expect(pick).toBeDefined();
  });
});
