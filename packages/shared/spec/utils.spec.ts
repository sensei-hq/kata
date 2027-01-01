import { describe, it, expect } from 'vitest'
import { generateUUID } from '../src/utils/uuid.ts'
import { nowISO, todayDate, daysBetween, formatDate } from '../src/utils/dates.ts'
import { totalCalories, sumMacros } from '../src/utils/macros.ts'

describe('generateUUID', () => {
	it('returns a string', () => {
		const id = generateUUID()
		expect(typeof id).toBe('string')
	})

	it('returns a valid UUIDv4 format', () => {
		const id = generateUUID()
		expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
	})

	it('generates unique values', () => {
		const ids = new Set(Array.from({ length: 100 }, () => generateUUID()))
		expect(ids.size).toBe(100)
	})
})

describe('nowISO', () => {
	it('returns a valid ISO string', () => {
		const result = nowISO()
		expect(new Date(result).toISOString()).toBe(result)
	})
})

describe('todayDate', () => {
	it('returns YYYY-MM-DD format', () => {
		const result = todayDate()
		expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/)
	})
})

describe('formatDate', () => {
	it('formats a string date to YYYY-MM-DD', () => {
		expect(formatDate('2026-02-20T15:30:00.000Z')).toBe('2026-02-20')
	})

	it('formats a Date object to YYYY-MM-DD', () => {
		expect(formatDate(new Date('2026-01-15T08:00:00Z'))).toBe('2026-01-15')
	})
})

describe('daysBetween', () => {
	it('calculates days between two dates', () => {
		expect(daysBetween('2026-01-01', '2026-01-10')).toBe(9)
	})

	it('returns 0 for same date', () => {
		expect(daysBetween('2026-02-20', '2026-02-20')).toBe(0)
	})
})

describe('totalCalories', () => {
	it('calculates calories from macros', () => {
		// protein: 40*4 = 160, fat: 10*9 = 90, carbs: 50*4 = 200
		expect(totalCalories(40, 10, 50)).toBe(450)
	})
})

describe('sumMacros', () => {
	it('sums multiple macro entries', () => {
		const result = sumMacros([
			{ protein_g: 30, fat_g: 10, carbs_g: 40, calories: 370 },
			{ protein_g: 20, fat_g: 15, carbs_g: 30, calories: 335 }
		])
		expect(result.protein_g).toBe(50)
		expect(result.fat_g).toBe(25)
		expect(result.carbs_g).toBe(70)
		expect(result.calories).toBe(705)
	})

	it('returns zeros for empty array', () => {
		const result = sumMacros([])
		expect(result.protein_g).toBe(0)
		expect(result.calories).toBe(0)
	})
})
