# Planner (goals) — Phases 1 and 2

Hearth is growing from a tracker of your day into a planner for your year. Phase 1 adds **goals** and puts them on **Today**.

## What's in it

- **Goals & planner** module (`goals`, on by default, screen at `/plan`, its own **Plan** tab on phones).
- A goal belongs to one of six **life areas**: Work, Health, Money, Family, Learning, Joy. It has a "why", a start, an optional finish line, and **steps** (milestones).
- **Personal goals** are private unless you share the Goals module with your partner (Settings → Sharing, read or write). **Shared goals** ("A shared goal…" when adding) are visible to, and tickable by, both of you; only the person who made one can delete it, and ownership never changes.
- **Plan screen:** a mountain showing how far up you are across all goals, the next step of each goal (one tap to tick), a year **roadmap** (one lane per area, a bar per goal, diamonds for dated steps, a line for today; swipe sideways on a phone) and your goals by area, with an Ahead / Behind badge when a finish line is set.
- **Goal screen:** the climb (the climber moves up the trail as you tick steps; the last step plants the flag with confetti), the steps (add, edit, delete, tick), edit, pause/resume and delete.
- **Today:** a "Goals: next steps" widget (`goals.next`, in the default set for new accounts; add it for an existing account under Home widgets).

## How it works

- Tables `goals` and `goal_milestones` (`supabase/migrations/20261221000001_goals.sql`). Row-level security reuses `can_access_row`, like documents. Ticking the last open step marks the goal done; un-ticking one, or adding a new step, brings it back.
- Pure logic (progress, pace, roadmap geometry, next steps, the trail) is in `src/modules/goals/logic.ts` and unit-tested.
- Ticking is optimistic (the climber moves at once, the save follows) and gives a light haptic on phones that support it.

## Phase 2: focus timer

`/plan/focus` (linked from Plan): pick 15, 25, 45 or 60 minutes and optionally a goal, then climb. The climber walks the trail as time passes and a fire burns by the clock. The countdown works from an end time, so a sleeping tab catches up. Finished sessions are kept on this device only (`localStorage`, newest 50) and shown as "Focused today". Logic is in `src/modules/goals/focus.ts` (unit-tested). Syncing sessions to the database is a later step.

## Not yet (later phases)

Tasks and time-blocking into meeting gaps, the weekly review reveal, journal and year in pixels, money jars, library. See the design canvas for the look.

## Database update

Existing databases: run `supabase/setup/update-existing-database.sql` in the Supabase SQL editor (safe to re-run). New databases get it from `all-in-one.sql`.
