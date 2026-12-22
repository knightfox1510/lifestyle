# Phone widgets: API contract

Hearth is a PWA, so widgets need a small native shell (iPhone: WidgetKit + App Intents, iOS 17+; Android: Jetpack Glance). The shell only talks to the endpoints below.

## Pairing

Settings → Phone widgets → **Pair this phone** makes a key (`hw_…`) for that phone. It is shown once; the server keeps only its SHA-256 hash. The page offers a link the widget app can register for:

    hearth-widget://pair?host=<https origin>&token=<hw_…>

Each person pairs their own phone, so a widget only ever shows its owner's day. Removing a phone (or switching its medicine-name setting) takes effect within a minute.

Per-phone **privacy**:
- `private` (default): medicine names and strengths are never sent. Doses arrive as `"Medicine"`.
- `full`: names and strengths are sent. On iOS mark them `.privacySensitive()` so they hide while the phone is locked.

Bladder diary data is never in the summary.

## Calls

All calls send `Authorization: Bearer hw_…`. Responses are `Cache-Control: private, no-store`. About 90 calls a minute per phone are allowed.

| Call | Purpose |
| --- | --- |
| `GET /api/widget/summary?sections=rings,next,arc,groceries` | Everything a widget draws. The slow extras are optional: leaving out `rings` skips the 400-day streak scan (`streak` is then `null`), and leaving out `groceries` skips the list query. Today's rings, next-up items and arc always come back, because they share one set of queries. |
| `POST /api/widget/water` `{ml, requestId?}` | Log water (50–1500 ml). `requestId` (a UUID you make per tap) makes a retry harmless. |
| `POST /api/widget/dose` `{medicineId, time:"HH:MM", status?:"taken"\|"skipped"}` | Take or skip one of today's scheduled doses. Repeating it is harmless. |
| `POST /api/widget/grocery` `{add, id?}` or `{toggle, checked}` | Add an item, or tick/untick one. |
| `POST /api/widget/step` `{id, done}` | Tick or untick a goal's step (yours, or a shared goal's). Ticking the last step finishes the goal; unticking one reopens it. |
| `POST /api/widget/task` `{id, done}` | Tick or untick one of your own planned tasks. |
| `POST /api/widget/chore` `{id, requestId?}` | Mark a household chore done today: logs the points, schedules the next time and hands on the turn. Repeating it the same day is harmless. |

Every POST replies `{ok: true, summary}` with the fresh summary for the blocks it touches (water and dose: `rings,next,arc`; grocery: `groceries`; step: `goals,plan`; task: `plan`; chore: `chores`), so a widget redraws from the reply without a second call.

### Summary (v1)

```json
{
  "v": 1, "generatedAt": "…Z", "refreshAt": "…Z",
  "date": "2026-12-18", "now": "14:20", "name": "Gaurav", "privacy": "private",
  "score": 55, "closed": false, "left": 3, "streak": 12,
  "rings": [{"k": "water", "v": 1250, "t": 2000, "p": 0.63}, {"k": "food", "v": 2, "t": 3, "p": 0.67}],
  "water": {"ml": 1250, "target": 2000, "behind": 0},
  "next": [
    {"kind": "dose", "medicineId": "…", "time": "13:00", "overdue": true, "label": "Medicine", "strength": null},
    {"kind": "water", "ml": 600, "target": 2000, "behind": 500},
    {"kind": "meal", "meal": "lunch"},
    {"kind": "check"}
  ],
  "arc": [{"t": "08:10", "k": "water"}, {"t": "13:15", "k": "food"}],
  "groceries": {"open": 6, "items": [{"id": "…", "name": "Tomatoes", "qty": null}]}
}
```

`refreshAt` is the next dose time if it is within 15 minutes, otherwise now + 15 minutes: use it as the timeline's next refresh. `rings` and `next` only include goals for modules the household has switched on. `streak` is `null` unless `rings` was requested.

### Optional sections

The default call returns `rings,next,arc,groceries`. These cost extra queries and are only built when named in `?sections=` (for example `?sections=rings,next,food,fitness`). Each is dropped when its module is switched off for the household.

