export interface FeatureFlag {
	enabled: boolean
	rolloutPercentage?: number
	reason?: string
}

export const FEATURE_FLAGS: Record<string, FeatureFlag> = {
	aiCalendarExtraction: { enabled: true },
	aiProgramCreation: { enabled: true },
	aiMealPhoto: { enabled: true },
	aiClientPrograms: { enabled: true },
	nativeWorkoutTracking: { enabled: true },
	formAnalysis: { enabled: true },
	catalogSubmit: { enabled: true },
	trainerFeatures: { enabled: true },
	clientScheduling: { enabled: true },
	invoicing: { enabled: true },
	sessionNotes: { enabled: true }
}
