import { z } from 'zod'
import { syncColumns } from './base.ts'

export const ExerciseSchema = z.object({
	...syncColumns,
	name: z.string().min(1),
	description: z.string().nullable().default(null),
	exercise_type: z
		.enum(['strength', 'cardio', 'stretch', 'plyometric', 'isometric', 'other'])
		.nullable()
		.default(null),
	muscle_groups: z.array(z.string()).default([]),
	equipment_needed: z.array(z.string()).default([]),
	default_sets: z.number().int().positive().nullable().default(null),
	default_reps: z.number().int().positive().nullable().default(null),
	default_duration_sec: z.number().int().positive().nullable().default(null),
	default_rest_sec: z.number().int().nonnegative().nullable().default(null),
	media_ref_id: z.string().uuid().nullable().default(null),
	catalog_exercise_id: z.string().uuid().nullable().default(null)
})

export type Exercise = z.infer<typeof ExerciseSchema>
