import { describe, it, expect } from 'vitest'
import { resolveEntitlements, defaultFreeState } from '../src/entitlements/resolver.ts'
import { FEATURE_REGISTRY } from '../src/entitlements/registry.ts'
import { FEATURE_FLAGS } from '../src/entitlements/flags.ts'
import type { SubscriptionState } from '../src/entitlements/types.ts'

describe('defaultFreeState', () => {
	it('returns free tier state', () => {
		const state = defaultFreeState()
		expect(state.tier).toBe('free')
		expect(state.subscriptionStatus).toBe('none')
		expect(state.activeAddons).toEqual([])
		expect(state.purchasedPowerTools).toEqual([])
	})
})

describe('resolveEntitlements', () => {
	it('free user gets basic entitlements only', () => {
		const ent = resolveEntitlements(defaultFreeState())
		expect(ent.cloudSync).toBe(false)
		expect(ent.advancedAnalytics).toBe(false)
		expect(ent.trainerFeatures).toBe(false)
		expect(ent.formAnalysis).toBe(false)
		// Always free
		expect(ent.sharing).toBe(true)
		expect(ent.catalogAccess).toBe(true)
	})

	it('active pro_user gets cloud sync, analytics, and form analysis', () => {
		const state: SubscriptionState = {
			tier: 'pro_user',
			subscriptionStatus: 'active',
			userCategory: 'individual',
			activeAddons: [],
			purchasedPowerTools: [],
			trainerClientSlots: 0,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: null
		}
		const ent = resolveEntitlements(state)
		expect(ent.cloudSync).toBe(true)
		expect(ent.advancedAnalytics).toBe(true)
		expect(ent.formAnalysis).toBe(true)
		expect(ent.trainerFeatures).toBe(false)
	})

	it('active pro_trainer gets trainer features', () => {
		const state: SubscriptionState = {
			tier: 'pro_trainer',
			subscriptionStatus: 'active',
			userCategory: 'trainer',
			activeAddons: [],
			purchasedPowerTools: [],
			trainerClientSlots: 5,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: null
		}
		const ent = resolveEntitlements(state)
		expect(ent.cloudSync).toBe(true)
		expect(ent.trainerFeatures).toBe(true)
		expect(ent.formAnalysis).toBe(true)
		expect(ent.maxClientSlots).toBe(5)
	})

	it('expired pro reverts to free-like entitlements', () => {
		const state: SubscriptionState = {
			tier: 'pro_user',
			subscriptionStatus: 'expired',
			userCategory: 'individual',
			activeAddons: [],
			purchasedPowerTools: [],
			trainerClientSlots: 0,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: null
		}
		const ent = resolveEntitlements(state)
		expect(ent.cloudSync).toBe(false)
		expect(ent.advancedAnalytics).toBe(false)
	})

	it('power tool purchases persist regardless of subscription', () => {
		const state: SubscriptionState = {
			tier: 'free',
			subscriptionStatus: 'none',
			userCategory: 'individual',
			activeAddons: [],
			purchasedPowerTools: ['content_organizer', 'bulk_import'],
			trainerClientSlots: 0,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: null
		}
		const ent = resolveEntitlements(state)
		expect(ent.contentOrganizer).toBe(true)
		expect(ent.bulkImport).toBe(true)
		expect(ent.calendarBuilderPro).toBe(false)
	})

	it('trainer with scheduling addon gets scheduling', () => {
		const state: SubscriptionState = {
			tier: 'pro_trainer',
			subscriptionStatus: 'active',
			userCategory: 'trainer',
			activeAddons: ['scheduling'],
			purchasedPowerTools: [],
			trainerClientSlots: 10,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: null
		}
		const ent = resolveEntitlements(state)
		expect(ent.clientScheduling).toBe(true)
		expect(ent.invoicing).toBe(false)
		expect(ent.sessionNotes).toBe(false)
	})

	it('expired pro within grace period retains entitlements', () => {
		const recentSync = new Date(Date.now() - 1000 * 60 * 60).toISOString() // 1 hour ago
		const state: SubscriptionState = {
			tier: 'pro_user',
			subscriptionStatus: 'expired',
			userCategory: 'individual',
			activeAddons: [],
			purchasedPowerTools: [],
			trainerClientSlots: 0,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: recentSync
		}
		const ent = resolveEntitlements(state)
		expect(ent.cloudSync).toBe(true)
		expect(ent.offlineGraceActive).toBe(true)
		expect(ent.advancedAnalytics).toBe(true)
	})

	it('expired pro past grace period loses entitlements', () => {
		const oldSync = new Date(Date.now() - 1000 * 60 * 60 * 24 * 90).toISOString() // 90 days ago
		const state: SubscriptionState = {
			tier: 'pro_user',
			subscriptionStatus: 'expired',
			userCategory: 'individual',
			activeAddons: [],
			purchasedPowerTools: [],
			trainerClientSlots: 0,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: oldSync
		}
		const ent = resolveEntitlements(state)
		expect(ent.cloudSync).toBe(false)
		expect(ent.offlineGraceActive).toBe(false)
	})

	it('trainer-covered sync grants cloudSync to free user', () => {
		const state: SubscriptionState = {
			tier: 'free',
			subscriptionStatus: 'none',
			userCategory: 'individual',
			activeAddons: [],
			purchasedPowerTools: [],
			trainerClientSlots: 0,
			trainerCoveredSync: true,
			lastEntitlementSyncAt: null
		}
		const ent = resolveEntitlements(state)
		expect(ent.cloudSync).toBe(true)
		expect(ent.advancedAnalytics).toBe(false)
	})

	it('business pack unlocks all addons', () => {
		const state: SubscriptionState = {
			tier: 'pro_trainer',
			subscriptionStatus: 'active',
			userCategory: 'trainer',
			activeAddons: ['business_pack'],
			purchasedPowerTools: [],
			trainerClientSlots: 10,
			trainerCoveredSync: false,
			lastEntitlementSyncAt: null
		}
		const ent = resolveEntitlements(state)
		expect(ent.clientScheduling).toBe(true)
		expect(ent.invoicing).toBe(true)
		expect(ent.sessionNotes).toBe(true)
	})
})

describe('FEATURE_REGISTRY', () => {
	it('has entries for all gated features', () => {
		expect(FEATURE_REGISTRY).toHaveProperty('cloudSync')
		expect(FEATURE_REGISTRY).toHaveProperty('advancedAnalytics')
		expect(FEATURE_REGISTRY).toHaveProperty('trainerFeatures')
		expect(FEATURE_REGISTRY).toHaveProperty('formAnalysis')
	})

	it('each entry has required fields', () => {
		for (const [, entry] of Object.entries(FEATURE_REGISTRY)) {
			expect(entry).toHaveProperty('displayName')
			expect(entry).toHaveProperty('description')
			expect(entry).toHaveProperty('unlockedBy')
			expect(entry).toHaveProperty('category')
		}
	})
})

describe('FEATURE_FLAGS', () => {
	it('has flags for feature-flagged features', () => {
		expect(FEATURE_FLAGS.formAnalysis).toHaveProperty('enabled')
		expect(FEATURE_FLAGS.trainerFeatures).toHaveProperty('enabled')
		expect(FEATURE_FLAGS.aiCalendarExtraction).toHaveProperty('enabled')
	})
})
