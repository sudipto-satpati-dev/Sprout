# Architecture & Implementation Decisions

## 2026-12-14 — Phase 0 Foundation Decisions

1. **Theme Tokens & WCAG AA Contrast:**
   - Use the Sprout brand palette as canonical CSS/Tailwind semantic tokens: light background `#F7F8F5`, dark background `#0E1512`, light card `#FFFFFF`, dark card `#17211C`, primary emerald `#10B981`, deep green `#047857`, coral `#FB7185`, sky `#38BDF8`, and macro colors (protein `#6366F1`, carbs `#F59E0B`, fat `#EC4899`, fiber `#14B8A6`).
   - Adopt Stitch's layout, `Plus Jakarta Sans` font (`Inter` fallback), `20px` card radius, `14px` input radius, pill buttons, and soft shadows.
   - **Accessibility adjustment:** Because white text on `#10B981` fails WCAG AA contrast, `#10B981` is used for fills, rings, progress bars, icons, highlights, and the active-tab pill (`#00422B`/`#0E1512` dark ink or `#047857` button fill). Primary buttons with white text and green text/links on light backgrounds use `#047857` (with `#065F46` pressed state). In dark mode on `#0E1512`, `#10B981` is used for green text and links.

2. **Reference Paths (`/designs`, `/assets`, `.agent/rules/project.md`):**
   - Treat `/designs` (plural) and `/assets` as read-only source directories.
   - Copied `.agent/rules/07_AGENT_RULES.md` to `.agent/rules/project.md` so all agent sessions load the canonical rules path.
   - Updated `/design` references in `docs/` (`00_README.md`, `03_ARCHITECTURE.md`, `06_DEVELOPMENT_PLAN.md`, `08_STITCH_UI_PROMPTS.md`) and `.agent/rules/` to `/designs`.

3. **Public Asset Normalization:**
   - Copied assets into `/public/icons`, `/public/empty-states`, and `/public/achievements` using normalized kebab-case names (fixing typos in source names: `acheivement-badges` → `achievements`, `dumbell` → `dumbbell`, `notofocation` → `notification`). Originals remain untouched in `/assets`.

4. **PWA Icon Generation:**
   - Added `scripts/generate-icons.mjs` (using `sharp`) to deterministically generate `192×192`, `512×512`, `maskable 512×512` (with safe-zone padding keeping the emblem within the central ~60%), `apple-touch-icon` (`180×180`), `favicon-32x32.png`, and `favicon.ico` from `assets/public/logo/app-icon.png` and `favicon-sprout.png` into `/public/icons`.

5. **`/me` Route & Root Redirect:**
   - Added `src/app/(app)/me/page.tsx` for the `Me` tab hub (`designs/me_profile_hub/`) and redirected `/` to `/today`.
   - Kept `body`, `habits`, `groups`, `review`, and `settings` as their own routes under `(app)/`. Updated `docs/03_ARCHITECTURE.md` accordingly.

6. **Bottom Navigation Labels:**
   - All 5 bottom navigation tabs (`Today`, `Food`, `Workouts`, `Cook`, `Me`) display concise labels for clarity and accessibility, with an emerald pill highlight on the active tab.

7. **Phase 0 Placeholder Empty States:**
   - `Today` and `Me` placeholder pages use the branded `/icons/sprout-logo.png` mark instead of unrelated feature illustrations; `Food`, `Workouts`, `Cook`, and `/offline` use their respective `/empty-states/*.png` illustrations.

8. **Broken Stitch Exports (`_1` vs `_2`):**
   - `designs/weight_and_body_1/code.html` and `designs/admin_food_moderation_1/code.html` are empty exports; use `weight_and_body_2` and `admin_food_moderation_2` in Phases 5 and 9 respectively.

9. **Serwist Build Mode & CI Environment Validation:**
   - Configured `next build --webpack` so `@serwist/next` compiles `src/sw.ts` into `public/sw.js` deterministically in Next.js 16 and CI.
   - Separated client and server Zod env schemas in `src/lib/env.ts` so `pnpm build` and CI pass without real Supabase/Gemini keys, while runtime access validates strictly.

