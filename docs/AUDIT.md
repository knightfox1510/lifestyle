# App audit, 22 Dec 2026

How it was tested: a local Supabase (all 50 migrations) with the production build of the app on top,
a test account filled with realistic data (5 weeks of weigh-ins, 4 weeks of lifting, 70 days of
wearable data, a week of meals, goals, tasks, jars, journal, chores, a medicine), then:

- every one of the 88 signed-in screens opened in a browser, checking HTTP status, page errors,
  console errors, server errors and text like `NaN` / `undefined` (all clean);
- the browser test suite (`e2e/`), for the first time ever: it had always been skipped in CI;
- the reminders engine run at 09:00, 13:00, 18:30, 19:00 and 21:30 against that data;
- the phone-widget API with a real token and every section;
- photo upload to the private bucket, the AI route without a key, and page timings.

## Fixed

| Problem | Effect | Fix |
| --- | --- | --- |
| The service worker reloaded the page the first time it took control | On a first visit, whatever you were tapping or typing was lost (it broke sign-in in the browser tests) | Reload only when a new version replaces an old one |
| Undo on a water log went through the bladder diary's permission check | With the bladder diary switched off, Undo did nothing but the toast still said "Undone" | Water undo deletes your own row directly |
| Every Undo toast said "Undone" whatever happened | A failed undo (offline, no permission) looked like it worked | The toast shows the error when an undo fails; the quick-log sheet puts the item back |
| Undo on a dose, deleting a task / chore / book, reopening a book, reopening a day, renaming the household, clearing a journal entry or reflection, undoing a copied meal | Failures were silent or reported as success | They now check the database result and say when it didn't work |
| Progress photos: a small PNG or a screenshot was uploaded as PNG | The private photo bucket only takes JPEG, so the upload failed | Photos are always converted to JPEG; formats the browser can't read get a clear message |
| Dates taken from UTC instead of your time zone (medical records "today", the health quick-log, lab form, vaccine "given on", and the AI's idea of today) | Between midnight and 5:30 am in India these used yesterday's date | They use your time zone (or the phone's date in forms) |
| Two migrations shared the version `20261115000001` | `supabase start` / `db push` refused to run | The widgets migration is now `20261115000002` (no change for databases set up with the SQL files) |
| The roadmap opened at January | In December the lanes looked empty | It opens with today in view |
| Body page protein days used 1.6 g/kg even when you'd set a protein goal | It disagreed with Food (128 g vs your 130 g) | Your own goal wins on both |
| Food's macro bars were squeezed beside the bigger fuel ring | Labels cut to "Pr…", "C…" | One column on phones |
| Journal: typing before the page finished loading | The text got mixed with the saved entry | The box waits until the page is ready |
| Today waited for the calendar, the year card and wearables one after another, with no limit on a slow calendar server | Slower Today, and a slow Outlook server could hold it up | They load together, and the calendar gives up after 2.5 s |
| Browser tests were brittle (labels matching several elements) | False failures | Exact labels; two new tests (water undo, logging lifts) |

CI now runs the browser tests on every push against a throwaway local Supabase (`e2e-local` job,
`supabase/config.toml`), so they're no longer skipped.

## Second pass: the open items

- **Every quick action now reports failure.** 72 server actions that returned nothing (deletes, archives,
  toggles, "mark done", widget layout, sharing settings, and more) now check the database result and
  return an error when it didn't work; deletes also check that a row was actually removed. The ~90
  buttons that used them as plain form actions now use `ActionForm` (`src/components/action-form.tsx`),
  which shows the error, or a connection message when the request can't be sent. The few client
  buttons that called them directly (watchlist progress and ratings, pantry staple and swipe-delete,
  packing ticks, "Start watching") check the result too.
- Checked live: deleting a set works; the same delete offline says "That didn't work. Check your
  connection"; deleting from a stale second tab says it may already be gone; archiving a jar works.
  A browser test covers the offline case.
- **Realtime** tested: two tabs on the grocery list, an item added in one shows up in the other
  without a reload.

## Still open

- **AI answers** need a Gemini key; only the "no key" path could be tested here.
- **Push delivery** needs the notification (VAPID) keys and a real phone; the reminders were tested up to
  the point of sending.
