# 06. Development Plan

Work **one phase per agent session**. Every phase ends with: typecheck, lint, tests passing, a manual smoke test on a phone-sized viewport, and a git commit. Do not start the next phase until the current phase's "Done when" list is true.

## Phase 0: Foundation

- [ ] Create the Next.js (App Router, TypeScript strict) project with pnpm, Tailwind, shadcn/ui, ESLint, Prettier.
- [ ] Set up the folder structure from `03_ARCHITECTURE.md`.
- [ ] Supabase project and local CLI. Add the browser and server Supabase clients, and `server-only` guards.
- [ ] Env handling with Zod validation (`src/lib/env.ts`).
- [ ] Theme tokens (colors, radius, type) from the Stitch Global Design Brief. Light and dark mode.
- [ ] App shell: bottom navigation (Today, Food, Workouts, Cook, Me), top bar, safe-area handling.
- [ ] PWA basics: manifest, icons, Serwist service worker, install prompt, offline fallback page.
- [ ] CI workflow (lint, typecheck, test, build).

**Done when:** the app installs to a phone home screen, shows the empty shell, and CI is green.

## Phase 1: Auth, profile, onboarding

- [ ] Migrations 0001, 0002, 0010 (profiles RLS) and profile-creation trigger.
- [ ] Sign up, login, Google OAuth, password reset, session middleware, route protection.
- [ ] Onboarding wizard (steps in the PRD). Implement `lib/nutrition` (BMR, TDEE, targets, floors) **with unit tests**.
- [ ] Targets review screen with the ability to override and a safe-floor warning.
- [ ] Settings: profile, units, theme, timezone detection.

**Done when:** a new user can sign up, finish onboarding, see computed targets, and log out and in again. RLS verified: a second user cannot read the first user's profile.

## Phase 2: Food database and search

- [ ] Migrations 0003, 0011 (`search_foods`) and RLS for foods.
- [ ] Seed importer and an initial dataset (at least 2,000 common foods with aliases and household units). Document the sources and licenses in `docs/DATA_SOURCES.md`.
- [ ] Food search UI with debounce, fuzzy results, verified badge, and recents and favorites.
- [ ] Create custom food form.

**Done when:** searching "chapati", "roti", and "phulka" finds the same food, and search returns in under 300 ms locally.

## Phase 3: Food logging and Today dashboard

- [ ] Migration 0004 (logs, water, weight) and RLS.
- [ ] Food Engine v1, **deterministic only**: normalize, parse, match, unit conversion, nutrition math (`lib/food-engine`) **with unit tests** using a fixture list of 50 phrases.
- [ ] `POST /api/food/resolve` (without AI yet), confirmation sheet UI, and save to meal logs.
- [ ] Diary screen (per day, by meal), edit and delete items, copy yesterday, and home-cooked vs. eating-out toggle.
- [ ] Water quick-add. Weight quick-log.
- [ ] Today dashboard: calorie ring, macro bars, water, and quick-add button.
- [ ] Optimistic updates and the offline queue for writes.

**Done when:** typing "2 roti, 1 bowl dal" logs a meal with correct totals, works with the network off for favorites and recents, and syncs when back online.

## Phase 4: Gemini integration (food) 🎯 _Alpha for you and friends_

- [ ] `lib/ai` Gemini client, Zod schemas, prompt files (`food_parse_v1`, `food_estimate_v1`), cache, quota (`ai_usage`, `ai_cache`).
- [ ] Add parse fallback and estimate fallback to the Food Engine. Insert AI foods as `source='ai'`, `verified=false`.
- [ ] Sanity checks from `05_AI_AND_FOOD_ENGINE.md` §3 with tests.
- [ ] UI labels: `Database` vs `AI estimate`, the low-confidence chip, and the assumption notes.
- [ ] Graceful quota and failure states.

**Done when:** an unknown food ("sattu paratha") resolves via AI, is cached, and the second lookup is a DB hit with zero AI calls. Quota and error states were manually tested.

## Phase 5: Body metrics, habits, sleep and mood

