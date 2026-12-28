import { z } from 'zod';
import { DEFAULT_SETTINGS, type LocationState, type ReminderSettings } from './types';

const PrayerKeySchema = z.enum([
  'imsak', 'fajr', 'sunrise', 'dhuha', 'dhuhr', 'asr', 'maghrib', 'isha',
]);

/** Validasi input pengaturan dari storage (§10 keamanan: input pengaturan divalidasi Zod). */
export const ReminderSettingsSchema = z.object({
  notificationsEnabled: z.boolean(),
  audioEnabled: z.boolean(),
  volume: z.number().min(0).max(1),
  preReminderMinutes: z.union([z.literal(0), z.literal(5), z.literal(10), z.literal(15)]),
  lateToleranceMinutes: z.number().int().min(1).max(60),
  calculationMethod: z.enum(['kemenag', 'mwl', 'umm-al-qura', 'custom']),
  adjustments: z.record(z.string(), z.number().min(-60).max(60)),
  asrMadhhab: z.enum(['shafi', 'hanafi']),
  imsakMinutesBefore: z.number().int().min(0).max(60),
});

const timezoneRefine = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const LocationStateSchema = z.object({
  mode: z.enum(['gps', 'manual']),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().nonnegative().optional(),
  cityId: z.string().min(1).optional(),
  label: z.string().min(1),
  timezone: z.string().min(1).refine(timezoneRefine, 'zona waktu tidak valid'),
  updatedAt: z.string().min(1),
});

/** Parse pengaturan tersimpan; field rusak/tidak dikenal jatuh ke default aman. */
export function parseSettings(raw: unknown): ReminderSettings {
  if (raw && typeof raw === 'object') {
    const merged = { ...DEFAULT_SETTINGS, ...(raw as Record<string, unknown>) };
    const parsed = ReminderSettingsSchema.safeParse(merged);
    if (parsed.success) {
      return {
        ...DEFAULT_SETTINGS,
        ...parsed.data,
        adjustments: parsed.data.adjustments as ReminderSettings['adjustments'],
      };
    }
    // Coba per-field agar satu field rusak tidak membuang seluruh setelan lain.
    const out: ReminderSettings = { ...DEFAULT_SETTINGS };
    const obj = raw as Record<string, unknown>;
    for (const key of Object.keys(ReminderSettingsSchema.shape) as (keyof ReminderSettings)[]) {
      const field = (ReminderSettingsSchema.shape as Record<string, z.ZodTypeAny>)[key];
      const r = field.safeParse(obj[key]);
      if (r.success) (out as unknown as Record<string, unknown>)[key] = r.data;
    }
    return { ...out, adjustments: (out.adjustments ?? {}) as ReminderSettings['adjustments'] };
  }
  return { ...DEFAULT_SETTINGS };
}

export function parseLocation(raw: unknown): LocationState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = LocationStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export { PrayerKeySchema };
