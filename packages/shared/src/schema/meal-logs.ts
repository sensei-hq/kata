import { z } from 'zod'
import { syncColumns } from './base.ts'

const IngredientSchema = z.object({
	name: z.string().min(1),
	quantity: z.number().positive().nullable().default(null),
	unit: z.string().nullable().default(null)
})

export const MealLogSchema = z.object({
	...syncColumns,
	logged_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	meal_number: z.number().int().positive(),
	name: z.string().nullable().default(null),
	ingredients: z.array(IngredientSchema).default([]),
	protein_g: z.number().nonnegative().default(0),
	fat_g: z.number().nonnegative().default(0),
	carbs_g: z.number().nonnegative().default(0),
	fiber_g: z.number().nonnegative().default(0),
	calories: z.number().nonnegative().default(0),
	recipe_id: z.string().uuid().nullable().default(null),
	photo_url: z.string().nullable().default(null),
	notes: z.string().nullable().default(null),
	time: z
		.string()
		.regex(/^\d{2}:\d{2}$/)
		.nullable()
		.default(null)
})

export type MealLog = z.infer<typeof MealLogSchema>
export type Ingredient = z.infer<typeof IngredientSchema>
