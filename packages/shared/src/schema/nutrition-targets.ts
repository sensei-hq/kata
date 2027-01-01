import { z } from 'zod'
import { syncColumns } from './base.ts'

export const NutritionTargetSchema = z.object({
	...syncColumns,
	target_type: z.enum(['cutting', 'bulking', 'maintenance']),
	protein_g: z.number().nonnegative(),
	fat_g: z.number().nonnegative(),
	carbs_g: z.number().nonnegative(),
	calories: z.number().nonnegative(),
	start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	end_date: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.nullable()
		.default(null),
	notes: z.string().nullable().default(null)
})

export type NutritionTarget = z.infer<typeof NutritionTargetSchema>
