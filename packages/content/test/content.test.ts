import { describe, expect, it } from 'vitest';
import { cities, hadiths, sunnah, findCity } from '../src/index';

describe('content datasets', () => {
  it('kota unik dan punya koordinat valid', () => {
    const ids = cities.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of cities) {
      expect(c.latitude).toBeGreaterThanOrEqual(-11);
      expect(c.latitude).toBeLessThanOrEqual(6);
      expect(c.longitude).toBeGreaterThanOrEqual(95);
      expect(c.longitude).toBeLessThanOrEqual(141);
    }
  });

  it('kota uji rencana (7.2) tersedia', () => {
    for (const id of ['sabang', 'jakarta', 'pontianak', 'balikpapan', 'makassar', 'jayapura']) {
      expect(findCity(id)).toBeDefined();
    }
  });

  it('hadith id unik; sunnah evidence merujuk hadits dikenal & approved', () => {
    const byId = new Map(hadiths.map((h) => [h.id, h]));
    expect(byId.size).toBe(hadiths.length);
    for (const s of sunnah) {
      for (const hid of s.evidenceHadithIds) {
        expect(byId.get(hid)?.status).toBe('approved');
      }
    }
  });

  it('governance: hadits approved punya peninjau & tanggal; target >= 24 hadits', () => {
    const approved = hadiths.filter((h) => h.status === 'approved');
    expect(approved.length).toBeGreaterThanOrEqual(24);
    for (const h of approved) {
      expect(h.reviewedBy).toBeTruthy();
      expect(h.reviewedBy).not.toBe('PENDING_REVIEW');
      expect(h.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(h.arabic.length).toBeGreaterThan(10);
      expect(h.translationId.length).toBeGreaterThan(10);
    }
  });
});
