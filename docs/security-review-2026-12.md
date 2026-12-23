# Security review: December 2026

Scope: the live Supabase project (tables, access rules, functions, storage), every API route, every server action that uses the service key, sign-in and redirects, browser headers, third-party libraries, and the payment, email and AI integrations. Fixes ship in `20270110000001_security.sql` and the code changes in the same pull request.

## Summary

Daybeat was already in good shape where it matters most: every table has row-level security on, personal data is checked per person and per feature, the service key never reaches the browser, sign-in redirects stay on the site, and payments and emails are signed. The review found **one medium issue, three low issues and two bugs**, all fixed.

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | Household members could list and open each other's meal photos even with the food diary set to Private | Medium | Fixed |
| 2 | Invite codes could be guessed with unlimited tries (8 hex characters) | Low | Fixed |
| 3 | Signed-out visitors could call internal helper and trigger functions through the API | Low | Fixed |
| 4 | Three database functions without a fixed `search_path` | Low | Fixed |
| 5 | Feedback could flood the admin's phone (no limit), and after the first message later notifications were silently dropped | Bug | Fixed |
| 6 | No content security policy | Hardening | Added a safe partial one |

## What was checked, and the result

**Database (live project)**
- Row-level security: on for every table in `public`. Two tables have no access rules at all on purpose, so only the server can touch them: `household_secrets` (encrypted Gemini keys) and `email_log`.
- Functions that run with elevated rights (`security definer`): each one read and checked. All check the caller (`auth.uid()`), household membership or ownership, invite expiry and single use. After this review none can be called by signed-out visitors, and trigger functions can't be called directly at all.
- `search_path` is now fixed on every function.
- Supabase's "leaked password protection" warning doesn't apply: Daybeat has no passwords (email code and Google only).

**Storage**
- Progress photos: owner only (read, upload, delete).
- Medical files: follow the medical-records sharing setting.
- Meal photos: **were readable by anyone in the household**; now they follow food-diary sharing (finding 1).
- Health Connect imports: server only. Downloads: public on purpose (the APK and `latest.json`, nothing personal).

**API routes (48)**
- Every route needs one of: a signed-in session, the cron secret, a per-person token (widgets and wearable sync, stored only as SHA-256 hashes), a Razorpay webhook signature, or a signed unsubscribe link. `api/app/latest` is public on purpose.
- The browser error log needs sign-in and is capped at 30 an hour per person; it keeps the page path only (no query strings) and never what was logged.

**Server actions using the service key**
- Admin actions check `ADMIN_EMAILS` first. Saving or removing the household Gemini key is owner-only and the key is encrypted (`APP_ENCRYPTION_KEY`). Account deletion, push devices, Health Connect status, Plus and feedback each check the session and touch only the caller's own rows.

**Sign-in and sessions**
- After sign-in, only paths on this site are allowed (`safeNext`), so no open redirects. Consent is required before the app or onboarding. Signing out leaves no signed-in pages in the offline cache (covered by an end-to-end test).

**Payments and email**
- Razorpay checkout is verified with the payment signature, and the subscription must belong to the household; the webhook is verified with its own secret; Plus columns can only change through payments, admins or referrals (a database guard stops owners from editing them).
- Unsubscribe links are HMAC-signed per person.

**Browser**
- HTTPS enforced (HSTS with preload), no framing (`X-Frame-Options: DENY`, `frame-ancestors 'none'`), no MIME sniffing, a strict referrer policy, camera and microphone only for this site, no location.
- New: `Content-Security-Policy: object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. Scripts aren't restricted yet; doing that safely needs per-request nonces and testing with Razorpay checkout.

**Libraries**
- `npm audit --omit=dev`: 0 known vulnerabilities.

**AI and privacy**
- The journal, private log, progress photos and check-in notes never go to AI. Ask AI's daily-log context is numbers only, and only about yourself. AI calls have a daily cap and an optional monthly budget per household.

## Fixes in detail

1. **Meal photos** follow food-diary sharing: `has_module_access(owner, 'food_diary', 'read')`, like medical files.
2. **Invites**: codes now use 32 symbols without look-alikes (0, O, 1, I), and each person gets at most 10 wrong codes an hour. Wrong codes are recorded (`invite_attempts`, cleared after a day), and an unknown code returns nothing instead of an error, so the record isn't rolled back.
3. **Function access**: `EXECUTE` revoked from `public` and `anon` on the helpers (kept for signed-in users, whom the access rules need), and from everyone on trigger functions.
4. **search_path** set on `tasks_check_parent`, `new_referral_code` and `guard_plus_columns`.
5. **Feedback**: 10 a day per person (admins exempt), and one notification per message.
6. **CSP**: the partial policy above.

Tests: `supabase/tests/security.test.sql` covers 1–3 (signed-out calls refused, the 10-guess limit, the code alphabet, meal photos hidden without sharing); `invites.test.sql` is updated for the new behaviour. All database tests pass in all three setups (migrations, the update script, all-in-one), and the full browser suite passes.

## Recommended next steps (not code)

- Turn on **Gemini billing** before real users (free-tier prompts may be used by Google).
- Supabase → Authentication → **Rate limits**: keep sign-in email limits on (the defaults are fine), and consider **CAPTCHA** (hCaptcha or Turnstile) on sign-in if you see sign-up spam.
- **Supabase Pro** for daily backups once you have real users' health data.
- Run this review again after big features, and check the database advisor (Supabase → Advisors → Security) monthly.
