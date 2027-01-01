import type { Addon, SubscriptionState, UserEntitlements } from './types.ts'
import { GRACE_PERIOD_DAYS } from '../constants/limits.ts'

export function resolveEntitlements(state: SubscriptionState): UserEntitlements {
	const isPro = state.tier === 'pro_user' || state.tier === 'pro_trainer'
	const isTrainer = state.tier === 'pro_trainer'
	const hasActiveSubscription =
		state.subscriptionStatus === 'active' || state.subscriptionStatus === 'past_due'

	const hasCoveredSync = state.trainerCoveredSync && state.tier === 'free'

	const graceDeadline = state.lastEntitlementSyncAt
		? new Date(
				new Date(state.lastEntitlementSyncAt).getTime() +
					GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000
			)
		: null
	const withinGrace = graceDeadline ? new Date() < graceDeadline : false

	const proActive = (isPro && hasActiveSubscription) || (isPro && withinGrace)

	const hasAddon = (addon: string) =>
		state.activeAddons.includes(addon as Addon) ||
		state.activeAddons.includes('business_pack' as Addon)

	const hasPowerTool = (tool: string) =>
		state.purchasedPowerTools.includes(tool as (typeof state.purchasedPowerTools)[number])

	return {
		cloudSync: proActive || hasCoveredSync,
		crossDeviceSync: proActive,
		offlineGraceActive: isPro && !hasActiveSubscription && withinGrace,

		aiCalendarExtraction: proActive,
		aiProgramCreation: proActive,
		aiMealPhoto: proActive,
		aiClientPrograms: proActive && isTrainer,

		advancedAnalytics: proActive,
		exportReports: proActive,

		equipmentProfile: proActive,

		nativeWorkoutTracking: proActive,

		formAnalysis: proActive,

		trainerFeatures: proActive && isTrainer,
		clientProgressTracking: proActive && isTrainer,
		clientProgramTweaks: proActive && isTrainer,
		maxClientSlots: isTrainer ? state.trainerClientSlots : 0,

		clientScheduling: proActive && isTrainer && hasAddon('scheduling'),
		invoicing: proActive && isTrainer && hasAddon('invoicing'),
		sessionNotes: proActive && isTrainer && hasAddon('session_notes'),

		contentOrganizer: hasPowerTool('content_organizer'),
		bulkImport: hasPowerTool('bulk_import'),
		calendarBuilderPro: hasPowerTool('calendar_builder_pro'),

		sharing: true,
		catalogAccess: true,
		catalogSubmit: true
	}
}

export function defaultFreeState(): SubscriptionState {
	return {
		tier: 'free',
		userCategory: 'individual',
		activeAddons: [],
		purchasedPowerTools: [],
		trainerClientSlots: 0,
		trainerCoveredSync: false,
		subscriptionStatus: 'none',
		lastEntitlementSyncAt: null
	}
}
