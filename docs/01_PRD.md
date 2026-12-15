# 01. Product Requirements Document (PRD): Sprout

## 1. Vision

A single, fast, friendly app that helps people build a healthier life: eat better (and cook at home more), train consistently, track the body, and stay accountable with friends. The core promise is that **daily logging takes under 30 seconds**.

## 2. Problem

- Calorie apps are tedious and weak on home-cooked and regional food.
- Habit, gym, and diet trackers are separate apps, so the full picture is lost.
- People eat out because they don't know what to cook with what they already have.
- Motivation fades without social accountability.

## 3. Target users

- **Primary:** adults starting or restarting a fitness and diet journey (18+).
- **Secondary:** friend groups and families who want shared accountability.
- Beginners to intermediate gym-goers.

## 4. Goals and success metrics

| Goal         | Metric                                                                  |
| ------------ | ----------------------------------------------------------------------- |
| Fast logging | Median time to log a meal under 20 s                                    |
| Retention    | 40% of users active at week 4                                           |
| Home cooking | Users' home-cooked meal share rises over 8 weeks                        |
| Accuracy     | At least 80% of food lookups resolved by DB (no AI call) after 3 months |
| Social       | 50% of users join at least one group                                    |

## 5. Scope (v1: full-fledged)

### 5.1 Accounts and onboarding

- Sign up and log in with email and password, plus Google sign-in. Password reset.
- Onboarding wizard: sex, birth date, height, current weight, goal (lose, maintain, gain), target weight, weekly pace, activity level, diet preference (veg, non-veg, vegan, eggetarian, etc.), allergies, units.
- Auto-calculated daily calorie and macro targets (Mifflin-St Jeor BMR times activity factor, adjusted for goal). User can override.
- Unique username for friend search.

### 5.2 Today dashboard (home)

- Calorie ring (eaten, remaining, burned optional) and macro bars.
- Water progress, habit checklist, today's workout card, weight reminder, "cook something" suggestion card.
- Quick-add floating button: food, water, weight, workout, habit.

### 5.3 Food and calorie tracking

- Meals: breakfast, lunch, dinner, snacks. Each meal has items.
- **Natural-language logging:** the user types "2 rotis, 1 bowl dal, paneer sabzi" and the app resolves each item (see `05_AI_AND_FOOD_ENGINE.md`).
- **Food database search** with fuzzy matching, aliases, and serving units (piece, cup, bowl, tbsp, grams).
- **Confirmation sheet:** parsed items shown with quantity, calories, and macros, each tagged `Database` or `AI estimate`. User can edit quantity or swap the match before saving.
- AI-estimated foods are cached to the database as unverified, flagged, and reusable.
- Create custom food and custom recipe or meal. Copy yesterday's meal. Favorites and recents.
- Tag meals as **home-cooked** or **eating out** (auto-set when logged from a recipe).
- Optional barcode scan using Open Food Facts (v1.1 if time-constrained).
- Optional meal photo attachment (stored, not analyzed in v1).
- Daily and weekly nutrition summaries.

### 5.4 Water

- One-tap add (glass, bottle, custom). Daily target. Streak.

### 5.5 Weight and body metrics

- Log weight (any day), waist, chest, hips, arms, thighs, body fat % (optional).
- Trend line with 7-day moving average, so daily noise doesn't discourage users.
- Progress photos (private by default), side-by-side compare.
- BMI display (with a neutral note about limitations). Goal progress bar.

### 5.6 Habits

- User-defined habits with icon, frequency (daily, specific weekdays, X times per week), and a boolean or numeric target.
- Streaks with **rest day** and **sick day** passes that protect streaks.
- Heatmap calendar per habit.

### 5.7 Gym and workouts

- Exercise library (seeded, about 200 exercises, filtered by muscle group and equipment) plus custom exercises.
- Workout templates (Push, Pull, Legs, Full Body, custom).
- Active workout logger: sets, reps, weight, optional RPE, warm-up flag, rest timer, and **previous performance shown inline**.
- Automatic PR detection (weight PR, rep PR, estimated 1RM).
- Session history, per-exercise progress charts, weekly volume by muscle group.
- Optional calories burned estimate (MET-based).

### 5.8 Sleep, mood, and energy

- Daily check-in: hours slept (and optional bed and wake time), mood 1-5, energy 1-5, stress 1-5, optional note.
- Insights: correlations such as "energy is higher on 7+ hours of sleep" (simple statistics, shown after 14+ days of data).

### 5.9 Pantry and cooking assistant (AI)

- **Pantry:** add ingredients with quantity and optional expiry. Quick-add by text ("2 onions, 500g chicken, 1L milk").
- **Recipe suggestions** from pantry using Gemini, constrained by:
  remaining calories and macros today, diet preference, allergies, available time, cuisine preference, and cooking skill.
