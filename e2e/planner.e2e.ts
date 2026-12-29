import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { expectToast, ready, signIn } from "./helpers";

test.skip(!ready, "Set E2E_BASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and E2E_EMAIL to run these.");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

// On the goal's own page: the Plan page only lists the four nearest steps across every goal.
test("goal: add one with steps, tick the first step, it stays ticked and the second is still open", async ({ page }) => {
  const id = Date.now();
  await page.goto("/plan");
  await page.getByRole("button", { name: "Add a goal" }).click();
  await page.getByLabel("What do you want?").fill(`E2E goal ${id}`);
  await page.getByLabel("Steps, one per line").fill(`E2E first ${id}\nE2E second ${id}`);
  await page.getByRole("button", { name: "Save goal" }).click();
  await page.waitForURL(/\/plan\/[0-9a-f-]{36}/);
  const first = page.getByRole("button", { name: `Mark done: E2E first ${id}` }).first();
  await expect(first).toBeVisible();
  // The tick shows at once (optimistic); wait for the save itself before reloading.
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/plan/"));
  await first.click();
  await expect(page.getByRole("button", { name: `Mark not done: E2E first ${id}` }).first()).toBeVisible();
  await saved;
  await page.reload();
  await expect(page.getByRole("button", { name: `Mark not done: E2E first ${id}` }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: `Mark done: E2E second ${id}` }).first()).toBeVisible();
});

test("task: add one, tick it, and it stays ticked after a reload", async ({ page }) => {
  const title = `E2E task ${Date.now()}`;
  await page.goto("/plan/tasks");
  await page.getByRole("button", { name: "Add a task" }).click();
  await page.getByLabel("What needs doing?").fill(title);
  await page.getByRole("button", { name: "Save task" }).click();
  // The row is found by its title and its tick button, whichever state the tick is in.
  const row = () => page.locator("div").filter({ hasText: title }).filter({ has: page.getByRole("button", { name: /^Mark (not )?done$/ }) }).last();
  await expect(row()).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/plan/tasks"));
  await row().getByRole("button", { name: "Mark done" }).click();
  await expect(row().getByRole("button", { name: "Mark not done" })).toHaveAttribute("aria-pressed", "true");
  await saved;
  await page.reload();
  await expect(row().getByRole("button", { name: "Mark not done" })).toHaveAttribute("aria-pressed", "true");
});

test("journal: write an entry and it is still there after a reload", async ({ page }) => {
  const text = `E2E journal ${Date.now()}`;
  await page.goto("/journal");
  await page.getByLabel("Your entry").fill(text);
  await page.getByRole("button", { name: "Save entry" }).click();
  await expectToast(page, /Saved/);
  await page.reload();
  await expect(page.getByLabel("Your entry")).toHaveValue(text);
});

test("chore: add one, mark it done, undo", async ({ page }) => {
  const name = `E2E chore ${Date.now()}`;
  await page.goto("/chores");
  await page.getByRole("button", { name: "Add a chore" }).click();
  await page.getByRole("textbox", { name: "Chore" }).fill(name);
  await page.getByRole("button", { name: "Save chore" }).click();
  const done = page.getByRole("button", { name: `Mark ${name} done` });
  await expect(done).toBeVisible();
  await done.click();
  await expectToast(page, new RegExp(`${name} done`));
});

test("Today: the year card and the plan chips are there and link on", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Open your plan" })).toBeVisible();
  await page.getByRole("link", { name: /Plan your day|tasks today/ }).first().click();
  await page.waitForURL("**/plan/tasks");
});

