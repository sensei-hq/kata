export function totalCalories(protein: number, fat: number, carbs: number): number {
	return protein * 4 + fat * 9 + carbs * 4
}

export interface MacroSummary {
	protein_g: number
	fat_g: number
	carbs_g: number
	fiber_g: number
	calories: number
}

export function sumMacros(items: MacroSummary[]): MacroSummary {
	return items.reduce(
		(acc, item) => ({
			protein_g: acc.protein_g + item.protein_g,
			fat_g: acc.fat_g + item.fat_g,
			carbs_g: acc.carbs_g + item.carbs_g,
			fiber_g: acc.fiber_g + item.fiber_g,
			calories: acc.calories + item.calories
		}),
		{ protein_g: 0, fat_g: 0, carbs_g: 0, fiber_g: 0, calories: 0 }
	)
}
