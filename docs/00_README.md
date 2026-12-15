# Sprout: Project Pack

A mobile-first PWA for healthy living: calorie and macro tracking, weight and body metrics, habits, gym logging, cooking from the ingredients you have, and friend groups for accountability.

## Files in this pack

| File                       | Purpose                                                                                       | Who reads it     |
| -------------------------- | --------------------------------------------------------------------------------------------- | ---------------- |
| `01_PRD.md`                | What we are building and why, features, user stories, acceptance criteria                     | You, Antigravity |
| `02_TECH_STACK.md`         | Every technology choice, with reasons and versions                                            | Antigravity      |
| `03_ARCHITECTURE.md`       | System design, folder structure, data flows, security                                         | Antigravity      |
| `04_DATABASE_SCHEMA.md`    | Full Postgres/Supabase SQL, indexes, RLS policies                                             | Antigravity      |
| `05_AI_AND_FOOD_ENGINE.md` | The deterministic-first food lookup pipeline, Gemini prompts, recipe engine                   | Antigravity      |
| `06_DEVELOPMENT_PLAN.md`   | Phased build plan with task checklists and "definition of done"                               | Antigravity      |
| `07_AGENT_RULES.md`        | Coding rules for the AI agent. Save as `.agent/rules/project.md` (or `GEMINI.md`) in the repo | Antigravity      |
| `08_STITCH_UI_PROMPTS.md`  | Global design brief plus one prompt per screen, to paste into Stitch                          | Stitch           |

## How to use with Antigravity

1. Create an empty repo folder and open it in Antigravity.
2. Create a `docs/` folder and copy files `01` to `06` into it.
3. Copy `07_AGENT_RULES.md` to `.agent/rules/project.md` so the agent always follows it. If your version uses a different rules location, put it at the repo root as `GEMINI.md` as well.
4. Start the agent with this first message:

   > Read everything in `/docs` and `.agent/rules`. Do not write code yet. Summarize the plan back to me, list any ambiguities, then execute **Phase 0** from `06_DEVELOPMENT_PLAN.md`.

5. Work phase by phase. After each phase, test it yourself, commit, then tell the agent: "Proceed to Phase N."
6. Do not ask the agent to build everything at once. One phase per session keeps quality high.

## How to use with Stitch

1. Open `08_STITCH_UI_PROMPTS.md`.
2. In Stitch, create a new **mobile app** project and paste the **Global Design Brief** first.
3. Generate screens one at a time by pasting each screen prompt. Keep the same project so the style stays consistent.
4. Export the HTML/CSS or screenshots and place them in `/designs` in the repo. Tell the agent: "Implement this screen to match `/designs/<file>` using our component library."

## Brand

- Name: **Sprout** (a seedling that grows with small daily habits).
- Colors: emerald `#10B981`, deep green `#047857`, coral `#FB7185`, sky blue `#38BDF8`, background `#F7F8F5`, dark `#0E1512`.
- Put logo and icon files in `/brand` (source files) and `/public/icons` (PWA icons: 192, 512, maskable 512, apple-touch 180, favicon). Reference them in the PWA manifest with `name: "Sprout"` and `short_name: "Sprout"`.
- Use "Sprout" in all UI copy, emails, push notifications, page titles, and the manifest.

## Decisions already made (from your answers)

- Food logging: deterministic database lookup first, Gemini as fallback for unknown foods, with AI results cached back into the database.
- Users: open signup, optional friend groups (private by invite code).
- Platform: mobile-first installable PWA.
- AI: free Gemini API key, used only where needed, always behind server-side routes with rate limits and caching.

## Assumptions I made (change if wrong)

- Backend: Supabase (Postgres, Auth, Storage, Row Level Security). Hosting: Vercel. Both have free tiers.
- Units: metric by default, with a kg/lb and cm/ft toggle.
- Food database: seeded from open datasets (USDA FoodData Central, Open Food Facts, and regional tables such as IFCT for Indian foods), then grown by users and AI.
- No payments, no ads, and no medical claims in v1. The app gives wellness guidance, not medical advice.
