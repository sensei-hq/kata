import { z } from 'zod'

/** Sync columns present on every user-owned, syncable entity */
export const syncColumns = {
	id: z.string().uuid(),
	user_id: z.string().uuid(),
	created_at: z.string().datetime(),
	updated_at: z.string().datetime(),
	sync_version: z.number().int().nonnegative(),
	is_deleted: z.boolean().default(false)
}
