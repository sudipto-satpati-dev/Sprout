# Sprout

A mobile-first PWA for healthy living: calorie and macro tracking, weight and body metrics, habits, gym logging, cooking from pantry ingredients, and friend groups.

## Tech Stack

- **Framework:** Next.js (App Router, TypeScript `strict: true`)
- **Styling & UI:** Tailwind CSS v4 + shadcn/ui + Lucide icons
- **Backend (Phase 1+):** Supabase (Postgres, Auth, Storage, Realtime)
- **AI (Phase 4+):** Google Gemini (`@google/genai`, server-only)
- **PWA:** Serwist service worker + Web App Manifest
- **Testing & CI:** Vitest, React Testing Library, ESLint, Prettier, GitHub Actions

## Getting Started

1. Copy `.env.example` to `.env.local` and fill in your local or project environment variables when available:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. (Optional) Regenerate PWA icons from `/assets/public/logo/`:
   ```bash
   pnpm icons:generate
   ```
4. Run the development server:
   ```bash
   pnpm dev
   ```
   Open `http://localhost:3000` (redirects to `/today`).

## Verification Commands

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

### Profiles RLS Isolation Test

The two-user RLS isolation test (`tests/integration/profiles-rls.test.ts`) verifies that:

- User B cannot read or update User A's `profiles` row.
- Authenticated users cannot elevate their own `role`.
- `public_profiles` exposes only `(id, username, display_name, avatar_url)` to authenticated users and denies `anon`.
- `is_username_available` returns only a boolean without leaking profile data.

In CI (when Supabase env vars are absent), `pnpm test` skips this integration suite cleanly. To run it against your local Supabase stack or hosted dev project configured in `.env.local`:

```bash
pnpm test:rls
```

## Supabase Migrations

Apply migrations locally (with Docker):

```bash
pnpm dlx supabase start
pnpm dlx supabase db reset
```

Or apply to a linked hosted dev project:

```bash
pnpm dlx supabase link --project-ref <your-project-ref>
pnpm dlx supabase db push --remote
pnpm dlx supabase gen types typescript --linked > src/types/database.ts
```
