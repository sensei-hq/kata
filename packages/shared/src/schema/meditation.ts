import { z } from 'zod'
import { syncColumns } from './base.ts'

const BreathingPatternDataSchema = z.object({
	inhale_sec: z.number().int().positive(),
	hold_in_sec: z.number().int().nonnegative(),
	exhale_sec: z.number().int().positive(),
	hold_out_sec: z.number().int().nonnegative(),
	rounds: z.number().int().nonnegative()
})

export const MeditationSessionSchema = z.object({
	...syncColumns,
	logged_at: z.string().datetime(),
	session_type: z.enum(['timed', 'guided', 'breathing', 'body_scan', 'walking']),
	technique: z
		.enum([
			'box_breathing',
			'478_breathing',
			'wim_hof',
			'nadi_shodhana',
			'custom',
			'free_form',
			'guided_audio'
		])
		.nullable()
		.default(null),
	duration_minutes: z.number().int().positive(),
	media_ref_id: z.string().uuid().nullable().default(null),
	breathing_pattern: BreathingPatternDataSchema.nullable().default(null),
	mood_before: z.number().int().min(1).max(5).nullable().default(null),
	mood_after: z.number().int().min(1).max(5).nullable().default(null),
	focus_quality: z.number().int().min(1).max(5).nullable().default(null),
	context: z
		.enum(['morning', 'pre_workout', 'post_workout', 'evening', 'sleep_prep', 'other'])
		.nullable()
		.default(null),
	heart_rate_avg: z.number().int().positive().nullable().default(null),
	heart_rate_min: z.number().int().positive().nullable().default(null),
	ambient_sound: z
		.enum(['rain', 'ocean', 'white_noise', 'forest', 'silence', 'other'])
		.nullable()
		.default(null),
	notes: z.string().nullable().default(null)
})

export type MeditationSession = z.infer<typeof MeditationSessionSchema>

export const BreathingPatternSchema = z.object({
	...syncColumns,
	name: z.string().min(1),
	inhale_sec: z.number().int().positive(),
	hold_in_sec: z.number().int().nonnegative().default(0),
	exhale_sec: z.number().int().positive(),
	hold_out_sec: z.number().int().nonnegative().default(0),
	rounds: z.number().int().nonnegative().default(0),
	notes: z.string().nullable().default(null)
})

export type BreathingPattern = z.infer<typeof BreathingPatternSchema>