- [ ] Migrations 0004 (rest) and 0006.
- [ ] Weight screen with trend (EWMA), measurements, goal progress. Progress photos (private bucket, resize, signed URLs).
- [ ] Habits CRUD, daily checklist on Today, streak engine including rest and sick-day protection (with unit tests), and a heatmap.
- [ ] Daily check-in (sleep, mood, energy, stress) and simple correlations after 14+ days.

**Done when:** streak rules pass tests, including timezone edge cases around midnight and protected days.

## Phase 6: Gym and workouts

- [ ] Migration 0005, exercise seed (about 200), and RLS.
- [ ] Exercise library with filters and custom exercises. Templates builder.
- [ ] Active workout logger: previous performance inline, defaults prefilled, rest timer, reordering, and finish summary. Works offline.
- [ ] PR detection and the 1RM estimate (with tests). History, per-exercise charts, weekly volume.
- [ ] MET-based calories burned estimate.

**Done when:** a full Push workout can be logged in under 2 minutes, and a PR triggers the celebration state.

## Phase 7: Pantry, recipes, cooking 🎯 _Beta_

- [ ] Migration 0007 and RLS.
- [ ] Pantry CRUD with text quick-add (reusing the Food Engine) and expiry highlights.
- [ ] Recipe engine (`/api/ai/recipes`) per `05_AI_AND_FOOD_ENGINE.md` §5, including the safety filter and scoring, with tests for the allergen filter.
- [ ] Suggestions UI with have/missing, recipe detail, cook mode (step-by-step, timers, keep-screen-awake), and save, log-as-meal, and deduct-pantry actions.
- [ ] Shopping list.
- [ ] Home-cooking stats card (ratio, streak, optional money saved).
- [ ] Non-AI fallback ranking using saved and curated recipes. Seed 30 curated recipes.

**Done when:** with 8 pantry items the app returns 3+ recipes with correct macros from the DB, hides any recipe containing a user's allergen, and logging a recipe creates the meal with the `home-cooked` tag.

## Phase 8: Social and groups

- [ ] Migration 0008 and RLS, the `join_group` RPC, and `group_leaderboard` with tests that confirm **private categories never leak**.
- [ ] Friends by username, groups (create, invite code and link, leave, remove member).
- [ ] Share-settings screen (per-category toggles).
- [ ] Leaderboard (weekly) with transparent scoring, challenges, reactions and cheers, the group feed, and Realtime updates.

**Done when:** two test accounts in one group each see only the categories the other allowed, verified by an automated RLS test.

## Phase 9: Reminders, weekly review, polish, launch

- [ ] Migration 0009. Web Push (VAPID), reminder settings, a cron sender, and the in-app notification center.
- [ ] Weekly review generation (stats via SQL, optional Gemini insights with rate limit) and the review screen.
- [ ] Admin moderation page for AI foods.
- [ ] Data export (JSON and CSV) and delete account.
- [ ] Accessibility pass, empty/error/loading states for every screen, and performance pass (Lighthouse at least 90).
- [ ] Playwright e2e for: onboarding, log food, log workout, cook-and-log, join group.
- [ ] Sentry, privacy policy and terms pages, health disclaimer, and production deploy.

**Done when:** all PRD acceptance criteria pass, e2e is green on CI, and a production deploy works from a clean clone.

## Post-v1 backlog

Barcode scanning (Open Food Facts), meal photo recognition with Gemini vision, wearable and Health Connect sync, meal planner, grocery-list-from-plan, coach/shared plans, Hindi and other languages, native wrapper (Capacitor).

## Prompt templates to give Antigravity per phase

> Read `/docs` and `.agent/rules`. Implement **Phase N** from `06_DEVELOPMENT_PLAN.md`. First list the files you will create or change and any questions. Then implement, run lint, typecheck, and tests, and fix failures. Finish with a summary of what was done, what to test manually, and anything deferred.

For UI work:

> Implement the screen "<name>" to match `/designs/<file>` using shadcn components and our theme tokens. Mobile-first at 390 px width. Include loading, empty, and error states.
