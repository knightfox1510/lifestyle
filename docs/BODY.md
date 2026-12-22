# Body: fat loss and recomposition

## What's built

- **Sky tops** on Food ("Eat well."), Medicines ("Doses, on time.") and Body ("Lose fat, keep muscle."). A feature's other tabs keep the plain title.
- **Recomp headline** on Body → Progress: a colour block that reads your last 4 weeks of weigh-ins (and body fat, when you log it):
  - on track: losing 0.25–1% of body weight a week, or body fat falling while weight holds;
  - losing a bit fast: over 1% a week (risks muscle);
  - levelled off / creeping up / weigh in a few times.
  Under it, chips for kg a week, lean mass (weight × (1 − body fat)), days you hit 1.6 g protein per kg in the last 7 (from the food diary), and readiness (from wearable data).
- **Readiness** (0–100): last night's HRV and resting heart rate against your own 60-day normal, plus sleep. Needs a week of wearable data. `src/modules/body/recomp.ts`.
- **Strength tab** (`/body/strength`): log sets (exercise, kg, reps, number of sets, date). 37 common lifts know their main muscle and helpers; anything else asks for the main muscle.
  - **Body map**: a front and back figure that turns in 3D (drag it or tap "Turn around", and it sways gently). Each muscle is coloured by hard sets a week over the last 4 weeks (helpers count half): 1–3 a little, 4–9 some, 10–20 the growth zone, 20+ a lot. Tap a muscle for its number. Muscles that are light get named, with the 10-sets-a-week rule of thumb.
  - **Top lifts**: estimated one-rep max (Epley, up to 12 reps) by week with a trend line.
  - **Weekly volume** (kilos moved) for 8 weeks, and the last session with delete.
- Strength sets are part of Fitness: shared exactly like workouts (`strength_sets`, migration `20261228000001`). Run the updated `update-existing-database.sql`.

## Round two

- **Body map, rebuilt in real 3D** (`src/components/body/body-3d.tsx`, three.js loaded only when the map is on screen): a cel-shaded figurine with ink outlines on a plinth. Drag to spin it any way (it tilts a little too), it turns slowly on its own until touched, and tapping a muscle picks it (it glows). Muscles are coloured by hard sets a week. Beside it the muscles are ranked with bars, and underneath are push vs pull and upper vs lower balance. Without WebGL (or while it loads) a hand-drawn front/back figure (`anatomy.ts`) stands in and flips instead.
- **Readiness on Today**: the first colour block when your wearable synced last night: the score in a ring with "Train hard today", "A normal day" or "Go easy today".
- **Fuel ring on Food**: four rings (calories, protein, carbs, fat) filling towards your goals, with a headline: "Protein hit." or "N g protein to go." With no protein goal set it uses 1.6 g per kg of your latest weight. A "Training day" tag shows when you logged a workout or lifts that day.

## Next, from the two reels (in Hearth's format)

3. A training week: planned sessions (lift, run, pilates and mobility) on the calendar next to meetings, with a progress grid of sessions done by type.
4. Sleep, HRV and resting heart rate cards with your baseline band (Health Connect already brings these in).
5. Progress photos and a monthly "how your body changed" recap (weight, waist, lean mass, lifts).
6. The AI coach reads lifts, protein and readiness, not only weight and food.

## Round three

- **Recovery** (Wearables, with a sky top): a readiness block ("Your body is ready." / "A steady day." / "Your body needs rest.") and cards for sleep, HRV and resting heart rate, each with last night's number, whether it's above, below or in your normal range, and a 30-day line over your normal band (mean ± one standard deviation of the 60 days before). Shown only when last night's data has synced.
- **The AI coach knows the recomp picture**: with Workouts, Weight and Food shared to it, it now reads your weight trend and recomp verdict, body fat and lean mass, protein days against target, hard sets a week per muscle (and which are light), estimated 1RM trends, and today's readiness (`src/modules/body/coach-text.ts`).

## Round four

- **Training week** (Fitness, with a sky top "Train for the year."): one column per day, Monday to Sunday. Each has your Outlook meeting load as a small bar (orange on 5-hour days) and your sessions as chips in their colour: green strength, blue cardio, lilac pilates and mobility, orange sport. Solid means done, dashed means still planned, struck through means skipped or missed. Days you logged lifts count as a strength session. Today is highlighted in yellow.
- **Sessions by type, last 8 weeks**: a grid with a row per type and a cell per week that deepens with each session.
- The chips on top now show sessions done against this week's plan (or your weekly goal), minutes, lifting days and skips. Logic in `src/modules/fitness/week.ts`.

## Round five

- **Progress photos** (Body → Photos): take or pick a photo (front, side or back, with the date and weight). It's shrunk on the phone and stored in the private `body-photos` bucket at `<your id>/<uuid>.jpg`. Only the person who took it can ever see it: the table (`progress_photos`) and the bucket allow the owner only, so a partner can't see them even with Body shared for writing, and they're never sent to the AI coach. Photos are grouped by month, and each pose gets a before/after slider (first vs latest).
- **Monthly recap** (Body → Monthly, with month arrows): a sky card with the month's verdict ("Fat down, muscle kept.", "Weight came down.", "A month of holding steady.", "Weight went up."), chips for the change in weight, lean mass, waist and lifting days, a sentence with the first and last numbers, lifts early vs late in the month (estimated 1RM), and the month's first and last front photo on the slider. Logic in `src/modules/body/monthly.ts`.
- Run the updated `update-existing-database.sql` for the new table and bucket (migration `20261229000001`).

## Round six

- **Your year of movement** (Fitness → Year, with year arrows): "135 sessions, 221 days moving." with chips for sessions, days moving and the longest run of moving days; a square for every day of the year (rest, steps only (7,000+), a session, 40+ minutes, 75+ minutes in orange) that opens at the latest weeks; and sessions by month. Lift days count as a session. Logic in `src/modules/fitness/year.ts`.

## Round seven

- **Your goal** (Body → Progress): with a target weight (and optionally body fat and a date) set, a card shows the pace you need, your actual pace, when you'd get there at that pace, and whether you're ahead, on track, behind or heading the wrong way (`goalPace` in `recomp.ts`).
- **Quicker lift logging** (Body → Strength): "Do it again" lists your last three sessions; one tap logs the whole session for today. Each set in the last session has "+" (one more like it) and "+2.5" (one more, 2.5 kg heavier).
- **AI on the new screens**: the weekly summary gets a 💪 body line (weight, protein days and whether rest days fall short, lifting days and sets, a lift's estimated change, average readiness), and the AI version is told to use it. The monthly recap has "Ask the coach about this month": a short AI note from the numbers only (never photos), cached for 30 days per set of numbers.
- **Body-habit reminders** (Settings → Notifications → Body habits, on by default): weigh in on Mondays and Thursdays when the last weigh-in is 3+ days old; a progress photo on the 1st (and the 3rd) when none was taken that month; and at 6:30 pm, protein still to go when food is logged but under 70% of target. Migration `20261230000001` adds the setting.

## Today: one list

Today's planned tasks now sit in Next up with everything else: anything timed for now or the next hour (doses, supplements, tasks) first in time order, then water, the meal and the check-in, then later tasks by time, then untimed tasks. Tasks tick off right there with Undo (`withTasks` in `rings.ts`).
