# Planner (goals, tasks, focus, review, journal, jars, library, chores) — Phases 1 to 4

Hearth is growing from a tracker of your day into a planner for your year. Phase 1 added **goals** and put them on **Today**. Phase 2 added **tasks**, **time-blocking around your meetings** and a **focus timer**. Phase 3 added a **weekly review** and a **journal with a year in pixels**. Phase 4 adds **savings jars**, a **library** and **chores**.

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

## Phase 3: weekly review and journal

- **Weekly review** (`/plan/review`, the fourth Plan tab): a Monday-to-Sunday recap that reveals itself card by card. A headline (quiet, steady or big week), steps ticked, tasks done, focus minutes, any goals finished, the week's embers with the best day, the goals that moved, how the week felt (average mood, days written) and the steps due next week. Step back through earlier weeks with the arrows. At the bottom you can leave one win and what comes next; it is saved for that week.
  - A week is "what you did in your own time zone": a session at 1:30 am Monday in Kolkata counts for Monday even though it is still Sunday in UTC.
  - It is worked out from your goals, tasks, focus sessions, journal and check-ins on the fly. Nothing is stored except the reflection.
- **Journal** (`journal` module, `/journal`, on by default, in the Planner group next to Plan): one entry per day with a mood (rough to great) and a few words, with a rotating prompt to start from. Past days can be filled in or corrected; future days can't.
- **Year in pixels** (on the Journal screen): the year as twelve columns of days, each coloured by mood (warm for rough, green for great, a ring if you wrote something). Tap a day to open its entry. If you haven't set a mood in the journal for a day, the mood from your daily check-in is used. Shows days logged, average mood and your longest run.
- **Privacy:** the journal is marked sensitive, so it is private unless you share it (Settings → Sharing). Even with a write share, only you can write, edit or delete your journal entries and reflections: a partner can at most read. The data export includes tasks, focus sessions, journal entries and reflections.

Tables `journal_entries` and `weekly_reflections` (`supabase/migrations/20261223000001_journal_review.sql`). Pure logic (weeks, the review numbers, the pixel grid, the mood merge) is in `src/modules/goals/review.ts` and unit-tested.

## Phase 4: jars, library and chores

Three new modules, each on by default and switchable under Settings → Features. All three appear in the Planner row (Plan, Journal, Jars, Library) or the Family group (Chores), and as Home widgets.

- **Savings jars** (`jars`, `/jars`): a jar has a name, a target and an optional fill-by date. A jar can be personal (private unless you share Jars) or **shared** (both of you see it and add to it); only the person who made a jar can delete it, and ownership never changes.
  - You put money in with one tap (+1,000, +5,000, +10,000), a custom amount, or take some out (never more than is in the jar). **Amounts are typed by hand: Hearth never connects to a bank.**
  - From the last 90 days of net deposits it works out your pace, the date the jar fills at that pace, and, with a fill-by date, whether you're on track or what you'd need per month.
  - Each jar has a history page where entries can be removed, plus edit, put away and delete.
- **Library** (`library`, `/library`): books, courses and articles. Want to read → Reading → Finished. Log pages with +10, +25 or "now on page…"; reaching the last page finishes it. Shows percent, pages a day since you started and the day you'd finish. Finished items get a star rating and line up as spines on a shelf for the year. Private unless you share it. An item can be linked to a goal.
- **Chores** (`chores`, `/chores`): household chores shared by everyone in the household. A chore has how often it comes round, points (bigger jobs, more points) and who does it: whoever gets to it, or **we take turns** (the turn passes to the other person each time). Tap the circle to mark one done: it schedules the next time, awards the points and offers Undo. You can only record and undo your own. The top card shows each person's points for the week and whether it's nicely even.
- **Home widgets:** "Chores due" (`chores.due`) and "Reading now" (`library.now`). Add them under Home widgets.
- The data export includes jars (with their entries), library items, chores and the chore log.

Tables `jars`, `jar_entries`, `library_items`, `chores`, `chore_log` (`supabase/migrations/20261224000001_money_library_chores.sql`). Pure logic is in `src/modules/jars/logic.ts`, `src/modules/library/logic.ts` and `src/modules/chores/logic.ts`, all unit-tested.

## Not yet

A bank or UPI connection for jars (on purpose: not planned), recurring automatic jar deposits, and iPhone/Android widgets for the planner.

## Database update

Existing databases: run `supabase/setup/update-existing-database.sql` in the Supabase SQL editor (safe to re-run). New databases get it from `all-in-one.sql`.

## Reminders and the weekly summary

- **Notifications** (Settings → Notifications → "Plan and chores", on by default; run the SQL update to add the setting):
  - Morning, at your daily hour: steps due today or late (the most overdue first), otherwise "Plan your day" when tasks are waiting and none is planned. Chores due or late, only your turn's or anyone's.
  - Evening, 30 minutes after your "close your day" time: a journal prompt, only if nothing is written today.
  - Quiet hours are respected, and a closed day stops the evening prompt.
