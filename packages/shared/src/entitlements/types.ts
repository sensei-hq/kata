export type Tier = 'free' | 'pro_user' | 'pro_trainer'
export type UserCategory = 'individual' | 'trainer'
export type Addon = 'scheduling' | 'invoicing' | 'session_notes' | 'business_pack'
export type PowerTool = 'content_organizer' | 'bulk_import' | 'calendar_builder_pro'

export interface SubscriptionState {
	tier: Tier
	userCategory: UserCategory
	activeAddons: Addon[]
	purchasedPowerTools: PowerTool[]
	trainerClientSlots: number
	trainerCoveredSync: boolean
	subscriptionStatus: 'active' | 'past_due' | 'cancelled' | 'expired' | 'none'
	lastEntitlementSyncAt: string | null
}

export interface UserEntitlements {
	// Storage & sync
	cloudSync: boolean
	crossDeviceSync: boolean
	offlineGraceActive: boolean

	// AI features
	aiCalendarExtraction: boolean
	aiProgramCreation: boolean
	aiMealPhoto: boolean
	aiClientPrograms: boolean

	// Analytics & data
	advancedAnalytics: boolean
	exportReports: boolean

	// Equipment
	equipmentProfile: boolean

	// Device integration
	nativeWorkoutTracking: boolean

	// Form analysis
	formAnalysis: boolean

	// Trainer features
	trainerFeatures: boolean
	clientProgressTracking: boolean
	clientProgramTweaks: boolean
	maxClientSlots: number

	// Trainer add-ons
	clientScheduling: boolean
	invoicing: boolean
	sessionNotes: boolean

	// Power Tools (desktop only)
	contentOrganizer: boolean
	bulkImport: boolean
	calendarBuilderPro: boolean

	// Always free
	sharing: boolean
	catalogAccess: boolean
	catalogSubmit: boolean
}