- Each suggested recipe shows: ingredients (have vs. missing), steps, time, servings, calories and macros per serving **calculated from the food database, not trusted from AI**.
- Actions: Cook now (cook mode with step-by-step and timers), Save recipe, Log as meal (servings), Add missing items to shopping list, Deduct used ingredients from pantry.
- Shopping list with check-off.
- **Home-cooking stats:** home-cooked vs. eating-out ratio, cooking streak, money-saved estimate (optional, user-set average eating-out cost).

### 5.10 Social and groups

- Add friends by username. Create groups with invite codes or links.
- Group leaderboard (weekly): habit completion %, workouts, steps or water, logging streak, with transparent scoring.
- Weekly challenges (e.g., "5 workouts", "2.5 L water daily", "cook 10 home meals") with progress.
- Reactions (emoji) and short cheers on check-ins and achievements.
- **Privacy controls per category:** each user chooses what groups see (habits, workouts, calories, weight, photos). Defaults: habits and workouts visible; weight, calories, and photos private.

### 5.11 Weekly review

- Auto-generated weekly summary: avg calories vs. target, macro split, weight trend, workouts, habits %, sleep average, home-cooked ratio, best streak, and 2 or 3 AI-written insights (optional, rate-limited).

### 5.12 Notifications and reminders

- Web push: water, meals, gym time, bedtime, weigh-in, streak at risk, group activity. User sets times and toggles each type. In-app notification center as fallback (iOS PWA push limits).

### 5.13 Settings and data

- Profile, goals, units, theme (light, dark, system), privacy, notification settings.
- Export all data (JSON and CSV). Delete account and all data.

### 5.14 Admin (minimal)

- Role-gated page to review AI-created foods (verify, edit, merge duplicates, or reject).
- Seed and import tools for the food database.

## 6. Out of scope for v1

- Wearable integrations (Apple Health, Google Fit), native apps, payments, coach marketplace, meal photo AI recognition, public community feed, video content.

## 7. Key user stories and acceptance criteria

**US-1 Log food by text.** As a user I type "2 eggs and toast with butter".

- Items are parsed, matched, and shown within 3 s (DB path under 1 s).
- Unknown items fall back to AI and are labeled "AI estimate".
- I can edit any quantity before saving, and totals update live.

**US-2 Cook from my pantry.** As a user with 8 pantry items I tap "What can I cook?".

- I get 3 to 5 recipes ranked by pantry match and fit with my remaining calories.
- Missing ingredients are clearly listed.
- Macros per serving come from the DB engine.

**US-3 Track gym progress.** I start a Push workout and see last session's numbers beside each set.

- Logging a set takes at most 2 taps with defaults prefilled.
- A new PR triggers a celebration state.

**US-4 Keep my streak fairly.** I mark today as a sick day and my habit streaks are preserved.

**US-5 Join friends.** I enter an invite code and appear on the group leaderboard. Only the categories I allowed are visible.

**US-6 See real weight trend.** Daily weights show a smoothed trend and weekly change, not just raw dots.

## 8. Non-functional requirements

- **Performance:** Today screen interactive under 2 s on mid-range phones over 4G. Lighthouse PWA and performance at least 90.
- **Offline:** logging works offline (queued), then syncs. The app shell and today data are cached.
- **Security and privacy:** Row Level Security on every table, no AI keys in the client, GDPR-style export and delete, minimal PII.
- **Accessibility:** WCAG AA contrast, large touch targets (at least 44 px), screen-reader labels.
- **Reliability:** AI failures degrade gracefully (manual entry always available).
- **Cost:** must run on free tiers (Supabase, Vercel, Gemini free) for up to about 500 active users, with AI call budgets per user per day.
- **Health safety:** no calorie targets below safe floors (default minimum 1200 kcal for women, 1500 kcal for men unless the user explicitly overrides with a warning). Include a non-medical disclaimer, and avoid extreme-deficit encouragement.

## 9. Risks

| Risk                        | Mitigation                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------- |
| Gemini free-tier limits     | Cache, DB-first, per-user daily AI quota, debounce, queue                           |
| Wrong AI calorie estimates  | Label as estimate, allow edits, admin verification, cross-check against sane ranges |
| Food DB too small at launch | Seed from open datasets; user-contributed foods; aliases                            |
| iOS PWA push limitations    | In-app notification center; email fallback later                                    |
| Disordered-eating risk      | Safe floors, no shaming copy, neutral language, option to hide calories             |

## 10. Release plan

Alpha (you and friends) after Phase 4. Beta (invite code, open signup) after Phase 7. Public v1 after Phase 9. See `06_DEVELOPMENT_PLAN.md`.
