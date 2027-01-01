import { z } from 'zod'
import { syncColumns } from './base.ts'

const RecipeIngredientSchema = z.object({
	name: z.string().min(1),
	quantity: z.number().positive().nullable().default(null),
	unit: z.string().nullable().default(null)
})

export const RecipeSchema = z.object({
	...syncColumns,
	name: z.string().min(1),
	description: z.string().nullable().default(null),
	ingredients: z.array(RecipeIngredientSchema).default([]),
	protein_per_serving: z.number().nonnegative().default(0),
	fat_per_serving: z.number().nonnegative().default(0),
	carbs_per_serving: z.number().nonnegative().default(0),
	fiber_per_serving: z.number().nonnegative().default(0),
	calories_per_serving: z.number().nonnegative().default(0),
	servings: z.number().int().positive().default(1),
	prep_time_minutes: z.number().int().nonnegative().nullable().default(null),
	prep_notes: z.string().nullable().default(null),
	tags: z.array(z.string()).default([]),
	dietary_labels: z.array(z.string()).default([]),
	goal_alignment: z
		.enum(['cutting', 'bulking', 'maintenance', 'recomp'])
		.nullable()
		.default(null),
	source: z.enum(['personal', 'catalog']).default('personal'),
	photo_url: z.string().nullable().default(null),
	catalog_recipe_id: z.string().uuid().nullable().default(null)
})

export type Recipe = z.infer<typeof RecipeSchema>
