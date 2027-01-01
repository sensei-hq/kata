# Kata companion (phone wrapper)

Capacitor shell for the Kata PWA focused on the phone-only jobs:
food/water tracking, watch/health sync, food photos, and (later)
connected-scale weight capture. The app UI is the same PWA build;
`src/bridge.ts` is the only native contract
(`healthSync` / `captureFoodPhoto` / `readScaleWeight`), with web
fallbacks that resolve `unavailable`.

## Setup (native projects are generated, not committed)

```bash
bun install
bunx cap add ios        # needs CocoaPods: `brew install cocoapods`
bunx cap add android    # needs Android Studio SDK
# copy native/KataNativePlugin.swift into ios/App/App/ and register
# in AppDelegate; native/KataNativePlugin.kt into the android app module
bun run sync            # after rebuilding apps/web
bun run open:ios        # or open:android — set signing team first
```

Hosted-first builds: `KATA_PWA_URL=https://kata.sensei-hq.com bun run sync`
loads the deployed PWA instead of the bundled build.

Signing needs an Apple Developer team id (iOS) and a Play signing
key (Android) — see `docs/prd/14-tv-and-companion.md` open decisions.

Design: `docs/prd/14-tv-and-companion.md`.