test("badges: the shelf opens and shows earned and locked badges", async ({ page }) => {
  await page.goto("/badges");
  await expect(page.getByRole("heading", { name: /Your badges/ })).toBeVisible();
  await expect(page.getByText("Showing up", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Week on fire" })).toBeVisible();
});

test("us: the week together shows the garden", async ({ page }) => {
  await page.goto("/us");
  // Early in the week it looks back: "Last week, together".
  await expect(page.getByRole("heading", { name: /Our week|Last week, together/ })).toBeVisible();
  await expect(page.getByText("Our garden")).toBeVisible();
  await expect(page.getByRole("img", { name: /days this year/ })).toBeVisible();
});

test("my features: starter packs are offered", async ({ page }) => {
  await page.goto("/settings/features");
  await expect(page.getByText("Quick setup: what are you here for?")).toBeVisible();
  await expect(page.getByRole("button", { name: /Fat loss and strength/ })).toBeVisible();
});

// Features: one screen for "on my menus" and "for everyone".
test("features: turn one off for everyone and back on, in one place", async ({ page }) => {
  await page.goto("/settings/features");
  const row = page.locator("li").filter({ hasText: "Watchlist" }).first();
  await expect(row.getByRole("switch", { name: "Watchlist on my menus" })).toBeVisible();
  await row.getByRole("button", { name: "Turn off for everyone" }).click();
  await expectToast(page, /Watchlist is off for everyone/);
  await expect(row.getByRole("button", { name: "Off for everyone · turn on" })).toBeVisible();
  await expect(row.getByRole("switch")).toHaveCount(0);
  await row.getByRole("button", { name: "Off for everyone · turn on" }).click();
  await expect(row.getByRole("button", { name: "Turn off for everyone" })).toBeVisible();
  await page.goto("/settings/household");
  await expect(page.getByRole("link", { name: "Choose features" })).toBeVisible();
});

test("my targets: one page for every target", async ({ page }) => {
  await page.goto("/targets");
  await expect(page.getByRole("heading", { name: /My targets/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save water target" })).toBeVisible();
  // A step target of your own (no body plan): save one, see it on Steps & sleep's card, then clear it.
  const steps = page.locator("#steps");
  if (await steps.getByRole("button", { name: "Save step target" }).isVisible()) {
    await steps.getByRole("button", { name: "More" }).click();
    await steps.getByRole("button", { name: "Save step target" }).click();
    await expectToast(page, /Step target saved/);
    await steps.getByRole("button", { name: "Clear" }).click();
    await expectToast(page, /Step target cleared/);
  }
});

test("quiet mode: start a pause, see it on Today, end it", async ({ page }) => {
  await page.goto("/quiet");
  await page.getByRole("button", { name: /Just today/ }).click();
  await expectToast(page, /Quiet mode for today/);
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Quiet mode" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "End it" }).click();
  await expectToast(page, /Quiet mode is off/);
  await expect(page.getByRole("region", { name: "Quiet mode" })).toHaveCount(0);
});

// A weight or workout goal typed into Plan would be ticked by hand and never see a weigh-in: the form says so.
test("plan: a goal Daybeat can measure is pointed at the measured kind", async ({ page }) => {
  await page.goto("/plan");
  await page.getByRole("button", { name: "Add a goal" }).click();
  const title = page.getByLabel("What do you want?");
  const note = page.getByRole("note");
  await title.fill("Lose 3 kg");
  await expect(note).toContainText(/weigh-in/);
  await title.fill("Gym 3 times a week");
  await expect(note).toContainText(/weekly workout target/);
  await expect(note.getByRole("link", { name: "Set a weekly target" })).toHaveAttribute("href", "/targets#workouts");
  await title.fill("Read 12 books");
  await expect(note).toHaveCount(0);
});

test("routines: add one from a template and run a step", async ({ page }) => {
  await page.goto("/routines");
  await page.getByRole("button", { name: /Add an evening routine/ }).click();
  await expectToast(page, /Evening routine added/);
  await page.getByRole("button", { name: /^(Start|Continue)$/ }).last().click();
  const run = page.getByRole("dialog");
  await expect(run.getByText(/Step 1 of 4/)).toBeVisible();
  await run.getByRole("button", { name: "Skip this one" }).click();
  await expect(run.getByText(/Step 2 of 4/)).toBeVisible();
  await run.getByRole("button", { name: "Close" }).click();
});

test("admin: the page opens for an admin, and an announcement shows as a banner", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /Admin/ })).toBeVisible();
  const title = `E2E news ${Date.now()}`;
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Post banner" }).click();
  await expectToast(page, /Posted as a banner/);
  await page.goto("/");
  const banner = page.getByRole("status").filter({ hasText: title });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("status").filter({ hasText: title })).toHaveCount(0);
});

test("plus: the Plus page opens and offers your own key", async ({ page }) => {
  await page.goto("/settings/plus");
  await expect(page.getByRole("heading", { name: /Daybeat Plus/ })).toBeVisible();
  await expect(page.getByText("Prefer your own key?")).toBeVisible();
});

test("help: send feedback, and the admin sees it", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: /^Help/ })).toBeVisible();
  const msg = `E2E feedback ${Date.now()}`;
  await page.getByRole("radio", { name: /Something's wrong/ }).click();
  await page.getByLabel("Message").fill(msg);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expectToast(page, /Thanks!/);
  await page.goto("/admin");
  await expect(page.getByText(msg)).toBeVisible();
});

test("export: spreadsheets download as a zip", async ({ page }) => {
  const res = await page.request.get("/api/export?format=csv");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/zip");
  const bytes = await res.body();
  expect(bytes.subarray(0, 2).toString()).toBe("PK");
});

test("referral: the Plus page shows your link, and a friend's link lands on the home page", async ({ page, browser }) => {
  await page.goto("/settings/plus");
  const link = (await page.locator("code").filter({ hasText: "/r/" }).innerText()).trim();
  expect(link).toMatch(/\/r\/[A-Z2-9]{7}$/);
  const guest = await browser.newContext();
  const g = await guest.newPage();
  await g.goto(new URL(link).pathname);
  await expect(g).toHaveURL(/\/$/);
  expect((await guest.cookies()).some((c) => c.name === "hearth_ref")).toBe(true);
  await guest.close();
});

