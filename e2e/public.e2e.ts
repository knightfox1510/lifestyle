import { expect, test } from "@playwright/test";
import { ready } from "./helpers";

/** The public site: what someone sees before signing in. */
test.skip(!ready, "Set E2E_BASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and E2E_EMAIL to run these.");

test("signed out, the root is the landing page, and the legal and download pages open", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Your home, your health, your year/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start free" }).first()).toHaveAttribute("href", "/login");
  for (const [path, heading] of [["/privacy", /Privacy policy/], ["/terms", /Terms of use/], ["/download", /for Android/]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  const latest = await page.request.get("/api/app/latest");
  expect(latest.ok()).toBe(true);
});
