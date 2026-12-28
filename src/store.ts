import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS, parseLocation, parseSettings, type LocationState, type ReminderSettings,
} from '@pengingat-shalat/core';

const LOC_KEY = 'location.v1';
const SET_KEY = 'settings.v1';

export function useLocation() {
  const [location, setLocation] = useState<LocationState | null>(() => {
    try {
      const raw = localStorage.getItem(LOC_KEY);
      return raw ? parseLocation(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  });
  const save = useCallback((loc: LocationState | null) => {
    setLocation(loc);
    if (loc) localStorage.setItem(LOC_KEY, JSON.stringify(loc));
    else localStorage.removeItem(LOC_KEY);
  }, []);
  return { location, save };
}

export function useSettings() {
  const [settings, setSettings] = useState<ReminderSettings>(() => {
    try {
      const raw = localStorage.getItem(SET_KEY);
      return raw ? parseSettings(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  });
  const update = useCallback((patch: Partial<ReminderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(SET_KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return { settings, update };
}

/** Hitung mundur ke instant berikutnya, update tiap detik. */
export function useCountdown(target: Date | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  const diff = Math.max(0, target.getTime() - now);
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  return { h, m, s, done: diff === 0 };
}

/** Deteksi lokasi via Geolocation API (sekali, saat pengguna menekan tombol). */
export function detectPosition(): Promise<{ latitude: number; longitude: number; accuracyMeters: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation tidak tersedia di browser ini.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracyMeters: pos.coords.accuracy,
      }),
      (err) => reject(new Error(
        err.code === err.PERMISSION_DENIED
          ? 'Izin lokasi ditolak. Pilih kota manual saja.'
          : 'Lokasi tidak dapat diambil. Pilih kota manual saja.',
      )),
      { timeout: 15_000, maximumAge: 60_000 },
    );
  });
}
