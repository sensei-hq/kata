import { describe, it, expect } from 'vitest'
import {
	ProgramSchema,
	WorkoutSchema,
	ExerciseSchema,
	RoutineSchema,
	RoutineExerciseSchema,
	CalendarSchema,
	CalendarEntrySchema,
	MediaReferenceSchema,
	StorageDeviceSchema,
	WorkoutLogSchema,
	WorkoutLogSetSchema,
	MealLogSchema,
	RecipeSchema,
	NutritionTargetSchema,
	BodyMeasurementSchema,
	ProgressPhotoSchema,
	DeviationLogSchema,
	SupplementSchema,
	SupplementLogSchema,
	SleepLogSchema,
	MeditationSessionSchema,
	BreathingPatternSchema,
	UserProfileLocalSchema
} from '../src/schema/index.ts'

const now = new Date().toISOString()
const uuid = () => crypto.randomUUID()
const uid = uuid()
const syncBase = () => ({
	id: uuid(),
	user_id: uid,
	created_at: now,
	updated_at: now,
	sync_version: 0,
	is_deleted: false
})

describe('ProgramSchema', () => {
	it('parses a valid program', () => {
		const result = ProgramSchema.safeParse({
			...syncBase(),
			name: 'P90X',
			description: '90-day extreme home fitness',
			duration_days: 90,
			difficulty: 'advanced',
			source: 'commercial',
			tags: ['hiit', 'strength']
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('requires name', () => {
		const result = ProgramSchema.safeParse({ ...syncBase() })
		expect(result.success).toBe(false)
	})

	it('allows minimal fields', () => {
		const result = ProgramSchema.safeParse({
			...syncBase(),
			name: 'Quick Program'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('WorkoutSchema', () => {
	it('parses a full video workout', () => {
		const result = WorkoutSchema.safeParse({
			...syncBase(),
			name: 'Chest & Back',
			workout_type: 'strength',
			muscle_groups: ['chest', 'back'],
			intensity: 'high',
			kind: 'video',
			duration_minutes: 60
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses a routine workout', () => {
		const result = WorkoutSchema.safeParse({
			...syncBase(),
			name: 'Push Day',
			kind: 'routine'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('ExerciseSchema', () => {
	it('parses a strength exercise', () => {
		const result = ExerciseSchema.safeParse({
			...syncBase(),
			name: 'Barbell Squat',
			exercise_type: 'strength',
			muscle_groups: ['quadriceps', 'glutes'],
			default_sets: 4,
			default_reps: 8,
			default_rest_sec: 90
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.default_sets).toBe(4)
		}
	})
})

describe('RoutineSchema + RoutineExerciseSchema', () => {
	it('parses a routine', () => {
		const result = RoutineSchema.safeParse({
			...syncBase(),
			name: 'Upper Body Warmup',
			routine_type: 'warmup',
			estimated_duration_min: 10
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses a routine exercise with overrides', () => {
		const result = RoutineExerciseSchema.safeParse({
			id: uuid(),
			routine_id: uuid(),
			exercise_id: uuid(),
			sort_order: 1,
			sets_override: 3,
			reps_override: 12,
			notes: 'Go slow on eccentric'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('CalendarSchema + CalendarEntrySchema', () => {
	it('parses a calendar', () => {
		const result = CalendarSchema.safeParse({
			...syncBase(),
			program_id: uuid(),
			name: 'Classic',
			duration_weeks: 13,
			days_per_week: 6
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses a calendar entry', () => {
		const result = CalendarEntrySchema.safeParse({
			id: uuid(),
			calendar_id: uuid(),
			week_number: 1,
			day_of_week: 1,
			session_number: 1,
			workout_id: uuid()
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('MediaReferenceSchema', () => {
	it('parses a local file reference', () => {
		const result = MediaReferenceSchema.safeParse({
			...syncBase(),
			media_type: 'local_file',
			file_path: '/videos/workout.mp4',
			file_format: 'mp4',
			duration_sec: 3600
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses a YouTube reference', () => {
		const result = MediaReferenceSchema.safeParse({
			...syncBase(),
			media_type: 'streaming_url',
			url: 'https://youtube.com/watch?v=abc',
			platform: 'youtube',
			title: 'Full Body HIIT',
			duration_sec: 1800
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('StorageDeviceSchema', () => {
	it('parses a storage device', () => {
		const result = StorageDeviceSchema.safeParse({
			id: uuid(),
			name: 'Main Laptop',
			device_type: 'local',
			mount_path: '/'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('WorkoutLogSchema + WorkoutLogSetSchema', () => {
	it('parses a completed workout log', () => {
		const result = WorkoutLogSchema.safeParse({
			...syncBase(),
			workout_id: uuid(),
			logged_at: now,
			completion_status: 'completed',
			duration_minutes: 55,
			energy_level: 4
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses an ad-hoc workout log', () => {
		const result = WorkoutLogSchema.safeParse({
			...syncBase(),
			logged_at: now,
			ad_hoc_name: 'Morning run',
			completion_status: 'completed',
			duration_minutes: 30
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses a workout log set', () => {
		const result = WorkoutLogSetSchema.safeParse({
			id: uuid(),
			workout_log_id: uuid(),
			exercise_id: uuid(),
			set_number: 1,
			reps: 10,
			weight: 135,
			weight_unit: 'lbs',
			weight_type: 'barbell'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('MealLogSchema', () => {
	it('parses a meal log', () => {
		const result = MealLogSchema.safeParse({
			...syncBase(),
			logged_date: '2026-02-20',
			meal_number: 1,
			name: 'Breakfast',
			protein_g: 35,
			fat_g: 15,
			carbs_g: 45,
			calories: 455
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('RecipeSchema', () => {
	it('parses a recipe', () => {
		const result = RecipeSchema.safeParse({
			...syncBase(),
			name: 'Chicken Stir Fry',
			ingredients: [{ name: 'chicken breast', quantity: 200, unit: 'g' }],
			protein_per_serving: 40,
			fat_per_serving: 10,
			carbs_per_serving: 25,
			calories_per_serving: 350,
			servings: 2,
			prep_time_minutes: 20
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('NutritionTargetSchema', () => {
	it('parses a nutrition target', () => {
		const result = NutritionTargetSchema.safeParse({
			...syncBase(),
			target_type: 'cutting',
			protein_g: 180,
			fat_g: 60,
			carbs_g: 200,
			calories: 2060,
			start_date: '2026-01-01'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('BodyMeasurementSchema', () => {
	it('parses body measurements', () => {
		const result = BodyMeasurementSchema.safeParse({
			...syncBase(),
			measured_date: '2026-02-20',
			weight: 82.5,
			weight_unit: 'kg',
			body_fat_pct: 15.2,
			waist_cm: 84,
			source: 'smart_scale'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('ProgressPhotoSchema', () => {
	it('parses a progress photo', () => {
		const result = ProgressPhotoSchema.safeParse({
			...syncBase(),
			photo_date: '2026-02-20',
			photo_url: '/photos/front-2026-02-20.jpg',
			pose_type: 'front'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('DeviationLogSchema', () => {
	it('parses a deviation log', () => {
		const result = DeviationLogSchema.safeParse({
			...syncBase(),
			logged_date: '2026-02-20',
			description: 'Pizza night',
			caloric_impact: 800
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('SupplementSchema + SupplementLogSchema', () => {
	it('parses a supplement', () => {
		const result = SupplementSchema.safeParse({
			...syncBase(),
			name: 'Creatine Monohydrate',
			supplement_type: 'amino_acid',
			default_dose: '5g',
			frequency: 'daily'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses a supplement log', () => {
		const result = SupplementLogSchema.safeParse({
			...syncBase(),
			supplement_id: uuid(),
			logged_date: '2026-02-20',
			logged_time: '08:00',
			dose: '5g'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('SleepLogSchema', () => {
	it('parses a sleep log', () => {
		const result = SleepLogSchema.safeParse({
			...syncBase(),
			sleep_date: '2026-02-19',
			total_duration_min: 450,
			time_in_bed_min: 480,
			sleep_score: 82,
			source: 'apple_health'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('MeditationSessionSchema + BreathingPatternSchema', () => {
	it('parses a meditation session', () => {
		const result = MeditationSessionSchema.safeParse({
			...syncBase(),
			logged_at: now,
			session_type: 'breathing',
			technique: 'box_breathing',
			duration_minutes: 10,
			mood_before: 2,
			mood_after: 4,
			focus_quality: 3,
			context: 'morning'
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('parses a breathing pattern', () => {
		const result = BreathingPatternSchema.safeParse({
			...syncBase(),
			name: 'My Relaxation Pattern',
			inhale_sec: 4,
			hold_in_sec: 4,
			exhale_sec: 6,
			hold_out_sec: 2,
			rounds: 10
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})

describe('UserProfileLocalSchema', () => {
	it('parses a user profile', () => {
		const result = UserProfileLocalSchema.safeParse({
			id: uuid(),
			display_name: 'Jerry',
			height_cm: 178,
			weight_kg: 82,
			height_unit: 'cm',
			weight_unit: 'kg',
			measurement_unit: 'cm',
			created_at: now,
			updated_at: now
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})

	it('allows minimal profile', () => {
		const result = UserProfileLocalSchema.safeParse({
			id: uuid(),
			created_at: now,
			updated_at: now
		})
		if (!result.success) console.error(result.error.issues)
		expect(result.success).toBe(true)
	})
})
