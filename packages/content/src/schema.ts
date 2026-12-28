import { z } from 'zod';

export const CitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  province: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().min(1),
});
export type City = z.infer<typeof CitySchema>;

export const HadithSchema = z.object({
  id: z.string().min(1),
  arabic: z.string().min(1),
  translationId: z.string().min(1),
  narrator: z.string().optional(),
  source: z.object({
    collection: z.string().min(1),
    book: z.string().optional(),
    number: z.string().min(1).optional(),
  }),
  grade: z.enum(['sahih', 'hasan', 'sahih li ghairih', 'hasan li ghairih']),
  gradeSource: z.string().min(1),
  tags: z.array(z.string()).min(1),
  reviewedBy: z.string().min(1),
  reviewedAt: z.string(),
  status: z.enum(['draft', 'approved']),
});
export type Hadith = z.infer<typeof HadithSchema>;

export const SunnahSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  contexts: z.array(z.string()).min(1),
  timing: z.enum(['before', 'after', 'window', 'anytime']),
  rakats: z.string().optional(),
  description: z.string().min(1),
  evidenceHadithIds: z.array(z.string()),
  status: z.enum(['draft', 'approved']),
});
export type Sunnah = z.infer<typeof SunnahSchema>;