| Section | Shape |
| --- | --- |
| `food` | `{kcal, goal, protein, proteinGoal, carbs, fat}` for today |
| `weight` | `{kg, target}` latest reading and goal |
| `steps` | `{day, steps, sleepMin, restingHr}` latest wearable day |
| `cooking` | `{plan: [{meal, title}], expiring: [{name, days}]}` |
| `fitness` | `{classes: [{id, name, time, status: done\|skipped\|null}]}` today's classes |
| `upcoming` | `[{kind, label, days}]` maintenance, documents, subscriptions, occasions, soonest first (max 8) |
| `goals` | `{pct, active, done, next: [{id, title, goal, area, days}]}` overall climb and the first open step of up to 4 active goals (`days` to its date, negative when late, `null` if undated) |
| `plan` | `{tasks: [{id, title, start, min, done, goal}], done, total, focusMin}` today's planned tasks in clock order, and minutes focused today |
| `chores` | `{due: [{id, name, emoji, points, days, turn: you\|them\|none}], weekYou, weekThem}` chores due today or late (max 6), and this week's points for you and everyone else |
| `jars` | `[{id, name, emoji, pct, saved, target, currency, shared}]` up to 4 live jars, fullest first. View only: there is no call that moves money |
| `reading` | `[{id, title, kind, pct, page, total}]` books and courses in progress (`pct` is `null` when the length is unknown) |

The planner sections follow their modules: `goals` and `plan` need Goals & planner, `chores` needs Chores, `jars` needs Savings jars, `reading` needs Library.

`private` mode only hides medicine names; weight, food, steps, goals, jars and books are shown as they are. Child, lab, bladder and other medical data are never in the widget API.

### Planned tasks in Next up (`?sections=tasks`)

Opt-in, because older apps read an unknown `next` kind as the check-in. With `tasks`, `next` is the same one list as Today: today's open planned tasks woven in by time as `{ kind: "task", id, title, start, overdue }` (up to 6 items in all). In `private` mode the title is just "Task". Ticking one uses `POST /api/widget/task`. The Android app asks for it from this version on.

### Recomp (`?sections=body`)

`body: { readiness, call, protein, proteinGoal, kgPerWeek, liftDays }`: readiness (0–100, from last night's wearable data, else null) with the day's call (`hard`, `normal`, `easy`), protein eaten today against the goal (or 1.6 g per kg of the latest weight), the 4-week weight trend in kg a week, and days with lifts logged this week. Numbers only. Dropped when Body is off. The Android **Recomp** widget draws it.

### Work calendar (`?sections=calendar`)

Only present when the person has connected an Outlook/Google ICS link in Settings → Work calendar. Shape: `{error, count, busyMin, level: free|light|busy|packed, inProgress, minutesToNext, events: [{title, start, end, allDay, online, tentative}], free: [{start, end}], tips: [string]}`.

- `events` hold meetings that haven't ended yet (all-day last, max 8). In `private` mode every title is `"Meeting"`; `full` shows real titles.
- `tips` are plain sentences about doses inside meetings, lunch gaps, long back-to-back runs with low water, workout clashes and heavy days. They never contain a meeting title or medicine name.
- The calendar fetch is capped at 3 s so a slow Outlook never slows the rest of the widget. On failure `error` is true and the app keeps its last good list. Ask for `fitness` too if you want workout clashes in `tips`.

`POST /api/widget/fitness` takes `{classId, status: "done"|"skipped"|null}` (null clears) and replies with a summary that includes `fitness`.

### Errors

| Status | Meaning | What the app should do |
| --- | --- | --- |
| 401 | Token wrong or removed | Show "pair again"; drop the key |
| 403 | Module off, or no longer in the household | Show a message |
| 409 | Household not set up yet | Ask them to open Hearth |
| 429 | Too many calls (`Retry-After`) | Back off |
| 503 | Temporary (`Retry-After`) | Keep the key, keep the last data, retry |

## Speed notes

- Skip `rings` and `groceries` when a widget doesn't show them.
- Token and profile are cached in memory for 60 s per server instance, so a warm call needs one round of database queries.
- The proxy skips the cookie session check on `/api/widget/*`.
- `last_used_at` is written after the response and at most every 10 minutes.

## Android app

`android/` is the Android widget app (Kotlin, Jetpack Glance, Android 12+). See `android/README.md` to build and install it.

## Work calendar setup

Settings → Work calendar takes an Outlook "published calendar" ICS link. The server stores it AES-GCM encrypted (needs `APP_ENCRYPTION_KEY`), allows only Outlook and Google calendar hosts, caps size and time, and never stores meetings (they live in memory for 5 minutes). If the organisation disables publishing, the next step is a Microsoft Graph sign-in, which needs tenant admin consent for `Calendars.Read`.
