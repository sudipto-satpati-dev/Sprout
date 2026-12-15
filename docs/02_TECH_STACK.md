# 02. Tech Stack

Guiding principle: **one language (TypeScript), managed services, free tiers, minimal moving parts.**

## Frontend

| Concern              | Choice                                                  | Why                                                            |
| -------------------- | ------------------------------------------------------- | -------------------------------------------------------------- |
| Framework            | **Next.js (App Router) + React + TypeScript**           | SSR, route handlers (server API), great PWA and Vercel support |
| Styling              | **Tailwind CSS** + **shadcn/ui** (Radix primitives)     | Fast, accessible, easy to match Stitch designs                 |
| Icons                | `lucide-react`                                          | Consistent, lightweight                                        |
| Server state         | **TanStack Query**                                      | Caching, optimistic updates, offline-friendly                  |
| Local/UI state       | **Zustand** (only where needed)                         | Simple, tiny                                                   |
| Forms and validation | **React Hook Form + Zod**                               | Shared schemas between client and server                       |
| Charts               | **Recharts**                                            | Weight trends, macros, volume charts                           |
| Animations           | **Framer Motion** (sparingly)                           | Ring fills, PR celebration                                     |
| Dates                | **date-fns** (+ `date-fns-tz`)                          | Timezone-safe daily logs                                       |
| PWA                  | **Serwist** (Workbox-based, Next.js compatible)         | Service worker, offline cache, push                            |
| Offline queue        | **IndexedDB via `idb-keyval`** + TanStack Query persist | Queue writes while offline                                     |
| Drag/sort            | `dnd-kit` (workout exercise order)                      | Accessible DnD                                                 |

## Backend (Supabase + Next.js route handlers)

| Concern        | Choice                                                        | Why                                                                  |
| -------------- | ------------------------------------------------------------- | -------------------------------------------------------------------- |
| Database       | **Supabase Postgres**                                         | Relational data fits this domain, RLS for security                   |
| Auth           | **Supabase Auth** (email and password, Google OAuth)          | Built in, secure                                                     |
| Storage        | **Supabase Storage**                                          | Progress photos, meal photos, avatars (private buckets, signed URLs) |
| Realtime       | **Supabase Realtime** (groups feed, reactions)                | Live leaderboard updates                                             |
| Server logic   | **Next.js Route Handlers / Server Actions**                   | Keep Gemini key server-side, orchestrate food and recipe pipelines   |
| Scheduled jobs | **Supabase pg_cron** + **Edge Functions**, or **Vercel Cron** | Weekly review generation, reminders, streak rollups                  |
| Search         | **Postgres `pg_trgm` + full-text search (`tsvector`)**        | Deterministic fuzzy food search with no extra service                |
| Rate limiting  | `ai_usage` table + **Upstash Redis (free)** optional          | Per-user AI quotas                                                   |
| Push           | **Web Push (VAPID) using `web-push`**                         | Reminders                                                            |
| Email          | **Resend** (free tier)                                        | Auth emails and weekly digest (optional)                             |

## AI

| Concern       | Choice                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Provider      | **Google Gemini API (free key)** through the official `@google/genai` SDK                                |
| Model         | A fast Flash-class model, configured by env var `GEMINI_MODEL` so it can be swapped without code changes |
| Output format | **Structured JSON output with a response schema** and Zod validation on every response                   |
| Placement     | Server only (`/app/api/ai/*`). Never expose the key to the browser                                       |
| Controls      | Per-user daily quota, response caching, deterministic-first pipeline, timeout and retry with backoff     |

## Data and seed sources

- **USDA FoodData Central** (public domain), **Open Food Facts** (ODbL), and regional composition tables (e.g., IFCT for Indian foods). Respect each license's attribution.
- Exercise list: curated JSON seeded by us (write our own descriptions).
- Calorie/macro formulas: Mifflin-St Jeor, MET values for exercise.

## Tooling

| Concern         | Choice                                                                            |
| --------------- | --------------------------------------------------------------------------------- |
| Package manager | **pnpm**                                                                          |
| Lint and format | ESLint + Prettier                                                                 |
| Type safety     | TypeScript `strict: true`, `supabase gen types` for DB types                      |
| Testing         | **Vitest** (unit), **Playwright** (e2e for core flows), **React Testing Library** |
| DB migrations   | **Supabase CLI** (`supabase/migrations/*.sql`)                                    |
| CI              | **GitHub Actions**: lint, typecheck, test, build                                  |
| Hosting         | **Vercel** (app) + **Supabase** (backend)                                         |
| Monitoring      | **Sentry** (free tier) + Vercel Analytics                                         |
| Analytics       | **PostHog** (free tier, privacy-friendly), optional                               |

## Environment variables

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server only
GEMINI_API_KEY=                   # server only
GEMINI_MODEL=                     # e.g. a flash-class model name
AI_DAILY_LIMIT_PER_USER=30
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
RESEND_API_KEY=                   # optional
SENTRY_DSN=                       # optional
```

## Version policy

Use the latest stable versions at project creation. Pin exact versions in `package.json` and commit the lockfile. Do not upgrade major versions mid-phase.

## Rejected alternatives (and why)

- **Firebase:** NoSQL makes leaderboards and analytical queries (trends, joins) harder.
- **Separate Node/Express backend:** extra hosting and complexity for no benefit at this scale.
- **Native React Native app:** out of scope; PWA covers v1.
- **Vector DB / embeddings for food search:** overkill. Trigram and full-text search plus aliases handle it deterministically and cheaply.
