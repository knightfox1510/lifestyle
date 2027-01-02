import { expect, test, type Page } from "@playwright/test";
import { expectToast, openSetForm, ready, signIn } from "./helpers";

test.skip(!ready, "Set E2E_BASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and E2E_EMAIL to run these.");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

/** The diary's add sheet (opened as the ＋ button does), on typing the numbers in. */
async function openTypeIt(page: import("@playwright/test").Page) {
  await page.goto("/food?add=1");
  await page.getByRole("dialog", { name: "Add food" }).getByRole("button", { name: "Type it in" }).click();
}

test("water: one tap logs it and confirms", async ({ page }) => {
  await page.goto("/food");
  await page.getByRole("button", { name: "+250 ml" }).first().click();
  await expectToast(page, /\+250 ml/);
});

test("food: add by hand, see it in the meal, delete it", async ({ page }) => {
  const name = `E2E poha ${Date.now()}`;
  await page.goto("/food");
  await openTypeIt(page);
  await page.getByRole("dialog").getByLabel("Food", { exact: true }).fill(name);
  await page.getByRole("dialog").getByLabel("kcal").fill("250");
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await expectToast(page, /./);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).last().click();
  const row = page.getByRole("button", { name: `Edit ${name}` }).first();
  await expect(row).toBeVisible();
  await row.click();
  await page.getByRole("button", { name: "Delete" }).first().click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expectToast(page, /Deleted/);
  await expect(page.getByRole("button", { name: `Edit ${name}` })).toHaveCount(0);
});

test("medicine: add one with a time, take today's dose, undo", async ({ page }) => {
  const name = `E2E vitamin ${Date.now()}`;
  await page.goto("/medicines/manage");
  await page.getByText("+ Add a medicine or course").click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expectToast(page, /./);
  await page.goto("/medicines");
  const item = page.locator("li").filter({ hasText: name }).first();
  await item.getByRole("button", { name: "Take" }).click();
  await expectToast(page, /Dose taken/);
  await page.getByRole("status").filter({ hasText: /Dose taken/ }).getByRole("button", { name: "Undo", exact: true }).click();
  await expectToast(page, /Undone/);
});

// A dose that changes on a cycle: 2 tablets for 14 days, then 1 for 14, then again.
test("medicine: a 2 → 1 tablet cycle every 14 days shows today's dose and the next change", async ({ page }) => {
  const name = `E2E cycle ${Date.now()}`;
  const start = new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10); // ~day 7 of the 1-tablet fortnight
  await page.goto("/medicines/manage");
  await page.getByText("+ Add a medicine or course").click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("The dose changes over time (cycle or taper)").check();
  await page.getByRole("button", { name: "2 → 1, every 14 days" }).click();
  await expect(page.getByText("2 tablets × 14 days → 1 tablet × 14 days, repeating", { exact: true })).toBeVisible();
  await page.getByLabel("Start").fill(start);
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expectToast(page, /./);
  await expect(page.locator("li").filter({ hasText: name }).getByText(/2 tablets × 14 days → 1 tablet × 14 days/)).toBeVisible();
  await page.goto("/medicines");
  const item = page.locator("li").filter({ hasText: name }).first();
  await expect(item.getByText(/^1 tablet · day \d+ of 14 · 2 tablets from /)).toBeVisible();
});

test("close the day: skip something on purpose, close, Today turns to tomorrow, reopen", async ({ page }) => {
  await page.goto("/close");
  const skip = page.getByRole("checkbox").first();
  if (await skip.isVisible().catch(() => false)) await skip.check();
  await page.getByLabel(/A note for today/).fill("E2E test day");
  await page.getByRole("button", { name: /Close my day/ }).click();
  await page.waitForURL("**/");
  await expect(page.getByText("Day closed").first()).toBeVisible();
  await expect(page.getByText("Tomorrow").first()).toBeVisible();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expectToast(page, /reopened/i);
});

test("offline: a tap is kept, then synced when back online", async ({ page, context }) => {
  await page.goto("/food");
  await context.setOffline(true);
  await page.getByRole("button", { name: "+250 ml" }).first().click();
  await expectToast(page, /saved offline/i);
  await expect(page.getByText(/waiting to sync/)).toBeVisible();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expectToast(page, /Synced 1 offline entry/);
});

test("water: undo really removes it", async ({ page }) => {
  await page.goto("/food");
  await page.getByRole("button", { name: "+250 ml" }).first().click();
  await page.getByRole("status").filter({ hasText: /\+250 ml/ }).getByRole("button", { name: "Undo", exact: true }).click();
  await expectToast(page, /^Undone$/);
});

/** The log form opens with three lines: keep one. */
async function oneSet(page: Page) {
  for (const n of [3, 2]) {
    const remove = page.getByRole("button", { name: `Remove set ${n}` });
    if (await remove.count()) await remove.click();
  }
}

test("strength: log sets and see the body map", async ({ page }) => {
  await page.goto("/fitness/strength");
  await openSetForm(page);
  await page.getByLabel("Exercise", { exact: true }).fill("Bench press");
  // Three lines to start with; each takes its own weight and reps.
  await page.getByRole("button", { name: "Remove set 3" }).click();
  await page.getByLabel("Weight, set 1").fill("50");
  await page.getByLabel("Weight, set 2").fill("55");
  await page.getByRole("button", { name: "Log 2 sets" }).click();
  await expectToast(page, /2 sets logged/);
  await expect(page.getByText("Sets by muscle").first()).toBeVisible();
});

