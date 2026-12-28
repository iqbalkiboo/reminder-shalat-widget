import { describe, expect, it } from 'vitest';
import { fastingFor, relativeDay, toHijri, upcomingFasting } from '../src/fasting';

describe('fasting', () => {
  it('mengonversi ke Hijriah', () => {
    // 1 Muharram 1447 H = 26/27 Juni 2025
    const h = toHijri('2025-06-27');
    expect(h.year).toBe(1447);
    expect(h.month).toBe(1);
  });

  it('Senin dan Kamis', () => {
    // 2026-12-28 = Senin, 2026-12-31 = Kamis
    expect(fastingFor('2026-12-28').items.map((i) => i.kind)).toContain('monday');
    expect(fastingFor('2026-12-31').items.map((i) => i.kind)).toContain('thursday');
    expect(fastingFor('2026-12-29').items.some((i) => i.kind === 'monday' || i.kind === 'thursday')).toBe(false);
  });

  it('upcomingFasting terurut dan relativeDay', () => {
    const list = upcomingFasting('2026-12-29', 3);
    expect(list).toHaveLength(3);
    expect(list[0].date <= list[1].date).toBe(true);
    expect(relativeDay('2026-12-29', '2026-12-29')).toBe('Hari ini');
    expect(relativeDay('2026-12-29', '2026-12-30')).toBe('Besok');
  });
});
