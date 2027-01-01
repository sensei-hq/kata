import { z } from 'zod'

export const UserProfileLocalSchema = z.object({
	id: z.string().uuid(),
	display_name: z.string().nullable().default(null),
	date_of_birth: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.nullable()
		.default(null),
	age_range: z
		.enum(['18-24', '25-34', '35-44', '45-54', '55-64', '65+'])
		.nullable()
		.default(null),
	gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).nullable().default(null),
	height_cm: z.number().positive().nullable().default(null),
	weight_kg: z.number().positive().nullable().default(null),
	height_unit: z.enum(['cm', 'ft_in']).default('cm'),
	weight_unit: z.enum(['kg', 'lbs']).default('kg'),
	measurement_unit: z.enum(['cm', 'inches']).default('cm'),
	created_at: z.string().datetime(),
	updated_at: z.string().datetime()
})

export type UserProfileLocal = z.infer<typeof UserProfileLocalSchema>
