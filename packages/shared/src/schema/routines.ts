import { z } from 'zod'
import { syncColumns } from './base.ts'

export const RoutineSchema = z.object({
	...syncColumns,
	name: z.string().min(1),
	description: z.string().nullable().default(null),
	routine_type: z.enum(['warmup', 'main', 'cooldown', 'custom']).default('main'),
	estimated_duration_min: z.number().int().positive().nullable().default(null)
})

export type Routine = z.infer<typeof RoutineSchema>

export const RoutineExerciseSchema = z.object({
	id: z.string().uuid(),
	routine_id: z.string().uuid(),
	exercise_id: z.string().uuid(),
	sort_order: z.number().int().nonnegative(),
	sets_override: z.number().int().positive().nullable().default(null),
	reps_override: z.number().int().positive().nullable().default(null),
	duration_sec_override: z.number().int().positive().nullable().default(null),
	rest_sec_override: z.number().int().nonnegative().nullable().default(null),
	notes: z.string().nullable().default(null)
})

export type RoutineExercise = z.infer<typeof RoutineExerciseSchema>
