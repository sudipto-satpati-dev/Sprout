# 03. Architecture

## 1. High-level diagram

```
┌──────────────────────────── Client (PWA, mobile-first) ─────────────────────────────┐
│  Next.js App Router UI  ·  TanStack Query cache  ·  IndexedDB offline queue          │
│  Service Worker (Serwist): app shell cache, background sync, push handler            │
└───────────────┬──────────────────────────────────────────────┬──────────────────────┘
                │ supabase-js (RLS-protected reads/writes)      │ fetch /api/*
                ▼                                               ▼
┌──────────── Supabase ────────────┐              ┌──── Next.js Route Handlers (Vercel) ────┐
│ Postgres (RLS) · Auth · Storage  │◄────────────►│ /api/food/resolve   (food pipeline)      │
│ Realtime · pg_cron · Edge Fn     │  service key │ /api/ai/recipes     (recipe engine)      │
└──────────────────────────────────┘              │ /api/ai/insights    (weekly insights)    │
                                                  │ /api/push/*         (subscribe, send)    │
                                                  └───────────────┬──────────────────────────┘
                                                                  ▼
                                                        Gemini API (server only)
```

**Rule of thumb:** simple CRUD goes directly from client to Supabase under RLS. Anything involving secrets, AI, multi-step logic, or cross-user aggregation goes through server route handlers.

## 2. Folder structure

```
/
├─ docs/                      # these md files
├─ designs/                   # Stitch exports (reference only)
├─ assets/                    # Sprout brand assets (read-only originals)
├─ public/                    # icons, empty-states, achievements, manifest
├─ supabase/
│  ├─ migrations/             # SQL migrations (from 04_DATABASE_SCHEMA.md)
│  ├─ seed/                   # foods.csv, exercises.json, importers
│  └─ functions/              # edge functions (cron jobs)
├─ src/
│  ├─ app/
│  │  ├─ (auth)/              # login, signup, reset
│  │  ├─ (onboarding)/
│  │  ├─ (app)/               # authenticated shell with bottom nav
│  │  │  ├─ today/
│  │  │  ├─ food/             # diary, add, custom foods
│  │  │  ├─ workouts/         # templates, active, history, exercises
│  │  │  ├─ body/             # weight, measurements, photos
│  │  │  ├─ habits/
│  │  │  ├─ cook/             # pantry, suggestions, recipes, shopping, cook mode
│  │  │  ├─ me/               # profile hub linking to body, habits, groups, review, settings
│  │  │  ├─ groups/           # list, detail, challenges
│  │  │  ├─ review/           # weekly review
│  │  │  └─ settings/
│  │  ├─ admin/
│  │  └─ api/
│  │     ├─ food/resolve/route.ts
│  │     ├─ ai/recipes/route.ts
│  │     ├─ ai/insights/route.ts
│  │     └─ push/{subscribe,send}/route.ts
│  ├─ features/               # feature modules: components, hooks, queries, schemas
│  │  ├─ food/ workouts/ body/ habits/ cook/ groups/ review/ profile/
│  ├─ components/ui/          # shadcn components
│  ├─ components/shared/      # cards, rings, charts, sheets
│  ├─ lib/
│  │  ├─ supabase/            # browser + server clients
│  │  ├─ ai/                  # gemini client, prompts, schemas, quota
│  │  ├─ nutrition/           # BMR/TDEE, macros, unit conversion, 1RM, MET
│  │  ├─ food-engine/         # parser, matcher, resolver
│  │  ├─ offline/             # queue, sync
│  │  └─ utils/
│  ├─ types/                  # generated db types + shared types
│  └─ sw.ts                   # service worker
├─ tests/                     # vitest + playwright
└─ .agent/rules/project.md
```

## 3. Key flows

### 3.1 Natural-language food logging

