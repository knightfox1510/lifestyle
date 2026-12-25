import { addDays, localTime, todayIn, zonedIso } from "@/lib/dates";
import { json, widgetRoute } from "@/lib/widget/auth";
import { enabledModules } from "@/lib/widget/summary";
import { planAlarms } from "@/modules/alarms/plan";
import type { FitnessClass, Medicine, MedicineDose } from "@/lib/types";
import { isLang, makeT } from "@/lib/i18n/core";
import type { PlannedTest } from "@/modules/medical/planned";

/**
 * GET /api/widget/alarms
 * The alarms the Android app sets on the phone for the next two days: medicine doses (grouped by time), the
 * evening before a dose cycle changes, fasting / leave-now for planned tests, and leaving for classes. Titles and
 * the read-aloud text are in the person's language. Each has `at` (epoch ms, from
 * the person's own time zone). The phone decides which kinds ring (Settings in the app). Only the caller's own data.
 */
export const GET = widgetRoute(async (ctx) => {
  const enabled = await enabledModules(ctx);
  if (!enabled) return json({ error: "You're no longer in this household" }, 403);
  const today = todayIn(ctx.tz);
  const none = Promise.resolve({ data: [] as unknown[] });
  const [meds, doses, tests, classes, profile] = await Promise.all([
    enabled.has("medicines") ? ctx.db.from("medicines").select("*").eq("owner_id", ctx.userId).eq("active", true) : none,
    enabled.has("medicines") ? ctx.db.from("medicine_doses").select("medicine_id, scheduled_date, scheduled_time").eq("owner_id", ctx.userId).gte("scheduled_date", today).lte("scheduled_date", addDays(today, 1)) : none,
    enabled.has("medical_records") ? ctx.db.from("planned_tests").select("*").eq("owner_id", ctx.userId).gte("due_on", today).lte("due_on", addDays(today, 2)) : none,
    enabled.has("fitness") ? ctx.db.from("fitness_classes").select("*").eq("owner_id", ctx.userId).eq("active", true) : none,
    ctx.db.from("profiles").select("language").eq("id", ctx.userId).maybeSingle(),
  ]);
  const lang = (profile.data as { language?: string } | null)?.language;
  const alarms = planAlarms({
    today,
    now: localTime(new Date(), ctx.tz),
    medicines: (meds.data ?? []) as Medicine[],
    doses: (doses.data ?? []) as Pick<MedicineDose, "medicine_id" | "scheduled_date" | "scheduled_time">[],
    tests: (tests.data ?? []) as PlannedTest[],
    classes: (classes.data ?? []) as FitnessClass[],
    privacy: ctx.privacy,
    tr: makeT(isLang(lang) ? lang : "en"),
  }).map((a) => ({ ...a, at: Date.parse(zonedIso(a.date, a.time, ctx.tz)) }));
  // Fetch again within 6 hours, and soon after midnight so tomorrow's second day is always there.
  return json({ alarms, tz: ctx.tz, lang: isLang(lang) ? lang : "en", refreshAt: Date.now() + 6 * 3600_000 });
});
