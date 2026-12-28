export * from './schema';
import citiesJson from '../data/cities.json';
import hadithsJson from '../data/hadiths.json';
import sunnahJson from '../data/sunnah.json';
import { CitySchema, HadithSchema, SunnahSchema } from './schema';

export const cities = (citiesJson as unknown[]).map((c) => CitySchema.parse(c));
export const hadiths = (hadithsJson as unknown[]).map((h) => HadithSchema.parse(h));
export const sunnah = (sunnahJson as unknown[]).map((s) => SunnahSchema.parse(s));

export function findCity(id: string) {
  return cities.find((c) => c.id === id);
}
