export type PrayerKey =
  | 'imsak' | 'fajr' | 'sunrise' | 'dhuha'
  | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface LocationState {
  mode: 'gps' | 'manual';
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  cityId?: string;
  label: string;
  timezone: string;
  updatedAt: string;
}

export interface PrayerEvent {
  id: string;
  prayer: PrayerKey;
  at: string;
  atLocal: string;
  timezone: string;
  kind: 'obligatory' | 'sunnah-window' | 'info';
  adhanEnabled: boolean;
  preReminderAt?: string;
}

export interface ReminderSettings {
  notificationsEnabled: boolean;
  audioEnabled: boolean;
  volume: number;
  preReminderMinutes: 0 | 5 | 10 | 15;
  lateToleranceMinutes: number;
  calculationMethod: 'kemenag' | 'mwl' | 'umm-al-qura' | 'custom';
  adjustments: Partial<Record<PrayerKey, number>>;
  asrMadhhab: 'shafi' | 'hanafi';
  imsakMinutesBefore: number;
}

export interface Hadith {
  id: string;
  arabic: string;
  translationId: string;
  narrator?: string;
  source: { collection: string; book?: string; number?: string };
  grade: 'sahih' | 'hasan' | 'sahih li ghairih' | 'hasan li ghairih';
  gradeSource: string;
  tags: string[];
  reviewedBy: string;
  reviewedAt: string;
  status: 'draft' | 'approved';
}

export interface SunnahPractice {
  id: string;
  title: string;
  contexts: PrayerKey[];
  timing: 'before' | 'after' | 'window' | 'anytime';
  rakats?: string;
  description: string;
  evidenceHadithIds: string[];
  status: 'draft' | 'approved';
}

export interface AlarmSpec {
  eventId: string;
  name: string;
  at: string;
}

export const DEFAULT_SETTINGS: ReminderSettings = {
  notificationsEnabled: true,
  audioEnabled: true,
  volume: 0.8,
  preReminderMinutes: 0,
  lateToleranceMinutes: 10,
  calculationMethod: 'kemenag',
  adjustments: {},
  asrMadhhab: 'shafi',
  imsakMinutesBefore: 10,
};

export const FARDHU: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
