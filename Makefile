## Kata — root build coordinator
##
## Layout:
##   crates/         — Rust workspace
##     kata-core     — wire contract (StateEvent/TaskEvent, daemon discovery)
##     media-scan    — filesystem discovery + watch + classification
##     kata-db       — SQLite repos + Supabase sync + dbd schema deploy
##     kata-server   — Axum library + `katad` daemon bin
##     kata-cli      — thin HTTP client for the daemon (`kata` bin)
##   apps/           — Tauri + SvelteKit desktop, web portal, TV
##   packages/       — Bun workspace (shared Zod schemas, entitlements)
##   database/       — dbd schema (design.yaml + ddl/)
##
## Schema source of truth lives in database/ as PostgreSQL DDL. It is applied to
## Supabase (dbd apply) and emitted to SQLite for the local app
## (dbd emit --dialect sqlite).

SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help build release test lint fmt update clean \
        web-dev web-check web-test web-build web-e2e \
        db-inspect db-apply db-combine db-emit-sqlite db-dbml db-reset

# ── Help ──────────────────────────────────────────────────────────────────────

help:
	@echo "Kata — make targets:"
	@echo "  build           cargo build --workspace"
	@echo "  test            Rust tests + Bun package tests"
	@echo "  db-inspect      validate database/ schema (dbd)"
	@echo "  db-apply        apply schema to \$DATABASE_URL (cloud)"
	@echo "  db-emit-sqlite  emit SQLite schema for the local app"
	@echo "  db-combine      merge all DDL into one script"
	@echo "  db-dbml         generate DBML from the schema"
	@echo "  lint / fmt      clippy + cargo fmt"
	@echo "  update          cargo update + bun update"
	@echo "  clean           cargo clean + remove build output"
	@echo "  web-dev         PWA dev server (apps/web, :5173)"
	@echo "  web-check       svelte-check (apps/web)"
	@echo "  web-test        unit tests (apps/web)"
	@echo "  web-build       production build (apps/web)"
	@echo "  web-e2e         Playwright screen verification (apps/web)"

# ── Build ─────────────────────────────────────────────────────────────────────

build:
	cargo build --workspace

release:
	cargo build --release --workspace

# ── Test ──────────────────────────────────────────────────────────────────────

test:
	cargo test --workspace
	@if command -v bun >/dev/null 2>&1; then bun run --filter '*' test || true; fi

# ── Web PWA (Bun workspace apps/*; sensei-style app-* naming) ────────────────

web-dev:
	bun --filter @kata/web dev

web-check:
	bun --filter @kata/web check

web-test:
	bun --filter @kata/web test

web-build:
	bun --filter @kata/web build

web-e2e:
	bun --filter @kata/web e2e

# ── Lint / format ─────────────────────────────────────────────────────────────

lint:
	cargo clippy --workspace -- -D warnings

fmt:
	cargo fmt --all
	@if command -v bun >/dev/null 2>&1; then bun run format || true; fi

# ── Update / clean ────────────────────────────────────────────────────────────

update:
	cargo update
	@if command -v bun >/dev/null 2>&1; then bun update || true; fi

# target/ may be a symlink to a separate build volume. Plain `cargo clean` deletes
# the link, leaving the folder it names full and sending the next build back to the
# main disk, so clean that folder instead, then put it back empty (cargo removes it,
# and a build through a dangling link fails). A linked folder cargo never built
# into has no CACHEDIR.TAG: nothing to clean, and cargo refuses it.
clean:
	@d=$$(readlink target 2>/dev/null); \
	 if [ -n "$$d" ] && [ ! -f "$$d/CACHEDIR.TAG" ]; then :; \
	 else cargo clean $${d:+--target-dir "$$d"} && { [ -z "$$d" ] || mkdir -p "$$d"; }; fi
	rm -rf apps/*/.svelte-kit apps/*/build

# ── Database (dbd) ────────────────────────────────────────────────────────────

db-inspect:
	cd database && dbd inspect

db-apply:
	cd database && dbd apply

db-combine:
	cd database && dbd combine

db-emit-sqlite:
	cd database && dbd emit --dialect sqlite -f ../crates/kata-db/sqlite.sql

db-dbml:
	cd database && dbd dbml

db-reset:
	cd database && dbd reset
