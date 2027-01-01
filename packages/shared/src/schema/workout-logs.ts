import { z } from 'zod'
import { syncColumns } from './base.ts'

const HeartRateZoneSchema = z.object({
	zone: z.string(),
	seconds: z.number().int().nonnegative()
})

const HeartRateSampleSchema = z.object({
	t: z.number(),
	bpm: z.number().int().positive()
})

const HeartRateRecoverySchema = z.object({
	recovery_1min: z.number().int().nullable().default(null),
	recovery_2min: z.number().int().nullable().default(null)
})

export const WorkoutLogSchema = z.object({
	...syncColumns,
	workout_id: z.string().uuid().nullable().default(null),
	program_id: z.string().uuid().nullable().default(null),
	calendar_id: z.string().uuid().nullable().default(null),
	logged_at: z.string().datetime(),
	completion_status: z.enum(['completed', 'partial', 'skipped']),
	duration_minutes: z.number().int().nonnegative().nullable().default(null),
	energy_level: z.number().int().min(1).max(5).nullable().default(null),
	notes: z.string().nullable().default(null),
	ad_hoc_name: z.string().nullable().default(null),
	heart_rate_avg: z.number().int().positive().nullable().default(null),
	heart_rate_max: z.number().int().positive().nullable().default(null),
	heart_rate_min: z.number().int().positive().nullable().default(null),
	heart_rate_zones: z.array(HeartRateZoneSchema).nullable().default(null),
	heart_rate_samples: z.array(HeartRateSampleSchema).nullable().default(null),
	heart_rate_recovery: HeartRateRecoverySchema.nullable().default(null),
	calories_active: z.number().nonnegative().nullable().default(null),
	calories_total: z.number().nonnegative().nullable().default(null),
	tracking_source: z
		.enum(['apple_health', 'health_connect', 'manual'])
		.nullable()
		.default(null)
})

export type WorkoutLog = z.infer<typeof WorkoutLogSchema>

export const WorkoutLogSetSchema = z.object({
	id: z.string().uuid(),
	workout_log_id: z.string().uuid(),
	exercise_id: z.string().uuid(),
	set_number: z.number().int().positive(),
	reps: z.number().int().nonnegative().nullable().default(null),
	weight: z.number().nonnegative().nullable().default(null),
	weight_unit: z.enum(['kg', 'lbs']).nullable().default(null),
	weight_type: z
		.enum([
			'bodyweight',
			'dumbbell',
			'kettlebell',
			'barbell',
			'cable',
			'machine',
			'band',
			'other'
		])
		.nullable()
		.default(null),
	planned_weight: z.number().nonnegative().nullable().default(null),
	duration_sec: z.number().int().nonnegative().nullable().default(null),
	rest_sec: z.number().int().nonnegative().nullable().default(null),
	notes: z.string().nullable().default(null)
})

export type WorkoutLogSet = z.infer<typeof WorkoutLogSetSchema>
