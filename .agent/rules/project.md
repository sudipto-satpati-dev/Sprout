# Project Rules for the AI Coding Agent

Save this file as `.agent/rules/project.md` (and optionally copy to `GEMINI.md` at the repo root).

## Source of truth

- Specs live in `/docs`. Read `01_PRD.md`, `03_ARCHITECTURE.md`, `04_DATABASE_SCHEMA.md`, and `05_AI_AND_FOOD_ENGINE.md` before changing related code.
- If the spec and the code disagree, **stop and ask** instead of guessing. If you make a decision the spec does not cover, record it in `docs/DECISIONS.md` with a date and a reason.

## Workflow

1. Work on **one phase at a time** from `06_DEVELOPMENT_PLAN.md`. Do not build features from later phases.
2. Before coding, list the files you plan to create or change.
3. After coding, run `pnpm lint`, `pnpm typecheck`, and `pnpm test`. Fix failures before reporting done.
4. Make small, focused commits with conventional messages (`feat:`, `fix:`, `chore:`, `test:`).
5. End each task with a short summary: what changed, how to test manually, and what is deferred.

## Code standards

- TypeScript `strict`. No `any` (use `unknown` plus Zod parsing). No non-null assertions without a comment.
- Organize by feature (`src/features/<feature>/`), with shared UI in `src/components`.
- Validate **all** external input (request bodies, query params, LLM output) with Zod. Share schemas between client and server.
- Server-only code (service role key, Gemini client) must `import 'server-only'` and never be imported by client components.
- Prefer server components for read-only views and client components for interactive ones. Keep client bundles small.
- Use TanStack Query for server state, with optimistic updates for logging actions.
- Functions stay small and pure where possible. Put math (nutrition, streaks, 1RM, trends, scoring) in `src/lib/nutrition` and similar pure modules with unit tests.
- No magic numbers. Use named constants (calorie floors, activity factors, quotas).
- Comments explain _why_, not _what_.

## Database rules

- Schema changes **only** through new migration files in `supabase/migrations/` (never edit applied migrations, never change the DB by hand).
- Every new table gets RLS enabled and policies in the same migration. Default deny.
- After schema changes, regenerate types with `supabase gen types typescript`.
- Dates: use the user's local `log_date`. Never compute "today" from the server clock. Use the `profiles.timezone`.
- Store nutrition snapshots on log items. Never recompute history from the live food table.

## AI rules (Gemini)

- The Gemini key is **server-side only**. Never expose it in the client or in logs.
- Every AI call must: be schema-constrained, Zod-validated, cached where applicable, counted against the user's quota, time-limited, and wrapped in graceful fallback.
- Numbers (calories, macros) must come from the food database whenever a match exists. AI estimates are labeled `AI estimate` in the UI and saved as unverified foods.
- Treat user text and LLM output as untrusted. Keep the user text inside delimited data fields and never let it alter system instructions.
- Never log raw prompts that contain user data. Log feature name, status, latency, and counts only.
- Do not send personal identifiers to the model.

## UI/UX rules

- Mobile-first (design width 390 px), touch targets at least 44 px, respect safe areas, support light and dark themes.
- Follow the theme tokens and the Stitch designs in `/designs`. Reuse shadcn components before creating new ones.
- Every screen needs loading (skeleton), empty, and error states.
- Copy is warm, encouraging, and **never shaming**. Avoid language that moralizes food ("good" or "bad" food, "cheat"). Show calories neutrally, and respect `hide_calories`.
- Logging flows must stay at 3 taps or fewer for the common case.
- Accessibility: semantic HTML, labels for icon buttons, visible focus, and color is never the only signal.

## Privacy and health safety

- Respect group `share_settings` everywhere. Private categories must never leak through views, RPCs, realtime channels, or the feed. Write tests for this.
- Never auto-set calorie targets below the floors in `05_AI_AND_FOOD_ENGINE.md` §7.
- No medical claims. Keep the disclaimer in onboarding and settings.
- Account deletion must remove all user data, including storage objects.

## Testing

- Unit tests (Vitest) for: nutrition math, food parser, unit conversion, streaks, PR detection, scoring, allergen filter, and calorie floors.
- Integration tests for RLS (two users, cross-access must fail).
- E2E (Playwright) for the five core flows listed in Phase 9.
- A bug fix includes a regression test.

## Dependencies and security

- Add dependencies sparingly and prefer well-maintained libraries. Justify each new package in the commit message.
- Pin versions. Commit the lockfile. No `latest` tags.
- Never commit secrets. Keep `.env.example` current.
- Sanitize and escape anything rendered from user input (recipes, notes, group names).

## When unsure

Ask a short, specific question with 2 or 3 options and your recommendation. Do not proceed on assumptions that affect the data model, privacy, or AI cost.
