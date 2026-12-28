import { cities, type City } from '@pengingat-shalat/content';
import type { LocationState } from '@pengingat-shalat/core';
import { getLocation, saveLocation } from './storage';

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
  } catch {
    return 'Asia/Jakarta';
  }
}

/** Kota default untuk zona waktu perangkat (fallback Jakarta). */
export function cityForTimezone(tz: string): City {
  const inZone = cities.filter((c) => c.timezone === tz);
  const slug = tz.split('/')[1]?.toLowerCase();
  return (
    inZone.find((c) => c.id === slug) ??
    inZone[0] ??
    cities.find((c) => c.id === 'jakarta') ??
    cities[0]
  );
}

export function nearestCity(lat: number, lon: number): City {
  let best = cities[0]; let bestD = Infinity;
  for (const c of cities) {
    const d = (c.latitude - lat) ** 2 + (c.longitude - lon) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

export function locationFromCity(city: City, mode: 'manual' | 'gps' = 'manual'): LocationState {
  return {
    mode, latitude: city.latitude, longitude: city.longitude, cityId: city.id,
    label: city.name, timezone: city.timezone, updatedAt: new Date().toISOString(),
  };
}

/** Lokasi tersimpan, atau buat otomatis dari zona waktu perangkat saat pertama kali. */
export async function ensureLocation(): Promise<LocationState> {
  const existing = await getLocation();
  if (existing) return existing;
  const loc = locationFromCity(cityForTimezone(deviceTimezone()));
  await saveLocation(loc);
  await browser.runtime.sendMessage({ type: 'rebuild' }).catch(() => {});
  return loc;
}

/** Deteksi lokasi perangkat lewat geolokasi, dipetakan ke kota terdekat. */
export async function detectGpsLocation(): Promise<LocationState> {
  const pos = await new Promise<GeolocationPosition>((res, rej) =>
    navigator.geolocation.getCurrentPosition(res, rej, { timeout: 15_000 }));
  const city = nearestCity(pos.coords.latitude, pos.coords.longitude);
  const loc: LocationState = {
    mode: 'gps', latitude: pos.coords.latitude, longitude: pos.coords.longitude,
    accuracyMeters: pos.coords.accuracy, cityId: city.id,
    label: city.name, timezone: city.timezone, updatedAt: new Date().toISOString(),
  };
  await saveLocation(loc);
  await browser.runtime.sendMessage({ type: 'rebuild' }).catch(() => {});
  return loc;
}
