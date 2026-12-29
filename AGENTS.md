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

Smart Grocery, Fridge & Meal Planning web app with **Gemini AI** (`gemini-3.5-flash-lite`) meal recommendations, post-processing verification, and deterministic rule-based fallback.

## Tech Stack

- **Runtime / Package Manager:** Bun (`bun install`, `bun run`, `bun test`)
- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (`strict: true`)
- **UI:** Tailwind CSS v4 (design tokens in `src/app/globals.css`), shadcn/ui (`style: "base-nova"` in `components.json`) backed by `@base-ui/react`, Lucide Icons, Recharts 3
- **Database:** PostgreSQL 16 (Docker Compose) + Drizzle ORM (`src/db/schema.ts`, 3NF)
- **Validation:** Zod v4
- **AI:** `@google/genai` v3 behind `MealRecommendationFacade` (`src/services/ai/`)

## Commands

```bash
# Database (requires Docker Desktop)
docker compose up -d
bun run db:push          # push src/db/schema.ts to PostgreSQL
bun run db:seed          # idempotent seed (owner/member/admin + catalog + recipes)

# Development & verification
bun run dev              # Next.js dev server (http://localhost:3000)
bun run typecheck        # tsc --noEmit
bun test                 # unit (tests/core.test.ts) + live DB/AI E2E (tests/integration.test.ts)
bun run build            # production build (Turbopack)
```

> Run `bun run typecheck && bun test` after logic/API/schema changes. Run `bun run build` after UI, config, or routing changes.

## Project Map (Progressive Disclosure)

- `src/app/(auth)/*` — Public `/login`, `/register`
- `src/app/(app)/*` — Authenticated screens (`/dashboard`, `/shopping`, `/fridge`, `/recipes`, `/meal-plan`, `/ai-suggest`, `/reports`, `/family`, `/settings`, `/admin`)
- `src/app/api/**` — Thin REST Route Handlers (auth/RBAC guard → Zod validate → Service call → `jsonOk` / `handleApiError`)
- `src/components/ui/*` — Base UI wrappers (`button.tsx`, `dialog.tsx`, `primitives.tsx`)
- `src/components/layout/*` — `AppShell` and `NotificationBell`
- `src/modules/<domain>/service.ts` — Business logic & DB transactions (`shopping`, `fridge`, `meal-plan`)
- `src/services/ai/*` — `MealRecommendationFacade`, `RecommendationPostProcessor`, `prompt-builder.ts`, `strategies/gemini.strategy.ts`, `strategies/rule-based.strategy.ts`
- `src/lib/*` — `auth.ts` (HTTP-only signed cookie + RBAC), `env.ts`, `errors.ts`, `units.ts`, `utils.ts`
- `src/db/*` — `schema.ts` (single source of truth), `index.ts`, `seed.ts`
- `docs/D1`–`docs/D6` — SRS, architecture/ERD/API design, test report, user guide, and AI Feature Report (read on demand; do not duplicate here)

## Architectural & Domain Invariants

- **Layered boundaries:** Route Handlers must stay thin. Put business rules and multi-table mutations in `src/modules/*/service.ts` wrapped in `db.transaction(...)`.
- **Household isolation & RBAC:** Always derive `userId`, `role`, and `householdId` from `requireAuth()`, `requireHousehold()`, or `requireAdmin()` in `src/lib/auth.ts`. Never trust client-supplied `householdId` or `userId`.
- **Inventory integrity:** Keep `fridge_items.quantity >= 0`. Log stock changes (`purchase`, `consume`, `waste`, `adjust`) in `inventory_transactions`. Use `UnitConverter` (`src/lib/units.ts`) for `kg <-> g` and `l <-> ml` conversions; reject incompatible dimensions.
- **AI safety contract:** Never call `@google/genai` directly from UI or Route Handlers. Always go through `MealRecommendationFacade`, which enforces:
  1. SHA-256 context caching (`ai_recommendation_cache`)
  2. Zod schema validation of LLM output
  3. Real PostgreSQL inventory matching (prevents hallucinated stock)
  4. Hard allergy filtering (never bypass)
  5. Automatic fallback to `RuleBasedFallbackStrategy` on any error/timeout/quota issue
  6. Logging (`ai_call_logs`) without sending PII (no email/full name in prompts)
- **Human-in-the-loop:** AI suggestions must never mutate fridge stock, meal plans, or shopping lists without explicit user confirmation.

## UI & Coding Conventions

- Use `@base-ui/react` primitives via `src/components/ui/*` and semantic Tailwind v4 tokens (`bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`, etc.).
- Do **not** use `window.alert`, `window.confirm`, or `window.prompt`; use Base UI `Dialog`.
- Keep all user-facing UI text and API error messages in **Vietnamese**.
- Validate every API request body with Zod and return unified responses via `jsonOk` / `handleApiError` (`src/lib/errors.ts`).
- Prefer small, focused edits; do not add dependencies or refactor unrelated code unless requested.

## Security & Git Rules

- **Never** read out, print, log, or commit `.env` or API keys (`GEMINI_API_KEY`, `AUTH_SECRET`, `DATABASE_URL`). Only update `.env.example` with placeholder values.
- Use **Conventional Commits** (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`, `test(...)`).
- Do **not** remove the `nextjs-agent-rules` or `nextjs-agent-upgrade` blocks at the top of this file.
