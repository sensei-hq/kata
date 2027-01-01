import { z } from 'zod'
import { syncColumns } from './base.ts'

const SleepStagesSchema = z.object({
	awake_min: z.number().int().nonnegative().nullable().default(null),
	light_min: z.number().int().nonnegative().nullable().default(null),
	deep_min: z.number().int().nonnegative().nullable().default(null),
	rem_min: z.number().int().nonnegative().nullable().default(null)
})

export const SleepLogSchema = z.object({
	...syncColumns,
	sleep_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	total_duration_min: z.number().int().nonnegative(),
	time_in_bed_min: z.number().int().nonnegative().nullable().default(null),
	sleep_stages: SleepStagesSchema.nullable().default(null),
	sleep_score: z.number().int().min(0).max(100).nullable().default(null),
	resting_heart_rate: z.number().int().positive().nullable().default(null),
	source: z.enum(['apple_health', 'google_fit', 'manual']).default('manual'),
	source_device: z.string().nullable().default(null),
	notes: z.string().nullable().default(null)
})

export type SleepLog = z.infer<typeof SleepLogSchema>
