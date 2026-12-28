import { describe, expect, it } from 'vitest';
import { localDate, localTime, zonedTimeToUtc, addDays, tzOffsetMs } from '../src/time';

describe('time utils', () => {
  it('localDate/localTime WIB', () => {
    const instant = new Date('2026-12-23T04:30:00Z'); // 11:30 WIB
    expect(localDate('Asia/Jakarta', instant)).toBe('2026-12-23');
    expect(localTime('Asia/Jakarta', instant)).toBe('11:30');
  });

  it('WITA beda 1 jam dari WIB', () => {
    const instant = new Date('2026-12-23T04:30:00Z');
    expect(localTime('Asia/Makassar', instant)).toBe('12:30');
    expect(localTime('Asia/Jayapura', instant)).toBe('13:30');
  });

  it('zonedTimeToUtc membalik localTime', () => {
    const d = zonedTimeToUtc('Asia/Jakarta', 2026, 12, 23, 11, 30);
    expect(localTime('Asia/Jakarta', d)).toBe('11:30');
    expect(d.toISOString()).toBe('2026-12-23T04:30:00.000Z');
  });

  it('tzOffsetMs Indonesia tanpa DST', () => {
    expect(tzOffsetMs('Asia/Jakarta', new Date('2026-06-23T00:00:00Z'))).toBe(7 * 3600_000);
    expect(tzOffsetMs('Asia/Makassar', new Date('2026-01-23T00:00:00Z'))).toBe(8 * 3600_000);
    expect(tzOffsetMs('Asia/Jayapura', new Date('2026-01-23T00:00:00Z'))).toBe(9 * 3600_000);
  });

  it('addDays melewati bulan/tahun', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29'); // kabisat
  });
});
