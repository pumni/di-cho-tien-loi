<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Đi Chợ Tiện Lợi — Agent Guide

Non-inferable rules, commands, and invariants for this repo. Dependencies and config live in `package.json`, `tsconfig.json`, and `components.json` — read them directly instead of duplicating them here.

## Commands

```bash
# Database (requires Docker Desktop running)
docker compose up -d
bun run db:push                  # push src/db/schema.ts to PostgreSQL
bun run db:seed                  # idempotent seed (owner/member/admin + catalog + recipes)

# Dev & verification
bun run dev                      # http://localhost:3000 (Next.js 16 Turbopack)
bun run typecheck                # tsc --noEmit (TypeScript 7)
bun run lint                     # biome check . (Biome 2)
bun run check                    # typecheck && lint
bun run test                     # unit tests only (no PostgreSQL or API key needed)
bun run test:unit                # unit tests only (no PostgreSQL or API key needed)
bun run test:integration         # PostgreSQL integration tests; requires TEST_DATABASE_URL
bun run test:integration -- -t "Flow 3" # run one named integration flow
bun run test:all                 # unit + PostgreSQL integration tests
bun x --bun playwright install chromium # install the browser for E2E once
bun run test:e2e                 # one Chromium browser journey; requires seeded TEST_DATABASE_URL
bun run db:test:push             # push schema to the explicitly selected test database
bun run db:test:seed             # seed the explicitly selected test database
bun run build                    # production build (run after UI, config, or routing changes)
```

> Run `bun run check && bun run test:unit` after logic/API changes. Run database-backed integration and E2E checks only after setting `TEST_DATABASE_URL` to a dedicated test database; the runner rejects database names without a `test` component and maps that URL to `DATABASE_URL` for its child process. `test:e2e` expects the test schema and seed data to exist, then starts Next.js on port 3100. CI may set `TEST_DATABASE_AUTO_APPROVE_SCHEMA=true` only for its fresh disposable PostgreSQL service. Do not rely on `AGENTS.md` alone for hard enforcement — pair critical checks with tests and `.gitignore`.

## Test Authoring Rules

- Before adding a test, identify the behavior or regression to protect and inspect the closest existing tests. Update an existing case when it already owns that behavior; add a new case only for a distinct observable outcome.
- For bug fixes, add or update a regression assertion and show that it fails before the fix when practical. Do not weaken, skip, or delete a failing assertion just to get a green run.
- Use the smallest layer that proves the contract: unit tests for pure logic, PostgreSQL integration tests for service transactions and persistence, route tests for HTTP/auth/validation contracts, and browser E2E only for critical user journeys or framework behavior that lower layers cannot prove.
- Assert public results and persisted state. Avoid tests tied to private helpers, internal call sequences, broad snapshots, or mocks of the code under test.
- Keep tests deterministic and independent. Mock external AI/network services, control time and randomness when relevant, create data per test, and clean it up even when assertions fail. Do not make the default suite depend on live providers.
- Do not add tests for documentation, formatting, or type-only changes. Do not add redundant cases to reach a test-count or coverage percentage target.
- Keep related cases together by domain responsibility. Do not append unrelated suites to a catch-all file or create a new file for each individual case.
- In the completion summary, report the exact commands run, pass/fail results, and whether database-backed tests actually ran.

## Canonical Patterns

Follow these reference files instead of inventing new structures:

- **API Route Handler:** `src/app/api/fridge/[id]/consume/route.ts` — auth/RBAC guard → Zod validate → service call → `jsonOk` / `handleApiError` (`src/lib/errors.ts`).
- **Domain Service & Transaction:** `src/modules/shopping/service.ts` — business logic and multi-table mutations wrapped in `db.transaction(...)`.
- **UI Primitives & Dialogs:** `src/components/ui/button.tsx`, `src/components/ui/dialog.tsx` — shadcn/ui `base-nova` uses **`@base-ui/react`** (not Radix) with Tailwind v4 semantic tokens from `src/app/globals.css`.
- **AI Integration:** `src/services/ai/facade.ts` — `MealRecommendationFacade` coordinating caching, Zod validation, inventory matching, allergy filtering, and fallback.

## Boundaries

- **Always:**
  - Derive `userId`, `role`, and `householdId` from `requireAuth()`, `requireHousehold()`, or `requireAdmin()` in `src/lib/auth.ts` — ensures household isolation and prevents spoofing.
  - Validate every API request body with Zod and keep all user-facing UI text and API error messages in **Vietnamese**.
  - Use `UnitConverter` (`src/lib/units.ts`) for `kg <-> g` and `l <-> ml` conversions and reject incompatible dimensions.
  - Use Conventional Commits (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`, `test(...)`).
- **Ask First:**
  - Before adding new dependencies, changing `src/db/schema.ts` in breaking ways, or refactoring unrelated modules.
- **Never:**
  - Call `@google/genai` directly from UI or Route Handlers — bypasses caching, schema validation, allergy filtering, and fallback.
  - Use `window.alert`, `window.confirm`, or `window.prompt` — breaks styling and accessibility; use Base UI `Dialog`.
  - Read out, print, log, or commit `.env` or secret values (`GEMINI_API_KEY`, `AUTH_SECRET`, `DATABASE_URL`). Only edit `.env.example` with placeholders.
  - Remove the `nextjs-agent-rules` or `nextjs-agent-upgrade` blocks above — `next dev` re-generates them and creates noisy diffs.

## Domain & AI Invariants

- **Inventory integrity:** Keep `fridge_items.quantity >= 0`. Every stock change (`purchase`, `consume`, `waste`, `adjust`) must append an `inventory_transactions` row.
- **AI safety contract** (enforced inside `MealRecommendationFacade`):
  1. SHA-256 context cache (`ai_recommendation_cache`)
  2. Zod validation of LLM JSON output
  3. Match ingredients against real PostgreSQL fridge rows (prevents hallucinated stock)
  4. Hard allergy filter (never bypass)
  5. Automatic fallback to `RuleBasedFallbackStrategy` on error, timeout, or quota failure
  6. Log calls in `ai_call_logs` without sending PII (no email or full name in prompts)
- **Human-in-the-loop:** AI suggestions must never mutate fridge stock, meal plans, or shopping lists without explicit user confirmation.

## References (Read on Demand)

- `docs/D1`–`docs/D2` — SRS, use cases, backlog, Layered architecture, 3NF ERD, API spec
- `docs/D4`–`docs/D6` — test plan/results, user guide, and AI Feature Report (`gemini-3.5-flash-lite`)
