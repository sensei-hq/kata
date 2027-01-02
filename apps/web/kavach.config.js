export default {
	adapter: "supabase",
	providers: [
		{
			mode: "otp",
			name: "magic",
			label: "Email for Magic Link"
		}
	],
	cachedLogins: false,
	env: {
		url: "PUBLIC_SUPABASE_URL",
		anonKey: "PUBLIC_SUPABASE_ANON_KEY"
	},
	routes: {
		auth: "/auth",
		data: "/api",
		rpc: "/rpc",
		logout: "/logout"
	},
	// Local-first PWA: page shells are public (offline cached entry
	// must open; the client gate DR-40 guards the UX), data routes
	// require any authenticated session. Sentry's matcher cannot
	// express a '/' catch-all (root rule only matches '/' itself —
	// sensei-hq/kavach#74), so page routes are enumerated.
	rules: [
		{ path: "/", public: true },
		{ path: "/active", public: true },
		{ path: "/activity", public: true },
		{ path: "/auth", public: true },
		{ path: "/builder", public: true },
		{ path: "/calendar", public: true },
		{ path: "/configure", public: true },
		{ path: "/daily-108", public: true },
		{ path: "/diet", public: true },
		{ path: "/fit-test", public: true },
		{ path: "/history", public: true },
		{ path: "/library", public: true },
		{ path: "/month", public: true },
		{ path: "/programs", public: true },
		{ path: "/progress", public: true },
		{ path: "/settings", public: true },
		{ path: "/timer", public: true },
		{ path: "/week", public: true },
		{ path: "/api", roles: "*" },
		{ path: "/rpc", roles: "*" }
	],
	logging: {
		level: "info",
		table: "content.audit_logs"
	}
}