1. Client sends `POST /api/food/resolve { text, meal_type, date }`.
2. Server runs the **Food Engine** (see `05_AI_AND_FOOD_ENGINE.md`): parse, normalize, match against DB, AI fallback for misses, return a `ResolvedMeal` draft.
3. Client shows the confirmation sheet. The user edits, then taps Save.
4. Client writes `meal_logs` and `meal_log_items` via Supabase (RLS). Totals are stored per item (snapshot), so later edits to the food DB never rewrite history.
5. AI-estimated foods are inserted into `foods` (`source='ai'`, `verified=false`) by the server at resolve time, so next time the match is deterministic.

### 3.2 Recipe suggestions

1. Client calls `POST /api/ai/recipes { pantry_ids?, constraints }`.
2. Server loads pantry, remaining macros for today, diet preferences, and allergies.
3. Gemini returns **structured recipes** (ingredients with quantity and unit, steps).
4. Server resolves each ingredient through the Food Engine to compute **deterministic** macros per serving. It rejects or flags recipes that violate allergies or diet.
5. Server returns ranked recipes (pantry match %, fit score). The user can save, cook, or log.

### 3.3 Offline logging

- All mutations go through a `mutate()` wrapper: if offline, the write is enqueued in IndexedDB with a client-generated UUID (idempotent), then flushed on reconnect with Background Sync (or on app focus where unsupported).
- Natural-language resolve requires network. Offline users can still pick from cached favorites and recents or enter manually.

### 3.4 Groups and leaderboards

- Membership and sharing settings live in `group_members.share_settings`.
- A **database view/function** `group_leaderboard(group_id, week_start)` aggregates only categories each member allows. Computation happens in SQL, and clients never read other users' raw rows.
- Realtime channel per group broadcasts reactions and challenge updates.

### 3.5 Streak logic

- Daily rollup (`pg_cron` at the user's local day end, or computed lazily on read) writes to `habit_streaks`. Rest and sick-day passes are recorded as `habit_logs.status = 'skipped_protected'`.

### 3.6 Notifications

- Users subscribe through the browser; the subscription is stored in `push_subscriptions`.
- A cron function runs every 15 minutes, finds due reminders in each user's timezone, and sends Web Push. All sends are also written to `notifications` (the in-app inbox).

## 4. Security model

- **RLS on every table.** Default deny. Policies per `04_DATABASE_SCHEMA.md`.
- Service role key is used only in server code and never imported in client bundles (enforce with ESLint rule and a `server-only` import).
- Storage buckets private. Signed URLs with short expiry. Path convention `userId/...`.
- Validate all inputs with Zod on route handlers. Sanitize free text before sending to the LLM, and treat LLM output as untrusted (schema-validate, clamp numeric ranges).
- **Prompt-injection hygiene:** user text is placed in a delimited data field. The system prompt states that it is data and not instructions. Output is JSON-schema constrained.
- Rate limits: AI endpoints per user per day and per minute. Auth endpoints rely on Supabase limits.
- Privacy: groups only see what a member opted to share. Account deletion cascades.
- Health safety guards for calorie floors in `lib/nutrition`, covered by unit tests.

## 5. Performance and caching

- Server components for static shells. Client components for interactive screens.
- TanStack Query: `staleTime` of 30 s for dashboards, with optimistic updates on log actions.
- DB indexes on `(user_id, log_date)` for all log tables. Trigram indexes for food search.
- Food search results cached by normalized query (in-memory LRU on server plus HTTP cache headers).
- Images resized client-side before upload (max 1280 px).

## 6. Error handling and observability

- Standard API error shape: `{ error: { code, message, details? } }`.
- Sentry for client and server. Structured logs for the AI pipeline (inputs hashed, never raw PII) to measure DB-hit rate vs. AI-fallback rate.
- Every AI call records `ai_usage` (user, feature, tokens estimate, latency, status).

## 7. Time and dates

- Store `log_date` as a **local date** (`date`) per user timezone, plus `created_at timestamptz`. Never derive a user's "today" from the server timezone. Use `profiles.timezone`.

## 8. Environments

- `local` (Supabase CLI docker), `preview` (Vercel PR previews with a staging Supabase project), `production`.
- Migrations are applied through the CLI in CI. Never edit the production DB by hand.
