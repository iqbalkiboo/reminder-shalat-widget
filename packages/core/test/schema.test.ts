import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/types';
import { parseLocation, parseSettings } from '../src/schema';

describe('schema validasi input (Zod)', () => {
  it('parseSettings mengembalikan default untuk input rusak', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('bukan objek')).toEqual(DEFAULT_SETTINGS);
  });

  it('parseSettings mempertahankan field valid dan membuang field rusak', () => {
    const s = parseSettings({ volume: 5, audioEnabled: false, preReminderMinutes: 10 });
    expect(s.volume).toBe(DEFAULT_SETTINGS.volume); // 5 di luar 0..1 → default
    expect(s.audioEnabled).toBe(false);
    expect(s.preReminderMinutes).toBe(10);
    expect(s.lateToleranceMinutes).toBe(DEFAULT_SETTINGS.lateToleranceMinutes);
  });

  it('parseLocation menolak koordinat/zona waktu tidak valid', () => {
    expect(parseLocation(null)).toBeNull();
    expect(parseLocation({ label: 'X', timezone: 'Bukan/Zona' })).toBeNull();
    const valid = {
      mode: 'manual', latitude: -6.2, longitude: 106.8, cityId: 'jakarta',
      label: 'Jakarta', timezone: 'Asia/Jakarta', updatedAt: '2026-12-28T00:00:00.000Z',
    };
    expect(parseLocation(valid)?.label).toBe('Jakarta');
    expect(parseLocation({ ...valid, latitude: 999 })).toBeNull();
  });
});
