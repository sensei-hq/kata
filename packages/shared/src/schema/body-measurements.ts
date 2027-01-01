import { z } from 'zod'
import { syncColumns } from './base.ts'

export const BodyMeasurementSchema = z.object({
	...syncColumns,
	measured_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	weight: z.number().positive().nullable().default(null),
	weight_unit: z.enum(['kg', 'lbs']).nullable().default(null),
	body_fat_pct: z.number().min(0).max(100).nullable().default(null),
	subcutaneous_fat_pct: z.number().min(0).max(100).nullable().default(null),
	visceral_fat: z.number().nonnegative().nullable().default(null),
	waist_cm: z.number().positive().nullable().default(null),
	hip_cm: z.number().positive().nullable().default(null),
	chest_cm: z.number().positive().nullable().default(null),
	bicep_left_cm: z.number().positive().nullable().default(null),
	bicep_right_cm: z.number().positive().nullable().default(null),
	thigh_left_cm: z.number().positive().nullable().default(null),
	thigh_right_cm: z.number().positive().nullable().default(null),
	calf_left_cm: z.number().positive().nullable().default(null),
	calf_right_cm: z.number().positive().nullable().default(null),
	neck_cm: z.number().positive().nullable().default(null),
	bmi: z.number().positive().nullable().default(null),
	metabolic_age: z.number().int().positive().nullable().default(null),
	skeletal_muscle_pct: z.number().min(0).max(100).nullable().default(null),
	fat_free_mass_kg: z.number().positive().nullable().default(null),
	bmr_kcal: z.number().positive().nullable().default(null),
	protein_pct: z.number().min(0).max(100).nullable().default(null),
	muscle_mass_kg: z.number().positive().nullable().default(null),
	source: z
		.enum(['manual', 'smart_scale', 'apple_health', 'google_fit'])
		.default('manual'),
	notes: z.string().nullable().default(null)
})

export type BodyMeasurement = z.infer<typeof BodyMeasurementSchema>

export const ProgressPhotoSchema = z.object({
	...syncColumns,
	photo_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	photo_url: z.string(),
	pose_type: z.enum(['front', 'side', 'back']),
	measurement_id: z.string().uuid().nullable().default(null),
	notes: z.string().nullable().default(null)
})

export type ProgressPhoto = z.infer<typeof ProgressPhotoSchema>

export const DeviationLogSchema = z.object({
	...syncColumns,
	logged_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	description: z.string().min(1),
	caloric_impact: z.number().nullable().default(null),
	notes: z.string().nullable().default(null)
})

export type DeviationLog = z.infer<typeof DeviationLogSchema>
