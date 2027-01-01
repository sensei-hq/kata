import { z } from 'zod'
import { syncColumns } from './base.ts'

export const ProgramSchema = z.object({
	...syncColumns,
	name: z.string().min(1),
	description: z.string().nullable().default(null),
	duration_days: z.number().int().positive().nullable().default(null),
	difficulty: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).nullable().default(null),
	source: z.enum(['commercial', 'user_created', 'catalog']).default('user_created'),
	cover_image_url: z.string().nullable().default(null),
	tags: z.array(z.string()).default([]),
	catalog_program_id: z.string().uuid().nullable().default(null)
})

export type Program = z.infer<typeof ProgramSchema>