10. **Local Supabase CLI Configuration:**
    - `supabase` CLI is not installed in the current environment, so a minimal `supabase/config.toml` was added without blocking Phase 0 (no migrations yet; migrations start in Phase 1).

## 2026-12-14 — Phase 1 Auth, Profile & Onboarding Decisions

1. **Hosted Dev Supabase Migration Path:**
   - Because Docker is not installed on the local machine, Phase 1 migrations (`0001_extensions_enums.sql`, `0002_profiles.sql`, `0003_profiles_rls.sql`) were applied to the linked hosted Supabase project via `pnpm dlx supabase link` and `pnpm dlx supabase db push --remote`, and types were generated into `src/types/database.ts` via `pnpm dlx supabase gen types typescript --linked`.

2. **Profiles RLS Split & `public_profiles` View Security:**
   - Split profiles RLS into `0003_profiles_rls.sql` (instead of `0010_rls.sql`) so later phases can add domain tables and policies without migration ordering conflicts.
   - `public_profiles` uses `security_invoker = false` (view owner) with privileges revoked from `public` and `anon` and `SELECT` granted exclusively to `authenticated`, allowing authenticated users to look up other users by `@username` while projecting only `(id, username, display_name, avatar_url)` and keeping all private `profiles` columns protected by RLS.
   - Added `prevent_profile_role_change` trigger on `profiles` so `authenticated` users cannot escalate their own `role` to `'admin'`.
   - Added `is_username_available(p_username text)` `SECURITY DEFINER` RPC granted to `anon` and `authenticated` for privacy-preserving username checks without exposing profile rows.

3. **Under-18 Onboarding Policy:**
   - Sprout targets adults 18+ (`01_PRD.md` §3). Users whose birth date indicates age < 18 are not offered weight-loss or calorie-deficit targets; Step 1 displays a warm adult-only notice and blocks completion of onboarding (enforced both in the UI and via Zod validation).

4. **Next.js 16 `src/proxy.ts` Convention:**
   - Next.js 16.5.1 uses `src/proxy.ts` (replacing `middleware.ts`). Session refresh (`@supabase/ssr`) and route protection (`/` welcome vs `/login`, `/signup`, `/onboarding`, and `(app)` routes) live in `src/proxy.ts` and `src/lib/supabase/proxy.ts`.

5. **Google OAuth Provider Detection:**
   - Auth pages query Supabase Auth's `/auth/v1/settings` endpoint server-side to check whether `external.google` is enabled. When unconfigured, the "Continue with Google" button renders disabled with an explanatory tooltip rather than failing at runtime.

6. **Onboarding Wizard Non-Persisted Fields (`planned_gym_days`, `steps_target`):**
   - `04_DATABASE_SCHEMA.md` `profiles` table does not include `planned_gym_days` or `steps_target` columns. Step 3 includes the planned gym days selector in client state for UX continuity, and Step 5 focuses on the persisted targets (`calorie_target`, `protein_target_g`, `carb_target_g`, `fat_target_g`, `water_target_ml`) rather than inventing unrequested schema columns.

7. **Deferred Phase 3 `weight_logs` Initial Entry:**
   - Onboarding saves `start_weight_kg` to `profiles` and leaves an explicit `TODO(Phase 3)` to write the initial `weight_logs` row once `0004_logs.sql` is added in Phase 3.

## 2026-12-16 — Phase 2 Food Database & Search Decisions

1. **Migration Numbering (`0004_foods.sql`, `0005_foods_source_ref_constraint.sql`):**
   - Because Phase 1 already used `0003_profiles_rls.sql`, the food database schema, RLS policies, `generic_units` seed, and `search_foods` RPC were placed in `0004_foods.sql`, with `0005_foods_source_ref_constraint.sql` replacing the partial `source_ref` unique index with a standard `UNIQUE (source, source_ref)` constraint so PostgREST upserts work idempotently while keeping `source_ref IS NULL` distinct for custom user foods.

