# Planner (goals, tasks, focus) — Phases 1 and 2

Hearth is growing from a tracker of your day into a planner for your year. Phase 1 added **goals** and put them on **Today**. Phase 2 adds **tasks**, **time-blocking around your meetings** and a **focus timer**.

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

## Phase 2: tasks, time-blocking and focus

The Plan screen now has three tabs: **Goals**, **Tasks**, **Focus**. It all belongs to the same `goals` module, so sharing works the same way (private unless you share Goals; shared read or write).

- **Tasks** (`/plan/tasks`): a task has a title, a length (15 to 120 minutes), an optional goal and an optional due date. Tick, delete, or put on today.
- **Plan my day:** fits today's open tasks into the free gaps between your meetings (Outlook calendar, if connected; otherwise the whole 8 am to 8 pm day is free). Tasks due soonest go first, then the longest, each into the first gap it fits, with a 10 minute breather between. Planning starts from now, so nothing lands in the past, and tasks that don't fit stay unplanned. Today's timeline shows meetings, planned tasks and the free gaps.
- **Focus** (`/plan/focus`): pick a length (15, 25, 45 or 60 minutes), optionally a goal and a task, and a scene.
  - **Summit climb:** the climber walks from one camp to the next on that goal's mountain; four finished sessions reach the summit.
  - **Hearth fire:** a fire that burns steadily while you work, its logs burning down.
  - The session is stored with its start time, so closing the tab or locking the phone lands on the right second when you come back. Finishing marks it complete (and ticks the task); "Stop early" keeps the time you actually spent.
  - A row of embers shows the week's focus, with the minutes per day.
- **Today:** a "Today's plan" widget (`goals.plan`) with the next planned tasks and a shortcut to start a focus session. Add it under Home widgets.

Tables `tasks` and `focus_sessions` (`supabase/migrations/20261222000001_tasks_focus.sql`). Deleting a goal or task keeps the rows and just unlinks them. Focus sessions can only be started and ended by their owner, even when Goals is shared with write access. Pure logic (placement, focus minutes, week of embers, climb stops, time left) is in `src/modules/goals/plan.ts` and unit-tested.

## Not yet (later phases)

The weekly review reveal, journal and year in pixels, money jars, library. See the design canvas for the look.

## Database update

Existing databases: run `supabase/setup/update-existing-database.sql` in the Supabase SQL editor (safe to re-run). New databases get it from `all-in-one.sql`.
