import { z } from 'zod'
import { syncColumns } from './base.ts'

export const CalendarSchema = z.object({
	...syncColumns,
	program_id: z.string().uuid(),
	name: z.string().min(1),
	duration_weeks: z.number().int().positive().nullable().default(null),
	days_per_week: z.number().int().min(1).max(7).nullable().default(null)
})

export type Calendar = z.infer<typeof CalendarSchema>

export const CalendarEntrySchema = z.object({
	id: z.string().uuid(),
	calendar_id: z.string().uuid(),
	week_number: z.number().int().positive(),
	day_of_week: z.number().int().min(1).max(7),
	session_number: z.number().int().positive().default(1),
	workout_id: z.string().uuid(),
	notes: z.string().nullable().default(null)
})

export type CalendarEntry = z.infer<typeof CalendarEntrySchema>
