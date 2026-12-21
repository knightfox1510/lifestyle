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

## Next, from the two reels (in Hearth's format)

1. Readiness on Today (a block next to water), with a one-line "train hard / go easy" call.
2. Fueling: a daily calorie ring with protein, carbs and fat bars against targets, set from the recomp goal (deficit on rest days, more carbs on training days).
3. A training week: planned sessions (lift, run, pilates and mobility) on the calendar next to meetings, with a progress grid of sessions done by type.
4. Sleep, HRV and resting heart rate cards with your baseline band (Health Connect already brings these in).
5. Progress photos and a monthly "how your body changed" recap (weight, waist, lean mass, lifts).
6. The AI coach reads lifts, protein and readiness, not only weight and food.