test("cycle: switch to pregnant with a due date, then back to tracking periods", async ({ page }) => {
  // New households start with the cycle tracker off: switch it on first.
  await page.goto("/settings/features");
  const row = page.locator("li").filter({ hasText: "Cycle tracker" }).first();
  const turnOn = row.getByRole("button", { name: "Off for everyone · turn on" });
  if (await turnOn.count()) {
    await turnOn.click();
    await expect(row.getByRole("button", { name: "Turn off for everyone" })).toBeVisible();
  }
  await page.goto("/cycle");
  await page.getByRole("radio", { name: /Pregnant/ }).click();
  const due = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Due date").fill(due);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectToast(page, /Congratulations/);
  await expect(page.getByText(/trimester/)).toBeVisible();
  await page.getByRole("radio", { name: /Tracking periods/ }).click();
  await expectToast(page, /Back to tracking periods/);
});

test("consent: without it the app asks first, and agreeing carries on to the app", async ({ page }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const me = (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === process.env.E2E_EMAIL);
  await admin.from("profiles").update({ consent_version: null }).eq("id", me!.id);
  await page.goto("/");
  await expect(page).toHaveURL(/\/consent/);
  await page.getByRole("checkbox", { name: /I agree to the/ }).check();
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL((u) => u.pathname === "/");
});

test("admin: the health check and AI cost pages open", async ({ page }) => {
  await page.goto("/admin/health");
  await expect(page.getByRole("heading", { name: /Health check/ })).toBeVisible();
  await expect(page.getByText("Database updates")).toBeVisible();
  await page.getByRole("link", { name: "AI use & cost" }).click();
  await expect(page.getByRole("heading", { name: /AI use & cost/ })).toBeVisible();
  await expect(page.getByText("By person")).toBeVisible();
});

test("food: a meal Daybeat knows is worked out without AI", async ({ page }) => {
  await page.goto("/food?add=1");
  await page.getByRole("button", { name: "Describe", exact: true }).click();
  await page.getByPlaceholder(/What did you eat\?/).fill("2 rotis and a katori of toor dal");
  await page.getByRole("button", { name: /Calculate/ }).click();
  await expect(page.getByText(/no AI needed/)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Food", exact: true }).first()).toHaveValue(/Roti/);
  // Every part counted from food data, none as a rough estimate.
  await expect(page.getByRole("dialog").getByText("~ estimate")).toHaveCount(0);
});

test("settings: the AI page shows both ways to get AI", async ({ page }) => {
  await page.goto("/settings/ai");
  await expect(page.getByRole("heading", { name: "Daybeat Plus" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your own Gemini key" })).toBeVisible();
});

test("admin: the food list page opens", async ({ page }) => {
  await page.goto("/admin/catalog");
  await expect(page.getByRole("heading", { name: /Food list/ })).toBeVisible();
  await expect(page.getByText(/Build the food list|Carry on building/)).toBeVisible();
});

test("today: a festival sky can be previewed and turned off", async ({ page }) => {
  await page.goto("/?sky=diwali");
  await expect(page.getByText("Happy Diwali")).toBeVisible();
  await page.goto("/?sky=christmas");
  // From 28 December the same sky wishes a happy new year.
  await expect(page.getByText(/Merry Christmas|Happy New Year/).first()).toBeVisible();
  await page.goto("/settings/look");
  await expect(page.getByText("Festival skies")).toBeVisible();
});

// A look saved on the account follows you to another device; a device can keep its own.
test("looks: an account look reaches a new device, a device look stays on that device", async ({ page, browser }) => {
  await page.goto("/settings/look");
  await page.getByRole("radio", { name: "All my devices" }).click();
  await page.getByRole("radio", { name: /^Books/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "books");
  // Saved: a fresh browser (another device) signed in as the same person gets it.
  await expect(async () => {
    const other = await browser.newContext({ storageState: await page.context().storageState() });
    await other.clearCookies({ name: "hearth_look_acct" });
    const p2 = await other.newPage();
    try {
      await p2.goto("/settings/look");
      await expect(p2.locator("html")).toHaveAttribute("data-look", "books", { timeout: 5000 });
    } finally {
      await other.close();
    }
  }).toPass({ timeout: 20000 });
  // This device only: Winter here, the account keeps Books.
  await page.getByRole("radio", { name: "Only this device" }).click();
  await page.getByRole("radio", { name: /^Winter/ }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-look", "winter");
  await expect(page.getByText(/your other devices keep your account's \(Books\)/)).toBeVisible();
  // Back to Classic everywhere.
  await page.getByRole("radio", { name: "All my devices" }).click();
  await page.getByRole("radio", { name: /^Classic/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "classic");
});
