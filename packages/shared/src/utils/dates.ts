export function nowISO(): string {
	return new Date().toISOString()
}

export function todayDate(): string {
	return new Date().toISOString().slice(0, 10)
}

export function formatDate(date: string | Date): string {
	const d = typeof date === 'string' ? new Date(date) : date
	return d.toISOString().slice(0, 10)
}

export function daysBetween(a: string | Date, b: string | Date): number {
	const da = typeof a === 'string' ? new Date(a) : a
	const db = typeof b === 'string' ? new Date(b) : b
	return Math.round((db.getTime() - da.getTime()) / (1000 * 60 * 60 * 24))
}
