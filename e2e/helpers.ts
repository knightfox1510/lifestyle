import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

export const ready = Boolean(process.env.E2E_BASE_URL && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.E2E_EMAIL);

/**
 * Signs the test account in through the real email-link page: the admin key
 * makes a one-time magic link (no email is sent), then the page's own
 * "Sign in to Daybeat" button is pressed, exactly as a person would.
 */
export async function signIn(page: Page) {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  // First run: make the test account (confirmed, no email sent). Later runs: it already exists.
  const created = await admin.auth.admin.createUser({ email: process.env.E2E_EMAIL!, email_confirm: true, user_metadata: { e2e: true } });
  if (created.error && !/already|registered|exists/i.test(created.error.message)) throw new Error(`Couldn't create the test account: ${created.error.message}`);
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: process.env.E2E_EMAIL! });
  if (error || !data.properties?.hashed_token) throw new Error(`Couldn't make a sign-in link: ${error?.message}`);
  await page.goto(`/auth/confirm?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=magiclink`);
  await page.getByRole("button", { name: "Sign in to Daybeat" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/auth") && !u.pathname.startsWith("/login"));
  // First run: agree to the terms, as a person would.
  if (page.url().includes("/consent")) {
    await page.getByRole("checkbox", { name: /I agree to the/ }).check();
    await page.getByRole("checkbox", { name: /18 or older/ }).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/consent"));
  }
  // First run: the test account makes its own household.
  if (page.url().includes("/onboarding")) {
    await page.getByRole("button", { name: "Create household" }).first().click().catch(() => undefined);
    await page.getByLabel(/household/i).fill("E2E test home");
    await page.getByRole("button", { name: "Create household" }).last().click();
    await page.waitForURL((u) => !u.pathname.startsWith("/onboarding"));
  }
}

/** A toast with this text appears. */
export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.getByRole("status").filter({ hasText: text }).first()).toBeVisible();
}

/** Strength: the free-form set form, inside the exercise picker ("Log new sets" → "Add your own exercise"). */
export async function openSetForm(page: Page) {
  const field = page.getByLabel("Exercise", { exact: true });
  // A tap before the page is interactive does nothing, so keep tapping until the form is there.
  await expect(async () => {
    if (await field.isVisible()) return;
    const own = page.getByRole("button", { name: "Not in the list? Add your own exercise" });
    if (!(await own.isVisible())) await page.getByRole("button", { name: "Log new sets" }).click();
    await own.click({ timeout: 1000 });
    await expect(field).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
}