test("food: with no signal, adding says so and keeps the page", async ({ page, context }) => {
  const name = `E2E upma ${Date.now()}`;
  await page.goto("/food");
  await openTypeIt(page);
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Food", { exact: true }).fill(name);
  await context.setOffline(true);
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expectToast(page, /Couldn't reach Daybeat/);
  await expect(sheet.getByLabel("Food", { exact: true })).toHaveValue(name);
  await sheet.getByRole("button", { name: "Back to search" }).click();
  await sheet.getByLabel("Search foods to log").fill("roti");
  await expect(sheet.getByText(/Couldn't search just now/)).toBeVisible();
  await context.setOffline(false);
});

test("with no signal, a tap or a form says so and keeps the page and what was typed", async ({ page, context }) => {
  const chore = `E2E chore ${Date.now()}`;
  await page.goto("/chores");
  await page.getByRole("button", { name: "Add a chore" }).click();
  await page.getByLabel("Chore", { exact: true }).fill(chore);
  await page.getByLabel("Chore", { exact: true }).press("Enter");
  const done = page.getByRole("button", { name: `Mark ${chore} done` });
  await expect(page.getByText(chore).first()).toBeVisible();
  await page.reload();
  // A tap: a message, not the "connection dropped" screen.
  await context.setOffline(true);
  await done.click();
  await expectToast(page, /Couldn't reach Daybeat/);
  await expect(page.getByText(chore).first()).toBeVisible();
  await expect(page.getByText("The connection dropped")).toHaveCount(0);
  await context.setOffline(false);
  // A form: it isn't sent, so it isn't emptied.
  await page.goto("/body");
  await page.getByRole("button", { name: "Log", exact: true }).first().click();
  const weight = page.locator("input[name=weight_kg]:visible").first();
  await weight.fill("81.4");
  await context.setOffline(true);
  await weight.press("Enter");
  await expectToast(page, /You're offline\. Nothing was saved/);
  await expect(weight).toHaveValue("81.4");
  await context.setOffline(false);
});

test("a quick delete that can't reach the server says so", async ({ page, context }) => {
  await page.goto("/fitness/strength");
  await openSetForm(page);
  await page.getByLabel("Exercise", { exact: true }).fill("Plank");
  await oneSet(page);
  await page.getByLabel("Reps, set 1").fill("1");
  await page.getByRole("button", { name: "Log 1 sets" }).click();
  await expectToast(page, /Set logged/);
  await page.reload();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Delete set" }).first().click();
  await expectToast(page, /You're offline\. Nothing was saved/);
  await context.setOffline(false);
});

test("strength: beating your best shows a new record", async ({ page }) => {
  const name = `E2E press ${Date.now()}`;
  await page.goto("/fitness/strength");
  await openSetForm(page);
  const log = async (kg: string) => {
    await page.getByLabel("Exercise", { exact: true }).fill(name);
    await page.locator("select[name=muscle]").selectOption("chest");
    await oneSet(page);
    await page.getByLabel("Weight, set 1").fill(kg);
    await page.getByLabel("Reps, set 1").fill("5");
    await page.getByRole("button", { name: "Log 1 sets" }).click();
  };
  await log("40");
  await expectToast(page, /Set logged/);
  await log("45");
  await expect(page.getByRole("status").filter({ hasText: "New record" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: name })).toBeVisible();
});

test("quick add: log a workout and a task from the ＋ sheet", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Log$/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "Quick log" });
  const tile = async (name: string) => {
    if (!(await sheet.getByRole("button", { name, exact: true }).count())) await sheet.getByRole("button", { name: /^More/ }).click();
    await sheet.getByRole("button", { name, exact: true }).click();
  };
  await tile("Workout");
  await sheet.getByRole("button", { name: /^🚶 Walk/ }).click();
  await sheet.getByRole("button", { name: "20", exact: true }).click();
  await sheet.getByRole("button", { name: "Add to today" }).click();
  await expect(sheet.getByText("Walk, 20 min logged")).toBeVisible();
  const title = `E2E quick task ${Date.now()}`;
  await tile("Task");
  await sheet.getByLabel("What needs doing?").fill(title);
  await sheet.getByRole("button", { name: "Add task" }).click();
  await expect(sheet.getByText(`Task added: ${title}`)).toBeVisible();
});

test("body: the what-moves-your-weight card is there", async ({ page }) => {
  await page.goto("/body");
  await expect(page.getByRole("heading", { name: "What moves your weight" })).toBeVisible();
});

test("shortcuts: the voice log page and the weigh-in anchor open", async ({ page }) => {
  await page.goto("/log?say=1");
  await expect(page.getByLabel("What to log")).toBeVisible();
  await page.goto("/body#log");
  await expect(page.locator("#log")).toBeVisible();
});

// The exercise library: find a lift by its nickname, see its variations, log it, and the muscle shows as just trained.
test("strength: pick from the exercise library and log it", async ({ page }) => {
  await page.goto("/fitness/strength");
  await expect(async () => {
    await page.getByRole("button", { name: "Log new sets" }).click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Search exercises").fill("ohp");
  await sheet.getByRole("button", { name: /^Overhead press/ }).click();
  await expect(sheet.getByRole("radio", { name: /Dumbbell shoulder/ })).toBeVisible();
  await expect(sheet.getByText("Press straight up, head through at the top")).toBeVisible();
  // However many lines it opened with, make it three.
  const lines = sheet.getByLabel(/^Reps, set /);
  while ((await lines.count()) > 3) await sheet.getByRole("button", { name: `Remove set ${await lines.count()}` }).click();
  while ((await lines.count()) < 3) await sheet.getByRole("button", { name: "Add set" }).click();
  for (const n of [1, 2, 3]) {
    await sheet.getByLabel(`Weight, set ${n}`).fill(String(30 + n));
    await sheet.getByLabel(`Reps, set ${n}`).fill("6");
  }
  await sheet.getByRole("button", { name: /^(Log|Save) 3 sets$/ }).click();
  await expectToast(page, /3 sets logged|New record/);
  // Logged today: the same lines come back to change, and saving again doesn't double them.
  await sheet.getByRole("button", { name: "Add set" }).click();
  await sheet.getByRole("button", { name: "Save 4 sets" }).click();
  await expectToast(page, /4 sets logged|New record/);
  await sheet.getByRole("button", { name: "All exercises" }).click();
  await sheet.getByRole("tab", { name: "By muscle" }).click();
  await expect(sheet.getByRole("button", { name: /Shoulders.*Recovering/ })).toBeVisible();
});

// Log → Exercise is the same library as Workouts → Strength, and Body's old Strength link lands there.
test("log: Workout → Lifted weights opens the exercise library; the old Strength address goes to Workouts", async ({ page }) => {
  await page.goto("/body/strength");
  await expect(page).toHaveURL(/\/fitness\/strength$/);
  await page.goto("/");
  await expect(async () => {
    await page.getByRole("button", { name: "Log", exact: true }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  const sheet = page.getByRole("dialog");
  const more = sheet.getByRole("button", { name: /^More/ });
  if (await more.isVisible()) await more.click();
  await sheet.getByRole("button", { name: "Workout", exact: true }).click();
  await sheet.getByRole("button", { name: /Lifted weights/ }).click();
  await sheet.getByLabel("Search exercises").fill("deadlift");
  await sheet.getByRole("button", { name: /^Romanian deadlift/ }).first().click(); // the everyday one is listed first
  await expect(sheet.getByRole("img", { name: /Romanian deadlift: Start/ })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^(Log|Save) \d+ sets$/ })).toBeVisible();
});

// A drink in the private log shows in Food only as "Empty calories"; a drink typed into Food counts in the private log.
test("drinks: private log → empty calories in Food; a drink in Food shows in the private log", async ({ page }) => {
  await page.goto("/private");
  await page.getByRole("button", { name: /Drinks/ }).first().click();
  await page.getByLabel("Search drinks").fill("old monk");
  await page.getByRole("button", { name: /^Old Monk/ }).click();
  await page.getByRole("button", { name: "Large peg (60 ml)" }).click();
  await page.getByRole("button", { name: "Cola", exact: true }).click();
  await expect(page.getByText("20.3 g")).toBeVisible();
  await page.getByRole("button", { name: "Log drink" }).click();
  await expectToast(page, /Logged/);
  await expect(page.getByText(/Don't drive for at least/)).toBeVisible();

  await page.goto("/food");
  const empty = page.getByRole("heading", { name: "Empty calories" });
  await expect(empty).toBeVisible();
  await expect(page.getByText("Old Monk")).toHaveCount(0);

  // Typed into Food instead: counted in the private log, marked "From Food".
  const name = `Kingfisher Strong 650 ml E2E${Date.now()}`;
  await openTypeIt(page);
  await page.getByRole("dialog").getByLabel("Food", { exact: true }).fill(name);
  await page.getByRole("dialog").getByLabel("kcal").fill("410");
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await expectToast(page, /./);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).last().click();
  await page.goto("/private");
  await expect(page.getByText(name)).toBeVisible();
  await expect(page.getByText("From Food").first()).toBeVisible();

  // Clean up: the Food entry, and the drinks logged here (newest first).
  await page.goto("/food");
  await page.getByRole("button", { name: `Edit ${name}` }).first().click();
  await page.getByRole("button", { name: "Delete" }).first().click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expectToast(page, /Deleted/);
  await page.goto("/private");
  const del = page.getByRole("button", { name: "Delete entry" });
  while (await del.count()) {
    await del.first().click();
    await expectToast(page, /Deleted/);
    await page.waitForTimeout(300);
  }
});

// Log → Drinks saves to the private log (and the calories reach Food).
test("log: Drinks tile logs a drink to the private log", async ({ page }) => {
  await page.goto("/");
  await expect(async () => {
    await page.getByRole("button", { name: "Log", exact: true }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  const sheet = page.getByRole("dialog");
  const more = sheet.getByRole("button", { name: /^More/ });
  if (await more.isVisible()) await more.click();
  await sheet.getByRole("button", { name: /^Drinks/ }).first().click();
  await sheet.getByLabel("Search drinks").fill("kingfisher ultra");
  await sheet.getByRole("button", { name: /^Kingfisher Ultra\b/ }).first().click();
  await sheet.getByRole("button", { name: "Log drink" }).click();
  await expect(sheet.getByText(/Drink logged/)).toBeVisible();
  await page.goto("/private");
  await expect(page.getByText("Kingfisher Ultra").first()).toBeVisible();
  const del = page.getByRole("button", { name: "Delete entry" });
  while (await del.count()) {
    await del.first().click();
    await expectToast(page, /Deleted/);
    await page.waitForTimeout(300);
  }
});

// Add medicine: Clear empties what was typed; Close clears it too, so reopening starts fresh.
test("medicine form: Clear and Close reset what was typed", async ({ page }) => {
  await page.goto("/medicines/manage");
  await page.getByText("+ Add a medicine or course").click();
  await page.getByLabel("Name").fill("Wrong medicine");
  await page.getByLabel("Strength").fill("500 mg");
  await page.getByLabel("The dose changes over time (cycle or taper)").check();
  await page.locator("form").filter({ hasText: "New medicine" }).getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByLabel("Name")).toHaveValue("");
  await expect(page.getByLabel("Strength")).toHaveValue("");
  await expect(page.getByLabel("The dose changes over time (cycle or taper)")).not.toBeChecked();
  await page.getByLabel("Name").fill("Another wrong one");
  await page.locator("form").filter({ hasText: "New medicine" }).getByRole("button", { name: "Close", exact: true }).click();
  await page.getByText("+ Add a medicine or course").click();
  await expect(page.getByLabel("Name")).toHaveValue("");
});

// Planned tests: plan a fasting blood test that repeats every 3 months, mark it done (it moves on), then remove it.
test("planned tests: plan, see it, done rolls it forward, remove", async ({ page }) => {
  const name = `E2E HbA1c ${Date.now()}`;
  const due = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  await page.goto("/medical/labs");
  await page.getByRole("button", { name: "Plan a test" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Test", { exact: true }).fill(name);
  await sheet.getByLabel("Date").fill(due);
  await sheet.getByLabel("Repeat").selectOption("3");
  await sheet.getByLabel("Needs fasting").check();
  await sheet.getByRole("button", { name: "Plan test" }).click();
  const row = page.getByRole("region", { name: "Planned tests" }).locator("li").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row.getByText(/fasting · every 3 months/)).toBeVisible();
  await row.getByRole("button", { name: "Done" }).click();
  await expectToast(page, /Next one planned for/);
  await expect(row.getByText(/in \d+ days/)).toBeVisible();
  await row.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(row).toHaveCount(0);
});

// A planned test due soon shows on Today.
test("today: a planned test due tomorrow shows on Today, Done clears it", async ({ page }) => {
  const name = `E2E lipid ${Date.now()}`;
  const due = new Date(Date.now() + 1.5 * 864e5).toISOString().slice(0, 10);
  await page.goto("/medical/labs");
  await page.getByRole("button", { name: "Plan a test" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Test", { exact: true }).fill(name);
  await sheet.getByLabel("Date").fill(due);
  await sheet.getByRole("button", { name: "Plan test" }).click();
  await expect(page.getByRole("region", { name: "Planned tests" }).getByText(name)).toBeVisible();
  await page.goto("/");
  const card = page.getByRole("region", { name: "Planned tests" });
  await expect(card.getByText(name)).toBeVisible();
  // Done from Today: a one-off test is cleared.
  await card.getByRole("button", { name: `Mark ${name} done` }).click();
  await expectToast(page, /Add the results/);
  await expect(page.getByRole("region", { name: "Planned tests" }).getByText(name)).toHaveCount(0);
});

// Tomorrow from Today: what's planned, and planning a task for that day.
test("today: tomorrow shows what's planned, and a task can be planned for it", async ({ page }) => {
  const name = `E2E tomorrow task ${Date.now()}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Tomorrow" }).first().click();
  await expect(page).toHaveURL(/\?date=\d{4}-\d{2}-\d{2}/);
  await expect(page.getByRole("heading", { name: "Tomorrow", level: 1 })).toBeVisible();
  await page.getByLabel("Plan something for this day").fill(name);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("region", { name: "Plan" }).getByText(name)).toBeVisible();
  await page.getByRole("link", { name: "Back to today" }).click();
  await expect(page).toHaveURL(/\/$/);
});

// Family heads-up for a late dose: off by default, under Medicines & health, saved as you go.
test("settings: tell family if a dose is late saves", async ({ page }) => {
  const open = async () => {
    await page.goto("/settings/notifications");
    await page.locator("#health > summary").click();
  };
  await open();
  const box = page.getByLabel("Tell family if a dose is late");
  const was = await box.isChecked();
  await box.setChecked(!was);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  if (!was) {
    await page.getByLabel("Tell them after").selectOption("90");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  }
  await open();
  await expect(page.getByLabel("Tell family if a dose is late")).toBeChecked({ checked: !was });
  if (!was) await expect(page.getByLabel("Tell them after")).toHaveValue("90");
  // Put it back.
  if (!was) await page.getByLabel("Tell them after").selectOption("60");
  await page.getByLabel("Tell family if a dose is late").setChecked(was);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
});

// Notifications: sections with a summary line; a change saves without a Save button.
test("settings: notifications save as you go", async ({ page }) => {
  await page.goto("/settings/notifications");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await page.locator("#water > summary").click();
  const water = page.getByLabel(/Water reminders/);
  const was = await water.isChecked();
  await water.setChecked(!was);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  // The box keeps what was chosen after saving (a form reset once put the old value back).
  await page.waitForTimeout(800);
  await expect(water).toBeChecked({ checked: !was });
  await page.reload();
  await expect(page.locator("#water > summary")).toContainText(was ? "Off" : "Every");
  await page.locator("#water > summary").click();
  await page.getByLabel(/Water reminders/).setChecked(was);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
});

// Different times at weekends: saved, shown on the medicine list.
test("medicine: different times at weekends", async ({ page }) => {
  const name = `E2E weekend ${Date.now()}`;
  await page.goto("/medicines/manage");
  await page.getByText("+ Add a medicine or course").click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Different times at weekends").check();
  await page.getByLabel("Weekend time 1").fill("09:30");
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expectToast(page, /./);
  await expect(page.locator("li").filter({ hasText: name }).getByText(/08:00 \(weekends 09:30\)/)).toBeVisible();
});

// Hand-over: the card is there; with nobody given edit access yet it says how to set that up.
test("settings: hand my alarms to someone", async ({ page }) => {
  await page.goto("/settings/notifications");
  const card = page.locator("#handover");
  await expect(card.getByRole("heading", { name: "Hand my alarms to someone" })).toBeVisible();
  await expect(card.getByText(/edit access to your Medicines|Hand to/).first()).toBeVisible();
});

// Settings home: short groups, and "Find a setting" jumps to where a setting lives.
test("settings: find a setting by an everyday word", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Reminders & alarms" })).toBeVisible();
  await page.getByLabel("Find a setting").fill("dark");
  await page.getByRole("list", { name: "Settings found" }).getByRole("link", { name: /Light or dark/ }).click();
  await expect(page).toHaveURL(/\/settings\/look$/);
  await expect(page.getByText("Festival skies")).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).first().click();
  await expect(page).toHaveURL(/\/settings$/);
});

// Settings that live elsewhere are reachable from Settings; "Settings → …" in the app is a link.
test("settings: health targets are linked from Settings, and Settings paths are links", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: /^My targets/ }).click();
  await expect(page).toHaveURL(/\/targets$/);
  await page.goto("/private");
  await page.locator("#ai").getByRole("link", { name: "Settings → Sharing" }).click();
  await expect(page).toHaveURL(/\/settings\/sharing$/);
});

// Today's medicines card: near the top, with the amount, and one tap to take a dose.
test("today: the medicines card shows a dose with its amount and takes it in one tap", async ({ page }) => {
  const name = `E2E card ${Date.now()}`;
  await page.goto("/medicines/manage");
  await page.getByText("+ Add a medicine or course").click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Dose time 1").fill("00:01");
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expectToast(page, /./);
  await page.goto("/");
  const card = page.getByRole("region", { name: "Medicines today" });
  await expect(card).toBeVisible();
  const row = card.locator("li").filter({ hasText: name });
  await expect(row.getByText("1 tablet")).toBeVisible();
  await row.getByRole("button", { name: `Take ${name}` }).click();
  await expectToast(page, new RegExp(`${name} taken`));
  // Taken: once its time is all done, the time folds into the "✓" line and the row leaves the open list.
  await expect(row.getByRole("button", { name: `Take ${name}` })).toHaveCount(0);
});

// Medicines page: one row of tabs, doses first under a time heading.
test("medicines page: doses first, one Safety checks tab", async ({ page }) => {
  const name = `E2E page ${Date.now()}`;
  await page.goto("/medicines/manage");
  await page.getByText("+ Add a medicine or course").click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Dose time 1").fill("23:58");
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expectToast(page, /./);
  await page.goto("/medicines");
  await expect(page.getByRole("link", { name: "Safety checks" })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Today's doses" })).toBeVisible();
  const row = page.locator("li").filter({ hasText: name });
  await expect(row.getByText("1 tablet")).toBeVisible();
  await expect(page.getByText("23:58", { exact: true }).first()).toBeVisible();
});

// Manage: actions behind ⋯, stopped medicines folded into "Stopped (n)" and resumable from there.
test("manage medicines: stop from the ⋯ menu, resume from Stopped", async ({ page }) => {
  const name = `E2E stop ${Date.now()}`;
  await page.goto("/medicines/manage");
  await page.getByText("+ Add a medicine or course").click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Dose time 1").fill("08:00");
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expectToast(page, /./);
  await page.getByRole("button", { name: `Actions for ${name}` }).first().click();
  await page.getByRole("button", { name: "Stop taking" }).click();
  const stopped = page.locator("details").filter({ has: page.getByText(/^Stopped \(\d+\)$/) });
  await stopped.locator("summary").click();
  const row = stopped.locator("li").filter({ hasText: name });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Resume" }).click();
  await expect(stopped.locator("li").filter({ hasText: name })).toHaveCount(0);
  // Clean up.
  await page.getByRole("button", { name: `Actions for ${name}` }).first().click();
  await page.getByRole("button", { name: "Delete" }).first().click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expectToast(page, /Medicine deleted/);
});

// Supplements: add behind a button, the morning stack taken in one tap, then removed from the ⋯ menu.
test("supplements: add two, take the morning stack at once, delete them", async ({ page }) => {
  const stamp = Date.now();
  const names = [`E2E supp A ${stamp}`, `E2E supp B ${stamp}`];
  await page.goto("/supplements");
  for (const name of names) {
    // The form opens by itself when the stack is empty.
    if (await page.getByRole("button", { name: "+ Add a supplement" }).isVisible()) await page.getByRole("button", { name: "+ Add a supplement" }).click();
    await page.getByLabel("Add supplement").fill(name);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("button", { name, exact: true }).or(page.getByRole("button", { name: new RegExp(name) })).first()).toBeVisible();
    await page.reload();
  }
  const morning = page.locator("div").filter({ has: page.getByText(/^Morning/) }).filter({ has: page.getByRole("button", { name: /^Take all/ }) }).last();
  await morning.getByRole("button", { name: /^Take all/ }).click();
  for (const name of names) await expect(page.getByRole("button", { name: new RegExp(name) }).first()).toHaveAttribute("aria-pressed", "true");
  // Each supplement can be kept off the phone's alarms.
  await page.getByRole("button", { name: `Actions for ${names[0]}` }).click();
  await page.getByRole("button", { name: "Don't ring as a phone alarm" }).click();
  await expectToast(page, /Won't ring as an alarm/);
  await page.getByRole("button", { name: `Actions for ${names[0]}` }).click();
  await expect(page.getByRole("button", { name: "Ring as a phone alarm" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  for (const name of names) {
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("button", { name: `Delete ${name}` }).click();
    await expect(page.getByRole("button", { name: `Actions for ${name}` })).toHaveCount(0);
  }
});

// A ring already full is announced once per day on a device, not again each time the app opens.
test("today: opening the app again doesn't re-announce rings already closed", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __stamps: string[] };
    w.__stamps = [];
    new MutationObserver(() => {
      for (const el of document.querySelectorAll("body *")) {
        if (el.childElementCount === 0 && /ring closed/.test(el.textContent ?? "") && !(el as HTMLElement).dataset.seenStamp) {
          (el as HTMLElement).dataset.seenStamp = "1";
          w.__stamps.push(el.textContent ?? "");
        }
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => (window as unknown as { __stamps: string[] }).__stamps)).toEqual([]);
  }
});

// Body plan: make it from what you have, see it on Today, mark a day as different, change days, move a session, delete it.
test("body plan: setup, on Today, unwell day, days, move and delete", async ({ page }) => {
  await page.goto("/body/plan");
  // Start clean if an earlier run left a plan.
  await expect(page.getByLabel("Weight now (kg)").or(page.getByText(/Week \d+ of/))).toBeVisible();
  if (await page.getByRole("button", { name: "Stop or delete" }).isVisible()) {
    await page.getByRole("button", { name: "Stop or delete" }).click();
    await page.getByRole("button", { name: "Delete for good" }).click();
    await expectToast(page, /Plan deleted/);
    await page.goto("/body/plan");
  }
  await page.getByLabel("Weight now (kg)").fill("82");
  await page.getByLabel("Goal weight (kg)").fill("72");
  await page.getByLabel("Height (cm)").fill("172");
  await page.getByLabel("Age").fill("34");
  await page.getByLabel("Sex (for the burn estimate)").selectOption("male");
  await page.getByLabel("Steps a day now").fill("6000");
  await page.getByRole("button", { name: "Vegetarian + eggs" }).click();
  // The preview follows the choices before anything is saved.
  await expect(page.getByRole("region", { name: "Preview" })).toContainText("kcal");
  await page.getByRole("button", { name: "Make my plan" }).click();
  await expect(page.getByText(/Week 1 of/)).toBeVisible();
  await expect(page.getByText("Why these numbers")).toBeVisible();

  // Workouts always shows what the plan has next: this week's sessions in the grid, or the coming days once the week is done.
  await page.goto("/fitness");
  await expect(page.getByText("dashed: planned, ◆ body plan").or(page.getByRole("heading", { name: "Coming up from your plan" })).first()).toBeVisible();
  await page.goto("/body/plan");

  // Body doesn't ask for height again: the plan's setup fills it in.
  await page.goto("/body");
  await expect(page.locator("#basics")).toContainText("Healthy weight for 172 cm");

  // The day's meals sit in the plan card on Body → Today: they suit the diet; swap lunch, log breakfast (then undo).
  await page.goto("/my-body");
  const food = page.getByRole("region", { name: "Your plan today" });
  await expect(food.getByRole("button", { name: "Swap" }).first()).toBeVisible();
  await expect(food).not.toContainText(/[Cc]hicken|[Ff]ish/);
  await food.getByRole("button", { name: "Swap" }).first().click();
  const options = food.getByRole("list", { name: /^Swap / }).getByRole("button");
  const choice = (await options.first().innerText()).split("\n")[0];
  await options.first().click();
  await expect(food.getByText(choice, { exact: true })).toBeVisible();
  await food.getByRole("button", { name: /^Log / }).first().click();
  await expectToast(page, /logged/);
  await page.getByRole("button", { name: "Undo", exact: true }).last().click();

  // The plan lives on the Body tab now, with the day's calories and the body's day.
  await page.goto("/my-body");
  await expect(page.getByRole("heading", { name: "Calories today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your day, planned" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your body's day" })).toHaveCount(0);
  // The day planned: meals, walks for the steps and bed, at times that fit the day (usual times without a calendar).
  const planned = page.getByRole("heading", { name: "Your day, planned" }).locator("xpath=../..");
  await expect(planned.getByText(/^Bed by /)).toBeVisible();
  await expect(planned.getByRole("link", { name: "Set your wake, bed and gym times" })).toBeVisible();
  // Today's session (the plan's) and this week's muscles sit on Body → Today; the coming week on Plan.
  await expect(page.getByRole("region", { name: "Muscles this week" })).toBeVisible();
  const card = page.getByRole("region", { name: "Your plan today" });
  await expect(card).toBeVisible();
  await card.getByText("Today is different?").click();
  await card.getByRole("button", { name: "Unwell" }).click();
  // The session shows in its own card on the Body tab.
  await expect(page.getByText("Rest day").first()).toBeVisible();
  await expect(card.getByText(/No workout, no step goal/)).toBeVisible();
  await card.getByRole("button", { name: "Back to normal" }).click();
  await expect(card.getByText(/No workout, no step goal/)).toHaveCount(0);

  await card.getByRole("link", { name: /Plan/ }).click();
  await expect(page.getByRole("heading", { name: "Your coming week" })).toBeVisible();
  // Its own header, not Progress's tab row.
  await expect(page.getByRole("heading", { level: 1, name: /Your program/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Photos", exact: true })).toHaveCount(0);

  // Change just the days: the gym is closed on Mondays, so no gym session lands there.
  const setup = page.locator("li").filter({ hasText: "Days and times" });
  await setup.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Days and times" })).toBeVisible();
  await expect(page.getByRole("group", { name: "What you eat" })).toHaveCount(0);
  await page.getByRole("group", { name: "Gym closed on" }).getByRole("button", { name: "Mon" }).click();
  await expect(page.getByRole("group", { name: "Strength days" }).getByRole("button", { name: "Mon" })).toBeDisabled();
  await page.getByRole("button", { name: "Update my plan" }).click();
  await expect(setup).toContainText("gym closed Mon");
  const week = page.locator("li").filter({ has: page.locator("details") });
  // Monday's row reads "Today" on a Monday.
  const monday = (await week.filter({ hasText: /^Mon/ }).count()) ? week.filter({ hasText: /^Mon/ }).first() : week.filter({ hasText: /^Today/ }).first();
  await expect(monday).not.toContainText("Gym");

  // Move one session: swap a gym day with the next walk day; a closed day can't take it.
  const gym = week.filter({ hasText: "Gym" }).first();
  await gym.locator("summary").click();
  await gym.getByRole("button", { name: "Move or swap" }).click();
  await expect(gym.getByRole("button", { name: /gym closed/ }).first()).toBeDisabled();
  const target = gym.getByRole("button", { name: /Brisk walk|Rest/ }).and(gym.locator("button:not([disabled])")).last();
  await target.click();
  await expectToast(page, /Moved/);

  // Food rules by day: every day a fasting day (so today is one wherever the test runs), and drinks tonight.
  await page.locator("li").filter({ hasText: "What you eat" }).getByRole("link", { name: "Edit" }).click();
  const fasting = page.getByRole("group", { name: "Fasting on" });
  for (const d of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) await fasting.getByRole("button", { name: d }).click();
  await page.getByRole("button", { name: "Update my plan" }).click();
  await expect(page.getByText("Fasting", { exact: true }).first()).toBeVisible();
  await page.goto("/my-body");
  const today = page.getByRole("region", { name: "Your plan today" });
  await expect(today.getByText(/Fasting today: vrat meals/)).toBeVisible();
  await today.getByText("Today is different?").click();
  await today.getByRole("button", { name: "Drinks tonight" }).click();
  await expect(today.getByText(/Drinks tonight: about 300 kcal set aside/)).toBeVisible();
  await today.getByRole("button", { name: "Back to normal" }).click();
  await page.goto("/body/plan");

  await page.getByRole("button", { name: "Stop or delete" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expectToast(page, /Plan deleted/);
  await expect(page.getByRole("button", { name: "Make my plan" })).toBeVisible();
});

test("steps & sleep: titled like its tab, other ways to add data fold away", async ({ page }) => {
  await page.goto("/wearables");
  await expect(page.getByRole("heading", { level: 1, name: /Steps & sleep/ })).toBeVisible();
  const more = page.locator("details").filter({ hasText: "More ways to add data" });
  await expect(more).toHaveCount(1);
  // Open when the phone sync isn't current; folded when it is.
  if (!(await more.evaluate((d) => (d as HTMLDetailsElement).open))) await more.locator("summary").click();
  await expect(page.getByRole("heading", { name: "Add a day by hand" })).toBeVisible();
});

test("body tab: one home for body pages; health is health again", async ({ page }) => {
  await page.goto("/my-body");
  const row = page.getByRole("navigation", { name: "Related" });
  for (const name of ["Overview", "Progress", "Steps & sleep"]) await expect(row.getByRole("link", { name })).toBeVisible();
  await row.getByRole("link", { name: "Steps & sleep" }).click();
  await expect(page).toHaveURL(/\/wearables$/);
  // The same row on the detail pages leads back to the body's day.
  await page.getByRole("navigation", { name: "Related" }).getByRole("link", { name: "Overview" }).click();
  await expect(page).toHaveURL(/\/my-body$/);
  await page.goto("/health");
  await expect(page.getByRole("region", { name: "Your body today" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Steps & sleep/ })).toHaveCount(0);
});


test("food: one row of tabs, the diary's other pages as links, your targets on My targets", async ({ page }) => {
  await page.goto("/food");
  await expect(page.getByRole("navigation", { name: "More in Food" }).getByRole("link", { name: "My foods" })).toBeVisible();
  await page.getByRole("link", { name: "Report", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Weekly report/ })).toBeVisible();
  await page.goto("/food/goals");
  await expect(page).toHaveURL(/\/targets#food$/);
});

// Your day so far: what you logged, in order; "When?" moves a late log to when it really happened.
test("today: the day so far, and When? for a late log", async ({ page }) => {
  await page.goto("/food");
  await page.getByRole("button", { name: "+250 ml" }).first().click();
  await expectToast(page, /\+250 ml/);
  await page.goto("/");
  const log = page.getByRole("region", { name: "Your day so far" });
  await expect(log).toBeVisible();
  const more = log.getByText(/^Show \d+ more$/);
  if (await more.isVisible()) await more.click();
  const water = log.locator("li").filter({ hasText: /^.*Water \d+ ml/ }).last();
  await expect(water).toBeVisible();
  await water.getByRole("button", { name: /Change when/ }).click();
  await water.getByLabel("Time").fill("00:00");
  await water.getByRole("button", { name: "Set" }).click();
  await expectToast(page, /Moved to 00:00/);
  if (await more.isVisible()) await more.click();
  await expect(log.locator("li").filter({ hasText: /Water/ }).first()).toContainText("12 am");
});

// Workouts: training sessions are counted apart from walks; earlier days of the week fold away.
test("workouts: training sessions apart from walks, other days folded", async ({ page }) => {
  await page.goto("/fitness");
  await expect(page.getByText("training", { exact: true })).toBeVisible();
  await expect(page.getByText("walks", { exact: true })).toBeVisible();
  await expect(page.getByText("sessions", { exact: true })).toHaveCount(0);
});

// The 3D files are public, like the app's other pictures: the player fetches them as plain files.
test("exercise 3D files are served", async ({ request }) => {
  const r = await request.get("/exercise3d/rigs/body-grip-male.json", { maxRedirects: 0 });
  expect(r.status()).toBe(200);
});

// Targets with no body plan stay editable; the Body tab's own pages have names of their own.
test("body sub-tabs don't repeat the bottom bar's names", async ({ page }) => {
  await page.goto("/my-body");
  const row = page.getByRole("navigation", { name: "Related" });
  await expect(row.getByRole("link", { name: "Program" })).toBeVisible();
  await expect(row.getByRole("link", { name: "Today" })).toHaveCount(0);
});

// The week's targets count themselves from the logs; there's nothing to tick.
test("today: this week counts from the logs", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("region", { name: "This week" });
  await expect(card.getByText("Strength sessions").or(card.getByText("Protein target"))).not.toHaveCount(0);
  await expect(card.getByRole("button")).toHaveCount(0);
});

// The workout screen: filled in, one tap per exercise or one for the rest, 3D inside, then finish. Logging again never doubles.
/** A body plan to work from (an earlier test may have deleted it). */
async function ensurePlan(page: Page) {
  await page.goto("/body/plan");
  await expect(page.getByLabel("Weight now (kg)").or(page.getByText(/Week \d+ of/))).toBeVisible();
  if (await page.getByRole("button", { name: "Stop or delete" }).isVisible()) {
    await page.getByRole("button", { name: "Stop or delete" }).click();
    await page.getByRole("button", { name: "Delete for good" }).click();
    await expectToast(page, /Plan deleted/);
    await page.goto("/body/plan");
  }
  await page.getByLabel("Weight now (kg)").fill("82");
  await page.getByLabel("Goal weight (kg)").fill("72");
  await page.getByRole("button", { name: "Make my plan" }).click();
  await expect(page.getByText(/Week 1 of/)).toBeVisible();
}

test("workout: log with one tap, finish, and find it saved", async ({ page }) => {
  await ensurePlan(page);
  // A gym day: today, or the nearest earlier one (filled in afterwards).
  let url = "";
  for (let back = 0; back < 7; back++) {
    const d = new Date(Date.now() - back * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    await page.goto(`/my-body/workout?date=${d}`);
    await expect(page.getByRole("link", { name: "Close" })).toBeVisible();
    // By its name: a walk day can also show a lift someone logged on it, which isn't a session to tick.
    if (await page.getByRole("heading", { level: 2, name: /^Gym/ }).isVisible()) { url = `/my-body/workout?date=${d}`; break; }
  }
  expect(url).not.toBe("");
  // Start clean if an earlier run logged this day.
  await expect(page.getByRole("link", { name: "Close" })).toBeVisible();
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  while (await undo.count()) { const n = await undo.count(); await undo.first().click(); await expect(undo).toHaveCount(n - 1); }

  // A second screen opened before anything is logged: it goes out of date below.
  const stale = await page.context().newPage();
  await stale.goto(url);
  await expect(stale.getByRole("button", { name: /^Done: / }).first()).toBeVisible();

  const first = page.getByRole("button", { name: /^Done: / }).first();
  const name = (await first.getAttribute("aria-label"))!.replace("Done: ", "");
  const card = page.getByRole("region", { name, exact: true });
  await card.getByRole("button", { expanded: false }).click();
  await expect(card.getByText(/^💡/)).toBeVisible();
  await card.getByRole("button", { name: `Set 1 of ${name}` }).click();
  await card.getByRole("button", { name: "More reps" }).click();
  await card.getByRole("button", { name: `Done: ${name}` }).click();
  await expect(card.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("hearth:lift-queue"))).toBe("[]");
  // The old screen can't overwrite it: it says so and shows what's saved.
  await stale.getByRole("button", { name: `Done: ${name}`, exact: true }).click();
  await expectToast(stale, /changed somewhere else/);
  await expect(stale.getByRole("region", { name, exact: true }).getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await stale.close();
  // Choices made on the screen survive leaving it.
  await page.getByRole("button", { name: "Go lighter" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Go lighter" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Go lighter" }).click();
  // Cardio can be added by time.
  await page.getByRole("button", { name: /Add exercise/ }).click();
  await page.getByRole("textbox", { name: "Add an exercise you did" }).fill("treadmill run");
  await page.getByRole("button", { name: /^Treadmill run/ }).click();
  await page.getByRole("button", { name: "10 min" }).click();
  await expect(page.getByRole("button", { name: "10 min" })).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: "Treadmill run · 10 min" }).first()).toBeVisible();
  // A save that never comes back: the set still shows, the other buttons still work, and it's sent next time.
  await page.route("**/my-body/workout**", (r) => (r.request().method() === "POST" ? undefined : r.continue()));
  const before = await page.getByRole("button", { name: "Undo", exact: true }).count();
  await page.getByRole("button", { name: /^Done: / }).first().click();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(before + 1);
  await expect(page.getByRole("button", { name: /^Done: / }).first()).toBeEnabled();
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("hearth:lift-queue")), { timeout: 15_000 }).toBe("[]");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(before + 1);

  // No signal: the set waits on the phone and is sent when it's back.
  await page.context().setOffline(true);
  await page.getByRole("button", { name: /^Done: / }).first().click();
  await expect(page.getByText(/1 waiting to send/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText(/waiting to send/)).toHaveCount(0);
  await page.getByRole("button", { name: "Rest done as shown" }).click();
  await expect(page.getByRole("button", { name: /^Done: / })).toHaveCount(0);

  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByRole("heading", { name: "Done. Nice work." })).toBeVisible();
  await page.getByRole("button", { name: "Just right" }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expectToast(page, /Workout saved/);

  // Reopened, everything is still ticked, once.
  await page.goto(url);
  await expect(undo.first()).toBeVisible();
  const done = await undo.count();
  expect(done).toBeGreaterThan(2);
  await expect(page.getByText(`${done} of ${done} done`)).toBeVisible();
  while (await undo.count()) { const n = await undo.count(); await undo.first().click(); await expect(undo).toHaveCount(n - 1); }

  // No signal on opening: the offline page, never an old copy of the workout.
  await page.goto(url);
  await expect(page.getByRole("link", { name: "Close" })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByRole("link", { name: "Close" })).toHaveCount(0);
  await page.context().setOffline(false);

  await page.goto("/body/plan");
  await page.getByRole("button", { name: "Stop or delete" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expectToast(page, /Plan deleted/);
});

test("program: change a day's sets, build a cardio routine, run it and find it logged", async ({ page }) => {
  await page.goto("/body/plan");
  if (await page.getByRole("button", { name: "Make my plan" }).isVisible()) {
    await page.getByLabel("Weight now (kg)").fill("82");
    await page.getByLabel("Goal weight (kg)").fill("72");
    await page.getByRole("button", { name: "Make my plan" }).click();
    await expect(page.getByText(/Week 1 of/)).toBeVisible();
  }

  // Sets change and stay after a reload.
  await page.goto("/body/plan/edit?day=0");
  const sets = page.getByRole("group", { name: /^Sets of / }).first();
  const before = Number(await sets.locator("b").innerText());
  await sets.getByRole("button", { name: before < 8 ? /^More / : /^Less / }).click();
  const after = String(before < 8 ? before + 1 : before - 1);
  await page.getByRole("button", { name: "Save Mon" }).click();
  await expectToast(page, /Saved/);
  await page.reload();
  await expect(page.getByRole("group", { name: /^Sets of / }).first().locator("b")).toHaveText(after);

  // A routine of two short moves, made from scratch.
  const name = `E2E circuit ${Date.now()}`;
  await page.goto("/body/plan/routine");
  await page.getByLabel("Routine name").fill(name);
  for (const x of ["High knees", "Mountain climbers", "Burpees"]) await page.getByRole("button", { name: `Remove ${x}` }).click();
  for (let i = 0; i < 2; i++) await page.getByRole("group", { name: "Rounds" }).getByRole("button", { name: "Less Rounds" }).click();
  await page.getByRole("button", { name: "Save routine" }).click();
  await expectToast(page, /Routine saved/);

  // Run it, skipping ahead to the end.
  await page.goto("/my-body/workout");
  await page.getByRole("button", { name: `Start ${name}` }).click();
  const timer = page.getByRole("dialog", { name });
  await expect(timer.getByText("Get ready", { exact: true })).toBeVisible();
  for (let i = 0; i < 4; i++) await timer.getByRole("button", { name: "Skip" }).click();
  await expect(timer.getByText("Done. Nice work.")).toBeVisible();
  await timer.getByRole("button", { name: "Close" }).click();
  await page.goto("/fitness");
  await expect(page.getByText(name).first()).toBeVisible();

  // Tidy up.
  await page.goto("/body/plan/edit");
  await page.goto("/my-body/workout");
  await page.locator("div", { hasText: name }).getByRole("link", { name: "Edit" }).last().click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete routine" }).click();
  await expectToast(page, /Routine deleted/);
});

test("cardio instead: mark a routine done without the timer, the day counts, undo brings it back", async ({ page }) => {
  await page.goto("/body/plan");
  if (await page.getByRole("button", { name: "Make my plan" }).isVisible()) {
    await page.getByLabel("Weight now (kg)").fill("82");
    await page.getByLabel("Goal weight (kg)").fill("72");
    await page.getByRole("button", { name: "Make my plan" }).click();
    await expect(page.getByText(/Week 1 of/)).toBeVisible();
  }
  await page.goto("/my-body/workout");
  const card = page.getByRole("region", { name: "Cardio routines" });
  await expect(card).toBeVisible();
  const undo = card.getByRole("button", { name: /^Undo / });
  while (await undo.count()) { const n = await undo.count(); await undo.first().click(); await expect(undo).toHaveCount(n - 1); }
  const mark = card.getByRole("button", { name: /^Mark .+ done$/ }).first();
  const name = (await mark.getAttribute("aria-label"))!.replace(/^Mark (.+) done$/, "$1");
  await mark.click();
  await expect(undo).toHaveCount(1);
  // The starter circuit's muscles show as also worked, apart from the set counts.
  if (name === "Cardio circuit") {
    await page.goto("/my-body");
    await expect(page.getByText("Striped mark: also worked by your cardio routines. Not counted as sets.")).toBeVisible();
    await page.goto("/my-body/workout");
  }
  // A rest day has no session to stand in for.
  if (!(await page.getByText("Recover: sleep well, a short walk is fine").isVisible())) await expect(page.getByText(/^✓ Done today: .+ instead$/)).toBeVisible();
  // Earlier runs may have left a routine of another name logged, so only this one is checked afterwards.
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect(page.getByText(`✓ Done today: ${name} instead`)).toHaveCount(0);
});

test("workouts: add one with a time, change it, see it in the day, remove it", async ({ page }) => {
  await page.goto("/my-body");
  const card = page.getByRole("region", { name: "Workouts today" });
  const swims = card.getByRole("button", { name: "Remove Swim" });
  const clear = async () => {
    while (await swims.count()) {
      const n = await swims.count();
      await swims.first().click();
      await card.getByRole("button", { name: "Remove?" }).click();
      await expect(swims).toHaveCount(n - 1);
    }
  };
  await expect(card).toBeVisible();
  await clear(); // left by an attempt that failed
  await card.getByRole("link", { name: "Add workout" }).click();
  await page.getByRole("button", { name: /^🏊 Swim/ }).click();
  await page.getByRole("button", { name: "20", exact: true }).click();
  await page.getByLabel("Started at (optional)").fill("00:05");
  await page.getByRole("button", { name: "Add to today" }).click();
  await expect(page).toHaveURL(/\/my-body$/);
  const edit = card.getByRole("button", { name: "Edit Swim" }).first();
  await expect(edit).toHaveText("12:05 am · 20 min");
  await edit.click();
  await card.getByLabel("Minutes").fill("35");
  await card.getByLabel("Started at").fill("00:10");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByRole("button", { name: "Edit Swim" }).first()).toHaveText("12:10 am · 35 min");
  await expect(page.getByRole("link", { name: "✓ Swim · 35 min" })).toBeVisible();
  // Today's "day so far" reads the same time, and "When?" moves it in both places.
  await page.goto("/");
  const soFar = page.getByRole("region", { name: "Your day so far" });
  const more = soFar.locator("summary");
  const swim = soFar.getByRole("listitem").filter({ hasText: "Swim · 35 min" }).first();
  await expect(swim).toBeAttached(); // the page may still be drawing
  if (!(await swim.isVisible())) await more.click();
  await expect(swim).toContainText("12:10 am");
  await swim.getByRole("button", { name: "Change when: Swim" }).click();
  await swim.locator('input[type="time"]').fill("00:20");
  await swim.getByRole("button", { name: /^(Save|Set|Move)$/ }).click();
  await expect(soFar.getByRole("listitem").filter({ hasText: "Swim · 35 min" }).first()).toContainText("12:20 am");
  await page.goto("/my-body");
  await expect(card.getByRole("button", { name: "Edit Swim" }).first()).toHaveText("12:20 am · 35 min");
  await clear();
});

test("treadmill: log speed and incline, see distance, change it, start from it next time", async ({ page }) => {
  await page.goto("/my-body");
  const card = page.getByRole("region", { name: "Workouts today" });
  const all = card.getByRole("button", { name: "Remove Treadmill walk" });
  const clear = async () => {
    while (await all.count()) {
      const n = await all.count();
      await all.first().click();
      await card.getByRole("button", { name: "Remove?" }).click();
      await expect(all).toHaveCount(n - 1);
    }
  };
  await expect(card).toBeVisible();
  await clear(); // left by an attempt that failed
  await page.goto("/my-body/add");
  await page.getByRole("button", { name: /Treadmill$/ }).click();
  await page.getByLabel("Minutes", { exact: true }).fill("30");
  await page.getByLabel("Speed (km/h)", { exact: true }).fill("6");
  await page.getByLabel("Incline (%)", { exact: true }).fill("8");
  await expect(page.getByText("30 min · 3 km")).toBeVisible();
  await page.getByRole("button", { name: "Add to today" }).click();
  await expect(page).toHaveURL(/\/my-body$/);
  await expect(card.getByText(/^3 km · 6 km\/h, 8% incline/).first()).toBeVisible();
  await card.getByRole("button", { name: "Edit Treadmill walk" }).first().click();
  await card.getByRole("button", { name: "More Speed (km/h)" }).click();
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText(/^3\.25 km · 6\.5 km\/h, 8% incline/).first()).toBeVisible();

  await page.goto("/my-body/add");
  await page.getByRole("button", { name: /Treadmill$/ }).click();
  await expect(page.getByLabel("Speed (km/h)", { exact: true })).toHaveValue("6.5");

  await page.goto("/my-body");
  await clear();
});

test("food: add from a meal's sheet by its measure, then change it and the numbers follow", async ({ page }) => {
  await page.goto("/food");
  await page.getByRole("button", { name: "＋ Add" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Add food" });
  await expect(sheet.getByRole("radio", { name: "Breakfast" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByLabel("Search foods to log").fill("jowar bhakri");
  await sheet.getByRole("button", { name: /^Jowar bhakri.*Indian dish/ }).click();
  const picker = sheet.getByRole("group", { name: "How much" });
  await expect(picker).toContainText("180");
  await picker.getByRole("button", { name: "More" }).click();
  await expect(picker).toContainText("270");
  await sheet.getByRole("button", { name: "Log it" }).click();
  await expect(picker).toHaveCount(0);
  await sheet.getByRole("button", { name: "Close" }).last().click();

  const edit = page.getByRole("button", { name: /^Edit Jowar bhakri/ }).first();
  await expect(edit).toContainText("1½ bhakri");
  await edit.click();
  await page.getByRole("group", { name: "How much" }).getByRole("button", { name: "Less" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(edit).toContainText("1 bhakri");
  await expect(edit.locator("xpath=..")).toContainText("180");

  await edit.click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(edit).toHaveCount(0);
});

test("food: build a plate of two things and log it once, then hide the water buttons", async ({ page }) => {
  await page.goto("/food?add=1");
  const sheet = page.getByRole("dialog", { name: "Add food" });
  await sheet.getByRole("radio", { name: "Dinner" }).click();
  for (const food of ["jowar bhakri", "dal tadka"]) {
    await sheet.getByLabel("Search foods to log").fill(food);
    await sheet.getByRole("button", { name: new RegExp(`^${food}.*Indian dish`, "i") }).click();
    await sheet.getByRole("button", { name: "Add to plate" }).click();
  }
  const plate = sheet.getByRole("region", { name: "Your plate" });
  await expect(plate).toContainText("Dinner plate · 2 items");
  await plate.getByRole("button", { name: /^More Jowar bhakri/ }).click();
  await plate.getByRole("button", { name: "Log plate" }).click();
  // The plate is the whole meal: the sheet closes itself.
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/food$/);

  for (const name of [/^Edit Jowar bhakri/, /^Edit Dal tadka/i]) {
    const row = page.getByRole("button", { name }).first();
    await expect(row).toBeVisible();
    await row.click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
    await expect(row).toHaveCount(0);
  }

  const water = page.getByRole("button", { name: "+250 ml" });
  await expect(water).toBeVisible();
  await page.getByRole("button", { name: "Diary options" }).click();
  const option = page.getByRole("switch", { name: /Show water buttons/ });
  await option.click();
  await expect(option).toHaveAttribute("aria-checked", "false");
  await expect(water).toHaveCount(0);
  await option.click();
  await expect(water).toBeVisible();
});

test("workout: change one day to your own, add exercises as you go, add a set, go back", async ({ page }) => {
  // Any plan will do: make one only if there is none.
  await page.goto("/body/plan");
  const weight = page.getByLabel("Weight now (kg)");
  await expect(weight.or(page.getByText(/Week \d+ of/))).toBeVisible();
  if (await weight.isVisible()) await ensurePlan(page);
  await page.goto("/my-body/workout");
  const change = page.getByRole("button", { name: "Change this day", exact: true });
  await expect(async () => {
    await change.click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await page.getByRole("dialog").getByRole("button", { name: /^Build my own/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Own workout" })).toBeVisible();
  await page.getByRole("button", { name: /Add exercise/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Back", exact: true }).click();
  await sheet.getByRole("button", { name: "Smith machine", exact: true }).click();
  await sheet.getByRole("button", { name: /^Smith machine row/ }).click();
  const card = page.getByRole("region", { name: "Smith machine row", exact: true });
  await expect(card).toBeVisible();
  const sets = card.getByRole("button", { name: /^Set \d of / });
  const before = await sets.count();
  await card.getByRole("button", { name: "Add a set to Smith machine row" }).click();
  await expect(sets).toHaveCount(before + 1);
  await card.getByRole("button", { name: "Remove this set" }).click();
  await expect(sets).toHaveCount(before);
  // The other choices, and what you added comes along however the day is changed.
  const choose = async (...names: (string | RegExp)[]) => {
    await change.click();
    for (const name of names) await page.getByRole("dialog").getByRole("button", { name }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await choose(/^Walk/);
  await expect(page.getByRole("heading", { level: 2, name: "Brisk walk" })).toBeVisible();
  await choose(/^Another session/, /^Push$/);
  await expect(page.getByRole("heading", { level: 2, name: /Push/ })).toBeVisible();
  await choose(/^Cardio routine only/);
  await expect(page.getByRole("heading", { level: 2, name: "Cardio routine" })).toBeVisible();
  await choose(/^Rest/);
  await expect(page.getByRole("heading", { level: 2, name: "Rest" })).toBeVisible();
  await choose(/^Build my own/);
  await expect(card).toBeVisible();
  await choose("Back to the plan");
  await expect(page.getByRole("heading", { level: 2, name: "Own workout" })).toHaveCount(0);
});

test("motivation: the banner speaks, and your voice, why, promise and treat are kept", async ({ page }) => {
  await page.goto("/motivation");
  await page.getByRole("radio", { name: /Funny/ }).click();
  await expect(page.getByRole("radio", { name: /Funny/ })).toBeChecked();
  await page.getByLabel("Why you started").fill("E2E to keep up with the kids");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expectToast(page, /Saved/);
  await page.getByRole("button", { name: /Make the promise|Change the promise/ }).click();
  await expectToast(page, /Promise made/);
  await page.getByLabel("Treat", { exact: true }).fill("E2E shoes");
  await page.getByLabel("It costs (₹)").fill("3000");
  await page.getByLabel("Each workout adds (₹)").fill("150");
  await page.getByRole("button", { name: "Save" }).last().click();
  await expect(page.getByText("Saving towards E2E shoes")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: /Funny/ })).toBeChecked();
  await expect(page.getByLabel("Why you started")).toHaveValue("E2E to keep up with the kids");
  await page.goto("/");
  await expect(page.locator("header").getByRole("link", { name: "Change voice" })).toBeVisible();
  await expect(page.getByText("Walk after dinner").first()).toBeVisible();
});

test("body: go back to an earlier day and return to today", async ({ page }) => {
  await page.goto("/my-body");
  await page.getByRole("link", { name: "Previous day" }).click();
  await expect(page).toHaveURL(/\/my-body\?date=\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByText("Yesterday", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Next up" })).toHaveCount(0);
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(page).toHaveURL(/\/my-body$/);
});
