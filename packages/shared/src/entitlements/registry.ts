export interface FeatureInfo {
	displayName: string
	description: string
	unlockedBy: string
	upgradeUrl: string
	upgradeLabel: string
	category: 'sync' | 'ai' | 'analytics' | 'trainer' | 'addon' | 'power_tool'
}

export const FEATURE_REGISTRY: Record<string, FeatureInfo> = {
	cloudSync: {
		displayName: 'Cloud Sync',
		description: 'Back up your data and access it from any device.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'sync'
	},
	crossDeviceSync: {
		displayName: 'Cross-Device Sync',
		description: 'Real-time sync across all your devices.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'sync'
	},
	aiCalendarExtraction: {
		displayName: 'AI Calendar Import',
		description: 'Parse PDF or image calendars into structured workout schedules.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'ai'
	},
	aiProgramCreation: {
		displayName: 'AI Program Creator',
		description:
			'Generate personalized programs based on your goals, equipment, and history.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'ai'
	},
	aiMealPhoto: {
		displayName: 'AI Meal Photo',
		description:
			'Take a photo of your meal and AI identifies ingredients and estimates macros.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'ai'
	},
	formAnalysis: {
		displayName: 'Form Analysis',
		description:
			'AI-powered form analysis from workout recordings. Get correction suggestions and track improvement over time.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'ai'
	},
	nativeWorkoutTracking: {
		displayName: 'Native Workout Tracking',
		description:
			'Auto-start workout on Apple Health / Google Fit. Connected wearables track heart rate, calories, and more.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'sync'
	},
	advancedAnalytics: {
		displayName: 'Advanced Analytics',
		description: 'Trends, periodization analysis, and progress predictions.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'analytics'
	},
	equipmentProfile: {
		displayName: 'Equipment & Gym Profile',
		description:
			'Catalog your equipment by location. Filter workouts to what you can do.',
		unlockedBy: 'Pro User',
		upgradeUrl: '/upgrade/pro-user',
		upgradeLabel: 'Upgrade to Pro',
		category: 'analytics'
	},
	trainerFeatures: {
		displayName: 'Trainer Tools',
		description: 'Manage clients, share programs, and track progress.',
		unlockedBy: 'Pro Trainer',
		upgradeUrl: '/upgrade/pro-trainer',
		upgradeLabel: 'Upgrade to Pro Trainer',
		category: 'trainer'
	},
	clientScheduling: {
		displayName: 'Client Scheduling',
		description: 'Manage session calendars for each client.',
		unlockedBy: 'Scheduling Add-on or Business Pack',
		upgradeUrl: '/upgrade/addons',
		upgradeLabel: 'Add Scheduling',
		category: 'addon'
	},
	invoicing: {
		displayName: 'Invoicing & Payments',
		description: 'Create invoices and track payment schedules.',
		unlockedBy: 'Invoicing Add-on or Business Pack',
		upgradeUrl: '/upgrade/addons',
		upgradeLabel: 'Add Invoicing',
		category: 'addon'
	},
	sessionNotes: {
		displayName: 'Session Notes',
		description: 'Per-session notes and media for each client.',
		unlockedBy: 'Session Notes Add-on or Business Pack',
		upgradeUrl: '/upgrade/addons',
		upgradeLabel: 'Add Session Notes',
		category: 'addon'
	},
	contentOrganizer: {
		displayName: 'Content Organizer',
		description: 'Consolidate files, create portable copies for USB/TV.',
		unlockedBy: 'One-time purchase ($10)',
		upgradeUrl: '/store/content-organizer',
		upgradeLabel: 'Buy Content Organizer',
		category: 'power_tool'
	},
	bulkImport: {
		displayName: 'Bulk Import Pack',
		description: 'Batch import from folder trees with smart filename parsing.',
		unlockedBy: 'One-time purchase ($10)',
		upgradeUrl: '/store/bulk-import',
		upgradeLabel: 'Buy Bulk Import',
		category: 'power_tool'
	},
	calendarBuilderPro: {
		displayName: 'Calendar Builder Pro',
		description: 'Visual drag-and-drop calendar builder with templates.',
		unlockedBy: 'One-time purchase ($10)',
		upgradeUrl: '/store/calendar-builder-pro',
		upgradeLabel: 'Buy Calendar Builder Pro',
		category: 'power_tool'
	}
}
