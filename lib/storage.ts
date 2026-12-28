import {
  DEFAULT_SETTINGS, parseLocation, parseSettings,
  type LocationState, type PrayerEvent, type ReminderSettings,
} from '@pengingat-shalat/core';

export const KEYS = {
  settings: 'settings.v1',
  location: 'location.v1',
  schedule: 'schedule.v1',
  hadithHistory: 'hadithHistory.v1',
  diagnostics: 'diagnostics.v1',
} as const;

export interface ScheduleCache {
  version: string;
  events: PrayerEvent[];
  handled: Record<string, boolean>;
}

// chrome.storage.local.get mengembalikan { key: value } — key utuh, bukan short key.
export async function getSettings(): Promise<ReminderSettings> {
  const all = await browser.storage.local.get(KEYS.settings);
  return parseSettings(all[KEYS.settings] ?? DEFAULT_SETTINGS);
}

export async function getLocation(): Promise<LocationState | null> {
  const all = await browser.storage.local.get(KEYS.location);
  return parseLocation(all[KEYS.location]);
}

export async function saveLocation(loc: LocationState): Promise<void> {
  await browser.storage.local.set({ [KEYS.location]: loc });
}

export async function getSchedule(): Promise<ScheduleCache> {
  const all = await browser.storage.local.get(KEYS.schedule);
  return (all[KEYS.schedule] as ScheduleCache) ?? { version: '', events: [], handled: {} };
}

export async function saveSchedule(cache: ScheduleCache): Promise<void> {
  await browser.storage.local.set({ [KEYS.schedule]: cache });
}

export async function pushDiagnostic(entry: string): Promise<void> {
  const all = await browser.storage.local.get(KEYS.diagnostics);
  const list = ((all[KEYS.diagnostics] as string[]) ?? []).slice(-9);
  list.push(`${new Date().toISOString()} ${entry}`);
  await browser.storage.local.set({ [KEYS.diagnostics]: list });
}