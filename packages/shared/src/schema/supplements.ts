import { z } from 'zod'
import { syncColumns } from './base.ts'

export const SupplementSchema = z.object({
	...syncColumns,
	name: z.string().min(1),
	supplement_type: z
		.enum(['vitamin', 'mineral', 'protein', 'amino_acid', 'pre_workout', 'fat_burner', 'other'])
		.default('other'),
	default_dose: z.string().nullable().default(null),
	frequency: z
		.enum(['daily', 'twice_daily', 'pre_workout', 'post_workout', 'as_needed'])
		.default('daily'),
	notes: z.string().nullable().default(null)
})

export type Supplement = z.infer<typeof SupplementSchema>

export const SupplementLogSchema = z.object({
	...syncColumns,
	supplement_id: z.string().uuid(),
	logged_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	logged_time: z
		.string()
		.regex(/^\d{2}:\d{2}$/)
		.nullable()
		.default(null),
	dose: z.string().nullable().default(null),
	notes: z.string().nullable().default(null)
})

export type SupplementLog = z.infer<typeof SupplementLogSchema>