2. **`immutable_unaccent` Wrapper & `search_foods` Ranking:**
   - PostgreSQL `unaccent(text)` is marked `STABLE`, which cannot be used directly in `GENERATED ALWAYS AS (...) STORED` columns (`name_norm`, `alias_norm`, `search`). Added `public.immutable_unaccent(text)` calling `public.unaccent('public.unaccent'::regdictionary, input)` so GIN trigram and FTS indexes stay valid and fast.
   - `search_foods(q, lim)` combines indexed `foods` and `food_aliases` CTEs using exact match, prefix/substring `ILIKE` (with wildcards escaped), `pg_trgm` `%` / `word_similarity`, and `tsvector` matching, returning rich food summary columns to avoid extra round-trips.

3. **Unverified Custom Food Privacy:**
   - Unverified user-created foods (`source = 'user'` and `verified = false`) are readable, editable, and deletable only by `created_by = auth.uid()` (and admins). Toggling "Share with community database (after review)" on `/food/custom` creates a `food_reports` row (`reason = 'community_submission'`) for Phase 9 admin review rather than exposing unverified user entries to other users immediately.

4. **Phase 2 Recents Storage:**
   - Because `meal_logs` / `meal_log_items` arrive in Phase 3, the `Recent` tab in `/food` stores up to 20 recently inspected foods per user in `localStorage` (`sprout_recent_foods_v1_<userId>`). Phase 3 will merge/backfill this with logged meal history.

## 2026-12-16 — Phase 3 Food Logging & Today Dashboard Decisions

1. **Migration Numbering (`0006_logs.sql`):**
   - Placed Phase 3 logging tables (`meal_logs`, `meal_log_items`, `water_logs`, `weight_logs`), RLS policies, and the `daily_nutrition` (`security_invoker = true`) view in `supabase/migrations/0006_logs.sql`. Remaining `0004` tables (`body_measurements`, `progress_photos`, `daily_checkins`) remain deferred to Phase 5 per `06_DEVELOPMENT_PLAN.md`.
   - Added `created_at timestamptz not null default now()` on `meal_log_items` and `weight_logs` for deterministic ordering, and enforced parent `meal_logs` ownership inside `meal_log_items` RLS policies so no user can insert items into another user's `meal_log_id`.

2. **Food Tab Routing (`/food` Diary + `/food/add` Search & Parser):**
   - `/food` serves as the daily Food Diary (`designs/food_diary`) with week-strip navigation, home-cooked vs. eating-out toggles, edit/delete item actions, and Copy Yesterday.
   - `/food/add` serves as the Add Food screen (`designs/add_food_search_and_type`) with the meal slot selector, deterministic natural-language parser (`POST /api/food/resolve`), Search/Recent/Favorites/My foods tabs, staged tray, and `ReviewMealSheet` (`designs/review_parsed_meal`).
   - `/water` serves as the dedicated Water Tracker screen (`designs/water_tracker`) linked from the Today dashboard Water card and the Quick Add menu, alongside the one-tap `+250 ml` button directly on Today.

3. **Deterministic Food Engine v1 & Unmatched Fallback:**
   - Implemented deterministic-only parsing, matching, unit lookup (`food_units` → `generic_units` → `default_serving_g` with `unit_assumed`), and nutrition math in `src/lib/food-engine/` without Gemini calls (`ai_calls: 0`).
   - Items below the `0.35` match threshold return `source: 'manual'` with `unmatched: true` and `needs_confirmation: true` so the Review sheet lets the user enter nutrition manually or jump to `/food/custom`.

4. **Idempotent Offline Mutation Queue & Local Favorites/Recents Cache:**
   - Queued mutations (`add_meal`, `update_meal_item`, `delete_meal_item`, `toggle_home_cooked`, `add_water`, `delete_water`, `upsert_weight`) use client-generated UUIDs and idempotent `upsert` / `delete` operations stored in IndexedDB (`sprout_offline_v1`) with `localStorage` fallback.
   - Favorites (with `food_units`) and Recents are mirrored in `localStorage` so users can still log meals while offline and sync automatically on reconnect, window focus, or tab visibility.

## 2026-12-16 — Phase 4 Gemini Integration (Food) Decisions

