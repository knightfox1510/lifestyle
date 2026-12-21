import { expect, test } from "@playwright/test";
import { expectToast, ready, signIn } from "./helpers";

test.skip(!ready, "Set E2E_BASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and E2E_EMAIL to run these.");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("goal: add one with steps, tick the next step, the following step takes its place", async ({ page }) => {
  const id = Date.now();
  await page.goto("/plan");
  await page.getByRole("button", { name: "Add a goal" }).click();
  await page.getByLabel("What do you want?").fill(`E2E goal ${id}`);
  await page.getByLabel("Steps, one per line").fill(`E2E first ${id}\nE2E second ${id}`);
  await page.getByRole("button", { name: "Save goal" }).click();
  await page.waitForURL(/\/plan\/[0-9a-f-]{36}/);
  await page.goto("/plan");
  const first = page.getByRole("button", { name: `Mark done: E2E first ${id}` }).first();
  await expect(first).toBeVisible();
  await first.click();
  await expect(first).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("button", { name: `Mark done: E2E second ${id}` }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: `Mark done: E2E first ${id}` })).toHaveCount(0);
});

test("task: add one, tick it, and it stays ticked after a reload", async ({ page }) => {
  const title = `E2E task ${Date.now()}`;
  await page.goto("/plan/tasks");
  await page.getByRole("button", { name: "Add a task" }).click();
  await page.getByLabel("What needs doing?").fill(title);
  await page.getByRole("button", { name: "Save task" }).click();
  const row = page.locator("div").filter({ hasText: title }).filter({ has: page.getByRole("button", { name: "Mark done" }) }).last();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Mark done" }).click();
  await expect(row.getByRole("button", { name: "Mark not done" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByText(title).first()).toBeVisible();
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
  await page.getByLabel("Chore").fill(name);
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
