import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CitySchema, HadithSchema, SunnahSchema } from './schema';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const read = (f: string) => JSON.parse(readFileSync(join(root, f), 'utf8'));

const errors: string[] = [];

// --- Cities ---
const cities = read('cities.json');
const cityIds = new Set<string>();
for (const [i, raw] of (cities as unknown[]).entries()) {
  const r = CitySchema.safeParse(raw);
  if (!r.success) { errors.push(`cities[${i}]: ${r.error.message}`); continue; }
  if (cityIds.has(r.data.id)) errors.push(`cities[${i}]: duplikat id "${r.data.id}"`);
  cityIds.add(r.data.id);
}

// --- Hadiths ---
const hadiths = read('hadiths.json');
const hadithIds = new Set<string>();
const approvedHadithIds = new Set<string>();
for (const [i, raw] of (hadiths as unknown[]).entries()) {
  const r = HadithSchema.safeParse(raw);
  if (!r.success) { errors.push(`hadiths[${i}]: ${r.error.message}`); continue; }
  const h = r.data;
  if (hadithIds.has(h.id)) errors.push(`hadiths[${i}]: duplikat id "${h.id}"`);
  hadithIds.add(h.id);
  if (h.status === 'approved') approvedHadithIds.add(h.id);
  // Aturan rencana 8: approved wajib lengkap + reviewedAt valid.
  if (h.status === 'approved') {
    if (!h.reviewedBy || h.reviewedBy === 'PENDING_REVIEW') {
      errors.push(`hadiths[${i}] (${h.id}): approved tanpa peninjau`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(h.reviewedAt)) {
      errors.push(`hadiths[${i}] (${h.id}): approved tanpa reviewedAt ISO date`);
    }
  }
}

// --- Sunnah ---
const sunnah = read('sunnah.json');
const sunnahIds = new Set<string>();
for (const [i, raw] of (sunnah as unknown[]).entries()) {
  const r = SunnahSchema.safeParse(raw);
  if (!r.success) { errors.push(`sunnah[${i}]: ${r.error.message}`); continue; }
  const s = r.data;
  if (sunnahIds.has(s.id)) errors.push(`sunnah[${i}]: duplikat id "${s.id}"`);
  sunnahIds.add(s.id);
  for (const hid of s.evidenceHadithIds) {
    if (!hadithIds.has(hid)) {
      errors.push(`sunnah[${i}] (${s.id}): evidence merujuk hadits tidak dikenal "${hid}"`);
    } else if (!approvedHadithIds.has(hid)) {
      errors.push(`sunnah[${i}] (${s.id}): evidence merujuk hadits belum approved "${hid}"`);
    }
  }
  if (s.status === 'approved' && s.evidenceHadithIds.length === 0) {
    errors.push(`sunnah[${i}] (${s.id}): approved tanpa evidence hadits`);
  }
}

if (errors.length > 0) {
  console.error(`Validasi konten gagal (${errors.length} masalah):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`Konten valid: ${cityIds.size} kota, ${hadithIds.size} hadits, ${sunnahIds.size} sunnah.`);
