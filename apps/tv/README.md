# Kata TV (Apple TV wrapper)

Native tvOS shell around the Kata PWA: profile gate first (shared
TV), then tabs — native Today preview, the full PWA in a WKWebView,
and Profile. Local media resolves through the home daemon
(`apps/daemon`) via `KataMediaBridge`; YouTube stays external.

## Verify the scaffold

```bash
cd apps/tv && swift build   # compiles the macOS slice of the tvOS sources
```

## Make it a runnable tvOS app

1. Xcode → Create New Project → tvOS App (SwiftUI).
2. Delete the template App/ContentView; add `Sources/KataTVShell`
   to the app target; use `Sources/KataTVApp/main.swift` as the
   `@main` entry (or set the template App body to `KataAppRoot()`).
3. Set the DEVELOPMENT_TEAM signing team (needs the Apple
   Developer Program for device/TestFlight; simulator is free).
4. Run on the Apple TV Simulator, or pair a real Apple TV.

Design: `docs/prd/14-tv-and-companion.md`.