1. **Migration `0007_ai_system.sql` & RLS:**
   - Added `ai_usage` and `ai_cache` in `supabase/migrations/0007_ai_system.sql`. Enabled RLS on both: authenticated users can read only their own `ai_usage` rows (admins can read all), while all inserts/updates to `ai_usage` and all access to `ai_cache` happen strictly server-side via the service role (`createAdminClient()`).

2. **Hybrid DB + AI Resolution & Persistent `AI estimate` Attribution:**
   - Unrecognized foods resolved via Gemini `food_estimate_v1` are sanity-checked, persisted into `foods` as `source = 'ai'`, `verified = false`, `confidence = adjustedConfidence` (plus `food_aliases` and inferred `food_units`).
   - On subsequent lookups, `search_foods` hits the `foods` table directly with `ai_calls = 0`, while `resolveParsedSegmentWithCandidates` preserves `source = 'ai'` (until an admin verifies the food in Phase 9) so the UI continues displaying the honest `AI estimate` badge and low-confidence chip (`< 0.6`) without making extra Gemini calls.

3. **Graceful Quota & Availability Degradation:**
   - When `AI_DAILY_LIMIT_PER_USER` is reached (`ai_usage` count in the user's `profiles.timezone` local day, excluding `cache_hit` and `quota` rows) or Gemini is unavailable, `POST /api/food/resolve` still returns HTTP 200 with DB-matched items intact, `manual` fallback items for misses, and `ai_status` / `ai_error_code` (`AI_QUOTA` / `AI_UNAVAILABLE`) so the Review sheet can surface the notice and let users enter values manually or search the DB.

4. **pnpm Build Script Policy for `@google/genai`:**
   - Pinned `@google/genai` at `3.9.0` and set `protobufjs: false` under `allowBuilds` in `pnpm-workspace.yaml` so `pnpm install` runs deterministically without unapproved postinstall scripts.

5. **Private AI Drafts in `My foods` Until Approved (`0008_ai_foods_private_until_verified.sql`):**
   - Updated `foods` RLS policies so unverified AI estimates (`source = 'ai' and verified = false`) are visible and editable only by `created_by = auth.uid()` (and admins), appearing automatically in the user's `My foods` section without leaking into other users' shared database search.
   - Added `AiFoodReviewSheet` (accessible via the `Review` button in `ReviewMealSheet` and `Review & edit` on `/food/[id]`) so users can inspect/edit all nutrition and serving fields in `My foods` and submit to `food_reports` (`reason = 'community_submission'`) for database approval (`verified = true`).

## 2026-12-16 — Phase 5 Body Metrics, Habits, Sleep & Mood Decisions

1. **Migration Numbering (`0009_body_and_checkins.sql`, `0010_habits.sql`):**
   - Placed the remaining `0004` tables (`body_measurements`, `progress_photos`, `daily_checkins`) plus the private `progress-photos` Supabase Storage bucket and folder-scoped RLS policies in `0009_body_and_checkins.sql`.
   - Placed `habits` and `habit_logs` in `0010_habits.sql`, enforcing parent `habits` ownership inside `habit_logs` RLS policies so users can never attach logs to another user's habit.

2. **Time-Aware EWMA Weight Trend:**
   - Implemented `computeWeightEwmaTrend` with daily smoothing factor `alpha = 0.25` (`2 / (7 + 1)`) and multi-day gap scaling `1 - (1 - alpha)^gapDays` so infrequent weigh-ins adjust naturally without lagging behind.

3. **Timezone-Aware Habit Streaks & Protected Days:**
   - Streak computation always uses `getUserLocalDate(profiles.timezone)` with a grace period for the current local day until midnight passes in the user's timezone.
   - Rest days and sick days (`daily_checkins.is_rest_day` / `is_sick_day` or `habit_logs.status = 'skipped_protected'`) bridge streaks across scheduled days without breaking or artificially inflating completion counts.

4. **Private Progress Photos (Client-Side Resize & Signed URLs):**
   - Photos are resized client-side via Canvas to max 1280px JPEG before upload to the private `progress-photos` bucket under `<userId>/<photoId>.jpg` and displayed via 1-hour signed URLs.

5. **Offline Queue Coverage:**
   - Extended `QueuedMutation` and `executeQueuedMutation` with `upsert_body_measurement`, `delete_body_measurement`, `upsert_habit_log`, `delete_habit_log`, and `upsert_daily_checkin` using local snapshots so habit checks, rest/sick days, body measurements, and check-ins work offline and sync idempotently.

## 2026-12-16 — Phase 6 Gym & Workouts Decisions

1. **Migration Numbering (`0011_workouts.sql`) & Idempotent Exercise Seed:**
   - Placed the Phase 6 schema (`exercises`, `workout_templates`, `workout_template_exercises`, `workout_sessions`, `workout_sets`) and RLS policies in `supabase/migrations/0011_workouts.sql`, continuing sequential migration numbering.
   - Added a partial unique index `exercises_global_name_uidx` on `(lower(name)) where created_by is null` so `supabase/seed/import-exercises.mjs` can seed and update all 214 exercises idempotently.

2. **Epley 1RM, PR Detection, and MET Burn Estimation:**
   - `estimate1RM` uses the Epley formula (`weightKg * (1 + reps / 30)` for `reps > 1`, `weightKg` for `reps === 1`).
   - Warm-up sets (`is_warmup = true`) are excluded from session volume, weekly muscle volume, and PR detection.
   - First-ever logged sets establish a baseline (`is_pr = false`); subsequent non-warmup sets trigger Weight PR, Rep PR (more reps at or above a previously lifted weight), and/or Estimated 1RM PR against prior history, picking the single strongest PR set per exercise for summary celebration cards.
   - `estimateWorkoutCaloriesBurned` uses ACSM MET math (`MET * bodyWeightKg * durationSec / 3600`), using explicit cardio set duration when provided and distributing remaining session duration proportionally across strength exercises.

3. **Offline Active Workout Logger & Snapshot Cache:**
   - In-progress workouts persist every set, timer state, and reorder change to `localStorage` (`sprout_active_workout_v1_<userId>`).
   - `sprout_workouts_v1_<userId>` caches exercises, templates, sessions, and per-exercise previous performance so active workouts and summaries work offline, and `QueuedMutation` supports `save_workout_session`, `delete_workout_session`, `upsert_workout_template`, `delete_workout_template`, and `create_custom_exercise`.

## 2026-12-16 — Phase 7 Pantry, Recipes & Cooking Decisions

1. **Migration Numbering (`0012_cooking.sql`) & Additive Columns:**
   - Placed the Phase 7 schema (`pantry_items`, `recipes`, `recipe_favorites`, `recipe_cooks`, `shopping_items`, `meal_logs_recipe_fk`, and RLS policies) in `supabase/migrations/0012_cooking.sql`, continuing sequential migration numbering.
   - Added nullable `category text` on `pantry_items` and `shopping_items`, plus `tags text[]` on `recipes`, and a partial unique index `recipes_curated_title_uidx` on `(lower(title)) where user_id is null and source = 'curated'` so `supabase/seed/import-recipes.mjs` seeds and updates all 30 curated recipes idempotently.

2. **Allergen & Diet Safety Filter & Batched Recipe Macro Resolution:**
   - Implemented `checkRecipeSafety` and `filterSafeRecipes` in `src/lib/nutrition/cooking.ts` with synonym/alias matching and false-positive guards (e.g., plant milks vs dairy, nut butters vs butter, green peas vs peanuts) as a hard server-side filter independent of Gemini output.
   - `runRecipeSuggestionEngine` resolves all unique AI-generated ingredients through `search_foods` + `food_units` + `food_aliases` first, batching only DB misses into at most one `estimateAndPersistFoodsWithAI` call, then computes `kcal_per_serving` and macros deterministically and ranks candidates using the `05_AI_AND_FOOD_ENGINE.md` §5 weighted score.

3. **On-Demand AI Recipe Persistence & Offline Cooking Sync:**
   - AI-generated recipe suggestions are cached locally (`sprout_cook_ai_recipes_v1_<userId>`) so `/cook/recipes/[id]` and `/cook/mode/[id]` open immediately, and are inserted into `public.recipes` (`source = 'ai'`) when generated or logged as a home-cooked meal.
   - Extended `QueuedMutation` and `executeQueuedMutation` with `upsert_pantry_item`, `delete_pantry_item`, `upsert_shopping_item`, `toggle_shopping_item`, `delete_shopping_item`, `log_recipe_cook`, and optional `recipeId` on `add_meal`.

4. **Library-First Recipe Matching (70% Threshold) & Review Queue (`0013_recipe_library_review.sql`):**
   - Expanded `supabase/seed/recipes.json` to 60 curated verified recipes (`verified = true`, `review_status = 'approved'`).
   - `runRecipeSuggestionEngine` evaluates the verified recipe library first (`RECIPE_LIBRARY_MATCH_THRESHOLD = 0.70`, `RECIPE_LIBRARY_MIN_MATCH_COUNT = 3`). When 3+ library recipes reach 70%+ pantry match in `auto` mode, it skips Gemini (`ai_calls = 0`, `ai_status = 'library_matched'`). When fewer than 3 match or the user requests `ai_more`, Gemini curates new recipes that are immediately persisted as `source = 'ai'`, `verified = false`, `is_public = false`, `review_status = 'pending_review'` (private to the creator until approved into the shared library).
   - `CookHubView` displays three separate sections with distinct badges: **Recommended from library** (70%+ match), **AI-curated for your pantry** (`AI generated` + `Pending library review`), and **More from recipe library** (< 70% match).

## 2026-12-16 — Phase 8 Social & Groups Decisions

1. **Migration Numbering (`0014_social.sql`, `0015_fix_leaderboard_null_least.sql`):**
   - Placed the Phase 8 social schema (`friendships`, `groups`, `group_members`, `challenges`, `activity_events`, `reactions`), RLS policies, `is_group_member`, `join_group`, `preview_group_invite`, `group_leaderboard`, `group_challenges_progress`, `group_feed`, and `friends_summary` RPCs in `supabase/migrations/0014_social.sql`.
   - Added `icon text` on `groups` for the Stitch group icon picker, and `friendships_pair_uidx` on `(least(requester_id, addressee_id), greatest(requester_id, addressee_id))` so inverse duplicate friend requests cannot exist.
   - Added `0015_fix_leaderboard_null_least.sql` to wrap nullable unshared metrics in `COALESCE(..., 0)` inside PostgreSQL `LEAST(...)` (because Postgres `LEAST(NULL, cap)` evaluates to `cap` instead of `NULL`), guaranteeing unshared categories always contribute `0` points to `group_leaderboard.score`.

2. **Invite-Only Group Joins & Privacy-First Defaults:**
   - Direct client `INSERT` into `group_members` is denied by RLS; the group creator is added as `'owner'` by `groups_add_owner_member`, and all other members join exclusively via the `join_group(p_code)` `SECURITY DEFINER` RPC.
   - `group_members.share_settings` defaults to `{"habits":true,"workouts":true,"water":true,"streaks":true,"home_cooking":true,"calories":false,"weight":false,"photos":false}`.
   - `group_leaderboard` returns `NULL` for any unshared category (with `logging_days` gated by `calories`), `group_feed` filters `activity_events` per group by `gm.share_settings ->> ae.visibility_key = 'true'`, `activity_events` RLS enforces shared-group visibility, and `friends_summary` reveals a friend's streak only when both users share a group where that friend allows `streaks`.

3. **Transparent Weekly Leaderboard Formula & Realtime Sync:**
   - Weekly leaderboard scoring (`src/lib/nutrition/social.ts` + SQL `group_leaderboard`): `min(workouts, 7) × 10 + min(habit_pct, 100) × 0.5 + min(water_days, 7) × 3 + min(logging_days, 7) × 2 + min(home_meals, 21) × 1`, counting only categories the member shares.
   - `GroupDetailView` subscribes to Supabase Realtime (`reactions`, `challenges`, `group_members`, `activity_events`) and invalidates the TanStack Query cache rather than reading unmasked realtime payloads directly.
   - Added `/settings/sharing` as a hub linking to each group's `/groups/[id]/sharing` screen from `Me` and `Settings`.
