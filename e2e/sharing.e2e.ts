import { expect, test } from "@playwright/test";
import { ready, signIn } from "./helpers";

/**
 * Privacy basics that need no second account: what is private stays out of the
 * widget API and exports are tied to the signed-in person. Partner-to-partner
 * sharing is covered by the database tests (supabase/tests), which run real
 * row-level security as two different users.
 */
test.skip(!ready, "Set E2E_BASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and E2E_EMAIL to run these.");

test("the widget API refuses a missing or made-up token", async ({ request }) => {
  const none = await request.get("/api/widget/summary");
  expect(none.status()).toBe(401);
  const fake = await request.get("/api/widget/summary", { headers: { Authorization: `Bearer hw_${"a".repeat(40)}` } });
  expect(fake.status()).toBe(401);
  const post = await request.post("/api/widget/chore", { data: { id: "00000000-0000-4000-8000-000000000000" } });
  expect(post.status()).toBe(401);
  // Health data from the phone needs a phone login too.
  const health = await request.post("/api/widget/health", { data: { days: [{ date: "2027-01-04", steps: 100 }] } });
  expect(health.status()).toBe(401);
});

test("the export needs a sign-in, and the signed-in one is private and uncached", async ({ page, request }) => {
  const anon = await request.get("/api/export", { maxRedirects: 0 });
  expect([301, 302, 307, 308, 401, 403]).toContain(anon.status());
  await signIn(page);
  const res = await page.request.get("/api/export");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"] ?? "").toMatch(/no-store|private/);
});

test("signing out leaves no signed-in pages behind", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: /Sign out/ }).first().click();
  await page.waitForURL(/\/login/);
  await page.goto("/plan");
  await page.waitForURL(/\/login/);
  await expect(page.getByText(/Mark done/)).toHaveCount(0);
});
