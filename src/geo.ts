import { cities, type City } from '@pengingat-shalat/content';

/** Cari kota terdekat dari koordinat (jarak Euclidean kasar, cukup untuk Indonesia). */
export function nearestCity(lat: number, lon: number): City {
  let best = cities[0];
  let bestD = Infinity;
  for (const c of cities) {
    const d = (c.latitude - lat) ** 2 + (c.longitude - lon) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

export function searchCities(query: string): City[] {
  const q = query.trim().toLowerCase();
  if (!q) return cities;
  return cities.filter(
    (c) => c.name.toLowerCase().includes(q) || c.province.toLowerCase().includes(q),
  );
}
