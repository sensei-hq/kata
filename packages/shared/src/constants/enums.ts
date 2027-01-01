export const Difficulty = ['beginner', 'intermediate', 'advanced', 'expert'] as const
export type Difficulty = (typeof Difficulty)[number]

export const WorkoutType = [
	'strength',
	'hiit',
	'cardio',
	'yoga',
	'pilates',
	'stretching',
	'mobility',
	'martial_arts',
	'dance',
	'other'
] as const
export type WorkoutType = (typeof WorkoutType)[number]

export const WorkoutKind = ['video', 'routine'] as const
export type WorkoutKind = (typeof WorkoutKind)[number]

export const MuscleGroup = [
	'chest',
	'back',
	'shoulders',
	'biceps',
	'triceps',
	'forearms',
	'core',
	'quads',
	'hamstrings',
	'glutes',
	'calves',
	'full_body',
	'upper_body',
	'lower_body'
] as const
export type MuscleGroup = (typeof MuscleGroup)[number]

export const Intensity = ['low', 'moderate', 'high', 'extreme'] as const
export type Intensity = (typeof Intensity)[number]

export const ExerciseType = [
	'strength',
	'cardio',
	'stretch',
	'plyometric',
	'isometric',
	'other'
] as const
export type ExerciseType = (typeof ExerciseType)[number]

export const RoutineType = ['warmup', 'main', 'cooldown', 'custom'] as const
export type RoutineType = (typeof RoutineType)[number]

export const MediaType = ['local_file', 'streaming_url', 'cloud_url', 'embedded'] as const
export type MediaType = (typeof MediaType)[number]

export const MediaPlatform = [
	'youtube',
	'vimeo',
	'google-drive',
	'dropbox',
	'icloud',
	'onedrive',
	'other'
] as const
export type MediaPlatform = (typeof MediaPlatform)[number]

export const StorageDeviceType = ['local', 'usb', 'network'] as const
export type StorageDeviceType = (typeof StorageDeviceType)[number]

export const CompletionStatus = ['completed', 'partial', 'skipped'] as const
export type CompletionStatus = (typeof CompletionStatus)[number]

export const WeightType = [
	'bodyweight',
	'dumbbell',
	'kettlebell',
	'barbell',
	'cable',
	'machine',
	'band',
	'other'
] as const
export type WeightType = (typeof WeightType)[number]

export const WeightUnit = ['kg', 'lbs'] as const
export type WeightUnit = (typeof WeightUnit)[number]

export const HeightUnit = ['cm', 'ft_in'] as const
export type HeightUnit = (typeof HeightUnit)[number]

export const MeasurementUnit = ['cm', 'inches'] as const
export type MeasurementUnit = (typeof MeasurementUnit)[number]

export const TrackingSource = ['apple_health', 'health_connect', 'manual'] as const
export type TrackingSource = (typeof TrackingSource)[number]

export const ProgramSource = ['commercial', 'user_created', 'catalog'] as const
export type ProgramSource = (typeof ProgramSource)[number]

export const GoalAlignment = ['cutting', 'bulking', 'maintenance', 'recomp'] as const
export type GoalAlignment = (typeof GoalAlignment)[number]

export const SupplementType = [
	'vitamin',
	'mineral',
	'protein',
	'amino_acid',
	'pre_workout',
	'fat_burner',
	'other'
] as const
export type SupplementType = (typeof SupplementType)[number]

export const SupplementFrequency = [
	'daily',
	'twice_daily',
	'pre_workout',
	'post_workout',
	'as_needed'
] as const
export type SupplementFrequency = (typeof SupplementFrequency)[number]

export const PoseType = ['front', 'side', 'back'] as const
export type PoseType = (typeof PoseType)[number]

export const BodyMeasurementSource = [
	'manual',
	'smart_scale',
	'apple_health',
	'google_fit'
] as const
export type BodyMeasurementSource = (typeof BodyMeasurementSource)[number]

export const SleepSource = ['apple_health', 'google_fit', 'manual'] as const
export type SleepSource = (typeof SleepSource)[number]

export const MeditationSessionType = [
	'timed',
	'guided',
	'breathing',
	'body_scan',
	'walking'
] as const
export type MeditationSessionType = (typeof MeditationSessionType)[number]

export const MeditationTechnique = [
	'box_breathing',
	'478_breathing',
	'wim_hof',
	'nadi_shodhana',
	'custom',
	'free_form',
	'guided_audio'
] as const
export type MeditationTechnique = (typeof MeditationTechnique)[number]

export const MeditationContext = [
	'morning',
	'pre_workout',
	'post_workout',
	'evening',
	'sleep_prep',
	'other'
] as const
export type MeditationContext = (typeof MeditationContext)[number]

export const AmbientSound = [
	'rain',
	'ocean',
	'white_noise',
	'forest',
	'silence',
	'other'
] as const
export type AmbientSound = (typeof AmbientSound)[number]

export const Gender = ['male', 'female', 'other', 'prefer_not_to_say'] as const
export type Gender = (typeof Gender)[number]

export const AgeRange = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'] as const
export type AgeRange = (typeof AgeRange)[number]

export const DayOfWeek = [1, 2, 3, 4, 5, 6, 7] as const
export type DayOfWeek = (typeof DayOfWeek)[number]
