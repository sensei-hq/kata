import { z } from 'zod'
import { syncColumns } from './base.ts'

export const MediaReferenceSchema = z.object({
	...syncColumns,
	media_type: z.enum(['local_file', 'streaming_url', 'cloud_url', 'embedded']),
	file_path: z.string().nullable().default(null),
	storage_device_id: z.string().uuid().nullable().default(null),
	file_size_bytes: z.number().int().nonnegative().nullable().default(null),
	file_format: z.string().nullable().default(null),
	url: z.string().url().nullable().default(null),
	platform: z
		.enum(['youtube', 'vimeo', 'google-drive', 'dropbox', 'icloud', 'onedrive', 'other'])
		.nullable()
		.default(null),
	title: z.string().nullable().default(null),
	duration_sec: z.number().int().nonnegative().nullable().default(null),
	thumbnail_url: z.string().nullable().default(null),
	storage_url: z.string().nullable().default(null)
})

export type MediaReference = z.infer<typeof MediaReferenceSchema>

export const StorageDeviceSchema = z.object({
	id: z.string().uuid(),
	name: z.string().min(1),
	device_type: z.enum(['local', 'usb', 'network']),
	mount_path: z.string().nullable().default(null),
	last_seen_at: z.string().datetime().nullable().default(null)
})

export type StorageDevice = z.infer<typeof StorageDeviceSchema>