- **Weekly summary:** adds one planner line (steps ticked, tasks done, focus time, days journalled, chores points for you and your partner). The AI version is told to mention it among the wins.

## Year in review and goal templates

- **Year in review** (`/plan/recap?year=2027`, linked from Plan and Review): the climb, steps ticked, tasks done, focus time (sessions, days, best day, longest run), goals finished, the furthest-along goal, days journalled with the average and brightest mood (dates only, never text), books finished, money put into jars and chores points. Years with nothing show a gentle empty state. Logic is in `src/modules/goals/recap.ts`.
- **Goal templates:** twelve ready-made goals across the six life areas (`src/modules/goals/templates.ts`). They appear as chips above the Add a goal form and in the welcome step; picking one fills the form, which stays editable. The template text is English for now.

## Repeating tasks and subtasks

- **Repeat:** a task can repeat every day, on weekdays, every week or every month (Add a task → Repeats). When you tick it, the next copy appears with a due date that follows the old one (so "every Friday" stays on Fridays even if you tick it on Saturday) and always lands after today. It works the same from the Focus timer and the phone widget. A marker on the ticked task means ticking, unticking and ticking again never makes two copies.
- **Subtasks:** each task has a small list of steps, one level deep (a step can't have steps, and can't repeat). They tick and delete on their own, show as "2/3" on the task, and don't get planned into your day or counted twice in the review, recap and weekly summary. A repeating task's next copy starts without its steps.
- Run `supabase/setup/update-existing-database.sql` again to add the new task columns.

## Jar deposit reminders

A jar can carry a reminder day (1 to 28) and an optional suggested top-up amount, set from Edit jar. At the daily hour, under the "Plan and chores" notification setting, Hearth sends "Time to top up" on that day and one gentle follow-up three days later, and only while nothing has been put in that month since the reminder day. Shared jars remind both of you. The timing lives in `src/modules/jars/remind.ts`. Run the updated `update-existing-database.sql` for the new `jars.remind_day` and `jars.remind_amount` columns.

## Motion polish (all screens)

Shared in `globals.css` and `ui.tsx`, so every screen gets them without changes: screen blocks rise in one after another (`.page-rise`), progress bars grow from the left, whole-number stat tiles count up (`CountUp`), tappable cards lift on hover, ticked checkboxes pop, empty-state art drifts and page headers carry a soft accent glow. All of it is switched off by the reduced-motion setting.

A jar that is full shows a one-time confetti burst and a short "full" note the first time you open it on a device (`JarCelebrate`).

## Today hero

Today opens with `TodayHero` (`src/components/today/hero.tsx`): a sky tint that follows the hour (morning, afternoon, evening, night), the greeting and "things left", the day's score as a filling ring, and a streak flame that flickers while the streak is alive. Next up shows a count and rises in; overdue items get a red edge; Close your day has a swaying moon.

Hub tiles (Health, Me and the other landing screens, `HubGrid`) rise in a wave, carry a faint wash of their feature colour, lift on hover, tilt their icon and show a pulsing dot when a status needs attention.

## Warm blocks theme (the agreed mockup)

The whole app now uses the mockup's look: cream paper and ink (`--bg #f3eee3`, `--fg #14120f`; dusk browns in dark mode), Bricolage Grotesque for page titles and big numbers (`h1`, `.font-display`, titles end in an orange full stop), and bold colour blocks (`bg-blue`, `bg-yellow`, `bg-lilac`, `bg-orange`, `bg-green`, each with an `-ink` text colour). The bottom bar's active tab is a yellow pill.

Today follows the mockup screen: a sky header with hills and the sun (the moon after dark) and the date set big ("Mon. 21"), meetings and free time on the right; "The day, 8 to 20" strip with meetings, focus sessions, logs and a now bar; Next up as a green block with the action in yellow; then colour blocks for water (with a one-tap glass), meals, meds, check-in, focus and free time. "Simple bars" in Settings still swaps the blocks for bars.

### Mockup screens (Plan, Work, Review, Jars, Journal)

Shared pieces in `src/components/blocks.tsx`: `ScreenHero` (sky, hills or peaks with flags, a big title with an orange full stop; `inline` for a card), `Block` (a solid colour block), `InkCard` (the dark card with a yellow kicker; it re-points the theme colours so anything inside reads on ink) and `StatChips`. `ModuleShell` takes a `hero` that replaces the plain title on your own screens; `PathHero` and `PlanHero` show it only on a feature's main screen.

- Plan: "The year, in lanes." over peaks with flags; the roadmap first, then "Next milestones" as an ink card, then the mountain and goal cards.
- Work (Focus tab): this week's focus (lilac) stacked on meeting time from Outlook (blue, orange when a day has 5 hours or more), a "packed day" hint, and your active goals as colour blocks.
- Weekly review: a sky card with the week's headline, colour stat chips, finished goals as a green block, and next week as an ink card.
- Jars: "Fill the jars." with the first jar as a big yellow block (orange fill) and quick-add buttons under it; the other jars as colour blocks with their percentage.
- Journal: "{year}, in pixels." with the year's pixels first and today's entry below.
