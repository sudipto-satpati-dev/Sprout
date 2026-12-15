# 08. Stitch UI Prompts (screen by screen)

## How to use

1. In Stitch, create a new **Mobile app** project.
2. Paste the **Global Design Brief** (Section A) as the first prompt, or prepend it to each screen prompt if Stitch does not keep context.
3. Paste one screen prompt at a time (Section B). Generate, review, and iterate ("make the ring larger", "more whitespace").
4. Export each screen and save it into `/designs` in the repo, named like the screen headings below.

App name: **Sprout** (brand colors: emerald #10B981, deep green #047857, coral #FB7185; logo is a seedling with two rounded leaves).

---

## A. Global Design Brief (paste first)

```
Design a mobile app called "Sprout", a friendly all-in-one healthy-living tracker:
calories and macros, weight, habits, gym workouts, cooking from available ingredients
with AI recipe suggestions, and friend groups for accountability.

Design for a 390 x 844 phone screen, mobile-first, one-handed use.

STYLE
- Mood: fresh, calm, motivating, modern, premium. Never clinical, never guilt-inducing.
- Primary color: vibrant emerald green (#10B981) with a deeper green (#047857) for pressed
  states. Secondary accent: warm coral/orange (#FB7185 to #F97316) for energy, streaks and
  highlights. Tertiary: soft sky blue (#38BDF8) for water.
- Light theme: off-white background (#F7F8F5), white cards, soft green-tinted gray text
  (#1F2937 for primary text, #6B7280 for secondary).
- Dark theme: deep charcoal green (#0E1512) background, cards #17211C, same accents.
- Macro colors: Protein = indigo (#6366F1), Carbs = amber (#F59E0B), Fat = pink (#EC4899),
  Fiber = teal (#14B8A6).
- Typography: "Plus Jakarta Sans" or "Inter". Big friendly numbers for key metrics
  (calories, weight), semibold headings, 14-16px body, 12px captions.
- Shapes: rounded corners (20px cards, 14px inputs, fully rounded pills and buttons),
  soft shadows, subtle gradients only on hero cards.
- Icons: rounded line icons (Lucide style), consistent 24px stroke 1.75.
- Spacing: 16px page margins, 12px gaps between cards, generous whitespace.
- Motion hints: progress rings that fill, gentle confetti on achievements.

NAVIGATION
- Bottom tab bar with 5 tabs: Today (home), Food, Workouts, Cook, Me.
  Active tab has a green pill highlight and label; inactive tabs are icon only.
- A floating "+" quick-add button above the tab bar on Today and Food screens.
- Top bars are simple: screen title left, small action icons right.

COMPONENT RULES
- Cards: white, 20px radius, subtle shadow, 16px padding.
- Primary button: full-width green, 52px high, white bold text, rounded pill.
- Secondary button: light green tint with green text.
- Chips for meal types, filters, and tags (selected = green filled).
- Sources are always labeled on food items with a small chip: "Database" (green outline)
  or "AI estimate" (amber outline with a sparkle icon).
- Use realistic sample data, not lorem ipsum. Use metric units.
- Inclusive, encouraging copy ("Nice work", "Small steps count"). Never shaming language.
- Accessibility: contrast AA, touch targets at least 44px, clear labels.
```

---

## B. Screen prompts

### 1. Splash and Welcome

```
Welcome screen for Sprout. Full-screen soft green gradient background with a bold
illustration of a bowl of fresh food, a dumbbell and a water drop arranged playfully.
App logo and name at top. Headline "Eat well. Move more. Stay consistent." Subtext
"Track food, workouts and habits, and cook smarter with friends cheering you on."
Three small feature pills: "Smart calorie tracking", "Cook with what you have",
"Friend groups". Bottom: primary button "Get started", text button "I already have an
account". Small legal text beneath.
```

### 2. Sign up

```
Sign up screen. Back arrow, title "Create your account", subtitle "Takes less than a
minute". "Continue with Google" button (white with Google logo), divider "or", fields:
Email, Password (with show/hide), Username (with hint "friends find you by this",
@ prefix and availability check mark). Checkbox "I agree to the Terms and Privacy Policy".
Primary button "Create account". Bottom link "Already have an account? Log in".
Show one field in a valid state and one helper text.
```

### 3. Log in

```
Log in screen. Logo, title "Welcome back", fields Email and Password, "Forgot password?"
link right-aligned, primary button "Log in", divider, "Continue with Google", bottom link
"New here? Create an account". Include a friendly small illustration at the top.
```

### 4. Onboarding step 1: About you

```
Onboarding step 1 of 5 with a progress bar at top. Title "Tell us about you". Segmented
control for Sex (Male, Female, Other), date of birth picker field, height input with
unit toggle cm/ft, current weight input with unit toggle kg/lb. Helper text "Used only to
calculate your daily targets." Primary button "Next", subtle "Back".
```

### 5. Onboarding step 2: Your goal

```
Onboarding step 2 of 5. Title "What's your goal?". Three large selectable cards with icons:
"Lose weight", "Maintain weight", "Build muscle / gain". Below, a target weight input and a
pace slider "0.25 to 1 kg per week" with a live caption such as "About 12 weeks to reach your
goal" and a gentle note that slow and steady is sustainable. Button "Next".
```

### 6. Onboarding step 3: Lifestyle

```
Onboarding step 3 of 5. Title "How active are you?". Five selectable list cards with icon,
title and one-line description: Sedentary (desk job, little exercise), Lightly active,
Moderately active, Very active, Athlete. Second section "Planned gym days per week" with a
segmented selector 0 to 7. Button "Next".
```

### 7. Onboarding step 4: Food preferences

```
Onboarding step 4 of 5. Title "Your food preferences". Section "Diet" with selectable chips:
Anything, Vegetarian, Eggetarian, Vegan, Pescatarian, Keto. Section "Allergies / avoid"
with multi-select chips (Peanuts, Tree nuts, Dairy, Gluten, Eggs, Shellfish, Soy, Fish) and an
"Add other" chip. Section "Favorite cuisines" with multi-select chips (Indian, Italian,
Mexican, Asian, Mediterranean, Continental). Button "Next".
```

### 8. Onboarding step 5: Your plan

```
Onboarding final step 5 of 5. Title "Your daily plan". A hero card with a big calorie number
"2,150 kcal / day" and a ring split into protein, carbs, and fat with grams listed under it
(Protein 130 g, Carbs 240 g, Fat 60 g). Below, a row showing Water goal "2.5 L" and a Steps
goal "8,000". Each target has a small edit pencil. An info line "Based on your details. You can
change this anytime." Small disclaimer "Sprout gives general wellness guidance, not medical
advice." Primary button "Start my journey".
```

### 9. Today (home dashboard)

```
Today dashboard. Top: greeting "Good morning, Arjun" with date, a flame icon streak badge
"12", and a notification bell. Hero card: large circular calorie ring showing "1,240
eaten, 910 left" with a goal of 2,150, and three slim macro progress bars (Protein, Carbs, Fat)
with grams. Row of two small cards: Water "1.5 / 2.5 L" with blue drop fill and a quick "+250 ml"
button, and Weight "74.2 kg, down 0.3 this week" with a mini sparkline. Section "Today's habits"
with a checklist of 4 habits with tap-to-check circles and streak counts. Section "Today's
workout" card: "Push Day, 6 exercises, about 55 min" with a "Start" button. Section "Cook
tonight" card with an appetizing food photo placeholder, "Paneer bhurji, 420 kcal, you have
all ingredients" and a "See recipe" button. Floating green "+" button above the bottom tab
bar (Today tab active).
```

### 10. Quick-add menu

```
Bottom sheet over the Today screen opened by the "+" button. Title "Quick add". A 2 x 3 grid of
large rounded tiles with icons: Log food, Add water, Log weight, Start workout, Check habit,
Sleep and mood. Handle bar at top, close button.
```

### 11. Food diary

```
Food diary screen titled "Food". Date selector row at top with left/right arrows and a week
strip. Summary strip: calories eaten of goal and three macro mini-bars. Sections for Breakfast,
Lunch, Dinner, Snacks, each a card showing meal calories on the right and a list of items
(name, quantity, kcal) with small source chips "Database" or "AI estimate", and a "+ Add food"
text button. Each meal card has a small tag toggle "Home-cooked" (green house icon) or "Eating
out" (gray storefront icon). A footer card "Home-cooked this week: 14 of 19 meals" with a
small progress bar and a smiley. Floating "+" button.
```

### 12. Add food (search and type)

```
Add food screen opened from the diary, with a meal selector chip row (Breakfast active). A
prominent large input at top with a sparkle icon and placeholder "Type what you ate, e.g. 2
rotis, 1 bowl dal, paneer sabzi" and a send button. Under it, segmented tabs: Search, Recent,
Favorites, My foods. Search tab shows a search bar and a list of result rows (food name,
brand or cuisine, "per 100 g, 130 kcal", green verified check, plus button). A helper line
"Not found? We'll estimate it with AI". Bottom shows a sticky bar "3 items, 520 kcal" and a
"Review" button.
```

### 13. Review parsed meal

```
Bottom-sheet-style full-height screen titled "Review your meal". A list of parsed item cards,
each with: food name, an editable quantity stepper with unit dropdown (piece, bowl, g), kcal
on the right, tiny macro text (P 6g, C 18g, F 1g) and a source chip: "Database" (green) or
"AI estimate" (amber with sparkle and a small "Check this" hint). One item shows a "Did you
mean?" row with three alternative chips. One item shows the note "Assumed 1 roti = 40 g, tap
to edit". At the bottom, a totals card with the calorie total and macro split bar, a meal type
chip, a "Home-cooked" toggle, and the primary button "Save to Breakfast".
```

### 14. Create custom food

```
Create custom food form. Fields: Food name, Brand (optional), Serving size with unit, Calories
per serving, then Protein, Carbs, Fat, Fiber in a 2 x 2 grid. Toggle "Share with community
database (after review)". A live preview card showing the per 100 g conversion. Primary button
"Save food".
```

### 15. Food detail

```
Food detail screen. Hero with food name "Roti / Chapati", cuisine tag and a green "Verified"
badge. Big number "104 kcal per piece (40 g)". Donut chart of macros with grams. Table
"Per 100 g" with calories, protein, carbs, fat, fiber. Unit selector (1 piece, 100 g, 1 cup)
and quantity stepper that updates the numbers live. Buttons "Add to meal" (primary) and a
heart "Favorite". Small link "Report incorrect values".
```

### 16. Water tracker

```
Water screen. Large animated water-glass or bottle visual filled to 60% in sky blue with the
text "1.5 L of 2.5 L". Row of quick-add buttons: +150 ml, +250 ml, +500 ml, and a custom
button. Today's log list with times and delete swipe hint. Weekly bar chart of daily water
with a goal line. Streak card "5 days hitting your goal".
```

### 17. Weight and body

```
Weight screen titled "Body". Top segmented control: Weight, Measurements, Photos. Weight tab:
big current weight "74.2 kg", change chip "down 1.8 kg since start", a line chart with raw
daily dots and a smooth green trend line, a range selector (1M, 3M, 6M, All), and a goal
progress bar "Start 76 kg, Now 74.2, Goal 70". A "Log weight" primary button. A small tip card
"Weigh in at the same time each morning, and focus on the trend, not daily changes."
```

### 18. Log weight and measurements

```
Bottom sheet "Log today". Large numeric weight input with a stepper (-0.1 / +0.1), date
chip, and optional fields collapsed in an accordion: Waist, Chest, Hips, Arms, Thighs, Body
fat %. Notes field. Primary button "Save".
```

### 19. Progress photos

```
Progress photos tab. A 3-column grid of dated photo thumbnails with a "Private" lock badge, a
floating camera button, and a "Compare" button that opens a side-by-side before/after view with
a draggable slider and date labels. Privacy note "Only you can see these."
```

### 20. Habits

```
Habits screen. Header "Habits" with a "+" button. A horizontal week strip showing days with
completion dots. List of habit cards each with a colored icon, name (Drink 2.5 L water, Walk 8,000 steps, Stretch
10 min, No sugary drinks, Sleep by 11 pm), today's check circle, a flame streak count, and a
tiny 7-day dot row. One numeric habit shows a progress bar "6,200 / 8,000". At the bottom a
card "Rest day" with a toggle and text "Protects your streaks when you need a break".
```

### 21. Habit detail and create

```
Two states in one design. (a) Habit detail: title, big streak number with a flame, best
streak, completion rate, and a month heatmap calendar in green shades, with edit and delete
in an overflow menu. (b) Create habit sheet: name field, icon picker grid, color picker,
type toggle (Done / Number goal), schedule chips (Every day, Specific days, X times per week)
with weekday circles, reminder time picker, and a "Create habit" button.
```

### 22. Sleep and mood check-in

```
Daily check-in bottom sheet "How are you today?". Sleep section with a slider "7 h 30 min"
and optional bed and wake time. Three rows of 5-emoji selectors for Mood, Energy and Stress.
Optional note field. Toggles "Rest day" and "Sick day" with the helper "Your streaks stay
safe". Button "Save check-in". Below the fold, an insight card "You feel more energetic after
7+ hours of sleep".
```

### 23. Workouts home

```
Workouts home screen. Header "Workouts". A hero card "Next up: Push Day" with muscle tags and
a green "Start workout" button. Row "Quick start" with an "Empty workout" button. Section "My
templates" as horizontally scrolling cards (Push, Pull, Legs, Full Body) with exercise counts
and a "+ New template" card. Section "This week" with workout count dots across Mon to Sun and
total volume. Section "Recent sessions" with list items (name, date, duration, volume, a PR
trophy badge). Bottom tab bar with the Workouts tab active.
```

### 24. Active workout logger

```
Active workout screen titled "Push Day" with a running timer at top, a "Finish" button, and a
pause control. Exercise cards stacked: each has the exercise name, muscle tag, and a table with
columns Set, Previous (e.g. "60 kg x 8"), kg, Reps, and a check circle. Set rows are editable,
completed rows turn light green, and a warm-up set is marked with "W". Under the table a
"+ Add set" button. A floating rest timer chip "Rest 01:15" with +15/-15 controls and skip. A
bottom button "+ Add exercise". Show one new PR badge with a small trophy on a row.
```

### 25. Exercise library and picker

```
Exercise picker screen. Search bar, horizontal muscle-group filter chips (Chest, Back, Legs,
Shoulders, Arms, Core, Cardio), and an equipment filter. List rows with a small exercise
thumbnail placeholder, name, primary muscle and equipment, and a plus button. A "Create custom
exercise" row at the top. Sticky bottom "Add 3 exercises" button.
```

### 26. Workout summary and PR celebration

```
Workout complete screen. Celebration header with confetti and "Great session!". Stats grid:
Duration 52 min, Volume 8,450 kg, Sets 21, Est. calories 310. A "New PRs" section with trophy
cards (Bench Press 70 kg x 6, estimated 1RM 84 kg). Muscle groups worked as chips. Buttons
"Save as template" (secondary) and "Done" (primary). A "Share with group" toggle.
```

### 27. Exercise progress

```
Exercise detail screen "Bench Press". A line chart of the estimated 1RM or top weight over
time, with range chips. Cards for Personal records (heaviest weight, best 1RM, most reps).
A list of past sessions with sets summarized (e.g., "3 sets: 60 x 8, 62.5 x 7, 62.5 x 6").
```

### 28. Cook home (pantry and suggestions)

```
Cook tab home. Header "Cook" with a shopping-cart icon with a badge. Segmented control:
Suggestions, Pantry, Saved. Suggestions tab: a big gradient card "What can I cook?" with the
text "Based on 12 ingredients in your pantry and 910 kcal left today" and a sparkle "Suggest
recipes" button. Below, filter chips (Breakfast, Lunch, Dinner, Snack, Under 20 min, High
protein). Recipe cards with food photo placeholder, title (Paneer bhurji with toast), time,
kcal per serving, protein, and a pantry-match chip "Have 7 of 8" in green or "Missing 2"
in amber. A card at the bottom shows the home-cooking streak "6 days cooking at home".
```

### 29. Pantry

```
Pantry screen. A text input at top with sparkle icon and placeholder "Add ingredients, e.g.
2 onions, 500 g chicken, 1 L milk" plus an "Add" button. Category chips (All, Vegetables,
Dairy, Grains, Protein, Spices, Other). A list of ingredient rows with icon, name, quantity
with a stepper, and an expiry tag (e.g., "Expires in 2 days" in amber, "Staple" in gray).
Swipe-to-delete hint. A sticky green button "Suggest recipes from pantry".
```

### 30. AI recipe suggestions (preferences)

```
Bottom sheet "Customize suggestions". Chips for Meal (Breakfast, Lunch, Dinner, Snack), a
time slider "Up to 30 min", skill segmented (Beginner, Comfortable, Pro), a cuisine multi-
select, a toggle "Use expiring items first", a toggle "Fit my remaining calories (910 kcal)",
and a "High protein" toggle. Button "Suggest recipes" with a sparkle. A small note "Uses
your diet and allergy settings automatically."
```

### 31. Recipe detail

```
Recipe detail screen. Large hero food image placeholder with back and heart buttons. Title
"Paneer bhurji with toast", meta row (25 min, Easy, 2 servings). A nutrition strip showing
kcal per serving 420, with Protein 28 g, Carbs 32 g, Fat 20 g, and the label "Calculated from
our food database". A servings stepper. Ingredients list with check marks for "You have it"
(green) and "Missing" (amber with an "Add to list" button). A numbered steps preview. Sticky
bottom bar with primary "Start cooking" and secondary "Log as meal".
```

### 32. Cook mode

```
Full-screen cook mode with a dark, high-contrast style and large text for use in the kitchen.
Top: step progress "Step 3 of 7" with a thin progress bar and a close button. Center: very
large readable instruction text "Add the crumbled paneer and cook for 3 minutes, stirring
gently." A big circular timer "03:00" with start/pause. Bottom: Previous and Next buttons,
and a small "Ingredients" drawer handle. A "Keep screen on" indicator.
```

### 33. Finish cooking

```
Post-cook bottom sheet "Enjoy your meal". Food image, servings stepper "I ate 1 serving",
meal type chips, a toggle "Deduct used ingredients from pantry" with a summary list,
rating stars, and a primary "Log meal (420 kcal)" button. A small celebration line "Home-cooked
meal number 15 this month".
```

### 34. Shopping list

```
Shopping list screen. Grouped list by category (Vegetables, Dairy, Pantry) with check
circles, quantity, and a small recipe tag showing the origin. An "Add item" input at the top.
Checked items move to a collapsed "Done" section. A button "Move checked to pantry".
```

### 35. Me (profile hub)

```
Me tab screen. Profile header with avatar, name, @username, and an edit button. Stat cards row
(Current streak, Workouts this month, Home meals). A menu list with icons: My goals and
targets, Weekly review, Groups and friends, Reminders, Privacy and sharing, Units and theme,
Export my data, Help and feedback, Log out. The Me tab is active.
```

### 36. Weekly review

```
Weekly review screen. Header "Your week, Mar 3 to 9" with prev/next arrows. A top summary
card with an encouraging title "Solid week!" and 4 key stats in tiles: Avg calories 2,080,
Workouts 4, Habits 86%, Weight trend down 0.4 kg. A bar chart of daily calories vs. goal
line. A macro split donut. Cards for Sleep average, Water days, and Home-cooked ratio. An
"Insights" card with three short friendly AI tips with sparkle icons. A "Focus for next week"
card with a single suggested goal and a "Set as challenge" button.
```

### 37. Groups home

```
Groups screen. Header "Friends and groups" with a "+" button. Tabs: Groups, Friends. Groups
tab: cards with group name (Morning Warriors), member avatars row, my rank chip "You're
#2", and a mini weekly-goal progress bar. Two buttons "Create group" and "Join with code".
Friends tab: friend rows with avatar, name, current streak flame and a cheer button, plus an
"Add by username" search field and a pending requests badge.
```

### 38. Group detail and leaderboard

```
Group detail screen with group name, member count and an invite button. A segmented control:
Leaderboard, Challenges, Feed. Leaderboard tab: a "This week" header with a countdown, a podium
top 3 with avatars and crowns, then a ranked list (rank, avatar, name, score, small stat
icons for workouts, habits, water). The current user's row is highlighted in green. A "How
scoring works" link. Below the list, a challenge banner "5 workouts this week, 3 of 5
done".
```

### 39. Group feed and reactions

```
Group feed tab. Activity cards such as "Riya finished Pull Day, 7,200 kg volume", "Sam hit a
new squat PR 100 kg x 5 with a trophy", "Neha reached a 30-day streak with a flame". Each card
has a row of reaction emojis (fire, clap, muscle) and a "Cheer" button that opens quick message
chips ("Great job!", "Keep going!"). Show a privacy note at the bottom "Members only see what
each person chooses to share."
```

### 40. Create group and challenge

```
Two states. (a) Create group sheet: name, description, avatar picker, and "Create group".
After creation show an invite card with a code "WARR1234", copy button and share link
button. (b) Create challenge sheet: title, metric dropdown (Workouts, Water days, Habit
completion, Home-cooked meals, Logging days), target number stepper, start and end date
pickers, and a "Start challenge" button.
```

### 41. Privacy and sharing settings

```
Privacy settings per group. Title "What this group can see". A list of toggle rows with icon
and one-line explanation: Habits (on), Workouts (on), Water (on), Streaks (on), Home cooking
(on), Calories (off), Weight (off, with a lock), Progress photos (off, with a lock). A banner
"Private items never appear on leaderboards or feeds." Save button.
```

### 42. Reminders and notifications

```
Reminders screen. A list of reminder rows, each with icon, name, time chip, and toggle: Water
(every 2 h, 8 am to 8 pm), Breakfast, Lunch, Dinner, Gym time, Weigh-in (Mon, Wed, Fri
7 am), Bedtime, Streak at risk. Tapping a row expands day-of-week circles and a time picker.
A banner at top "Enable push notifications" with an Allow button. A tip "On iPhone, add Sprout
to your Home Screen to get notifications."
```

### 43. Notification center

```
In-app notification inbox. Grouped by Today and Earlier. Items with icon, title, body, and
time (e.g., "Time to drink water", "Riya cheered your workout", "You're 1 day from a 7-day
streak"). Unread items have a green dot. A "Mark all read" button.
```

### 44. Settings: goals and targets

```
Edit goals screen. Fields: Goal type, current and target weight, weekly pace slider, activity
level. A computed targets card (Calories, Protein, Carbs, Fat) with manual override fields
and a "Reset to recommended" link. If calories set below a safe level, show an amber warning
card "This is lower than generally recommended. Consider speaking to a health professional."
Toggle "Hide calorie numbers" with the helper "Focus on habits instead". Save button.
```

### 45. Export and delete data

```
Data and account screen. Card "Export my data" with JSON and CSV buttons. A separated danger
zone card "Delete account" explaining that all data will be permanently removed, with a red
outlined button that opens a confirmation dialog requiring typing DELETE.
```

### 46. Empty, loading, and error states

```
A sheet of reusable states shown as a design reference: (a) Empty diary: friendly food illustration, "Nothing logged yet", button "Log your first meal". (b) Empty pantry with a
basket illustration and "Add what's in your kitchen to get recipe ideas". (c) Loading
skeleton cards for the Today dashboard. (d) Offline banner "You're offline. Changes will sync
later". (e) AI unavailable card "AI is resting. You can still search or enter manually" with
two buttons. (f) Generic error with retry.
```

### 47. Admin: food moderation (optional, desktop-friendly)

```
Admin web page for food moderation, responsive. A table of AI-created foods: name, cuisine,
kcal per 100 g, macros, confidence badge, times used, created date. Row actions: Verify
(edit values inline), Merge into existing (search dropdown), Reject. Filters for
confidence and usage. A side panel shows an edit form with a macro sanity check indicator
(green check or red warning "Calories don't match macros").
```

---

## C. Tips for better Stitch results

- If a generated screen drifts from the style, add: "Keep the exact same visual style, colors, and components as the previous screens."
- Generate the **Today**, **Add food**, **Active workout**, and **Recipe detail** screens first. They define the design language.
- Ask for a **dark theme** variant of the key screens after the light designs are final: "Create the dark theme version of this screen using the dark palette from the brief."
- Export screens in order and name them `01-welcome`, `02-signup`, and so on, so the agent can map them to routes.
