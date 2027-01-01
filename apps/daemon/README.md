# Kata daemon (local media server, stub)

Scans the home fitness folder and inventories media for the TV and
companion shells. Catalog stays metadata-only: the daemon joins
scanned files to the public catalog by normalized title/slug and
serves bytes only on the home LAN.

## Run the scanner (T1)

```bash
bun run scan -- ~/Fitness --out catalog.local.json   # counts reported, media stays local
bun run scan -- ~/Fitness --probe 5                  # + yt-dlp title/duration for first 5 files
```

## Next (T2)

HTTP serve mode: `GET /health`, `GET /catalog.json`,
`GET /media/<relpath>` (jailed to the scan root), Bonjour
discovery as `_kata._tcp` so the Apple TV finds it automatically.

Design: `docs/prd/14-tv-and-companion.md`.
