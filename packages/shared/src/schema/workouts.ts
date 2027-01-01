import { z } from 'zod'
import { syncColumns } from './base.ts'

export const WorkoutSchema = z.object({
	...syncColumns,
	program_id: z.string().uuid().nullable().default(null),
	name: z.string().min(1),
	description: z.string().nullable().default(null),
	duration_minutes: z.number().int().positive().nullable().default(null),
	workout_type: z
		.enum([
			'strength',
			'hiit',
			'cardio',
			'yoga',
			'pilates',
			'stretching',
			'mobility',
			'martial_arts',
			'dance',
			'other'
		])
		.nullable()
		.default(null),
	muscle_groups: z.array(z.string()).default([]),
	intensity: z.enum(['low', 'moderate', 'high', 'extreme']).nullable().default(null),
	equipment_needed: z.array(z.string()).default([]),
	kind: z.enum(['video', 'routine']),
	tags: z.array(z.string()).default([]),
	catalog_workout_id: z.string().uuid().nullable().default(null)
})

export type Workout = z.infer<typeof WorkoutSchema>

export const WorkoutMediaSchema = z.object({
	id: z.string().uuid(),
	workout_id: z.string().uuid(),
	media_ref_id: z.string().uuid(),
	has_warmup: z.boolean().default(false),
	warmup_start_sec: z.number().int().nullable().default(null),
	warmup_end_sec: z.number().int().nullable().default(null),
	has_cooldown: z.boolean().default(false),
	cooldown_start_sec: z.number().int().nullable().default(null),
	cooldown_end_sec: z.number().int().nullable().default(null)
})

export type WorkoutMedia = z.infer<typeof WorkoutMediaSchema>

export const WorkoutRoutineSchema = z.object({
	id: z.string().uuid(),
	workout_id: z.string().uuid(),
	warmup_routine_id: z.string().uuid().nullable().default(null),
	main_routine_id: z.string().uuid(),
	cooldown_routine_id: z.string().uuid().nullable().default(null)
})

export type WorkoutRoutine = z.infer<typeof WorkoutRoutineSchema>
