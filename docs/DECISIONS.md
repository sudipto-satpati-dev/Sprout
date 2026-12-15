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
