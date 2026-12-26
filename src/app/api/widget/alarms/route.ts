import { addDays, localDate, localTime, todayIn, zonedIso } from "@/lib/dates";
import { json, widgetRoute, type WidgetCtx } from "@/lib/widget/auth";
import { enabledModules } from "@/lib/widget/summary";
import { planAlarms, type PlannedAlarm } from "@/modules/alarms/plan";
import { watchPlans } from "@/lib/family-watch";

import type { FitnessClass, Medicine, MedicineDose, Supplement } from "@/lib/types";
import { isDueOn } from "@/modules/schedule";
import { supplementRepeat, timingTimes } from "@/modules/supplements/meta";
import { isLang, makeT, type T } from "@/lib/i18n/core";
import type { PlannedTest } from "@/modules/medical/planned";

/** A private phone: a family alert says whose it is, not what. */
const hideNames = <A extends PlannedAlarm>(a: A, tr: T): A => ({ ...a, title: tr("Family alert"), body: "", speak: `${tr("Family alert")}.`, items: a.items.map((i) => ({ ...i, label: i.supp ? tr("Supplement") : tr("Medicine"), note: null })) });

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
  const [meds, doses, tests, classes, profile, supps, suppLogs] = await Promise.all([
    enabled.has("medicines") ? ctx.db.from("medicines").select("*").eq("owner_id", ctx.userId).eq("active", true) : none,
    enabled.has("medicines") ? ctx.db.from("medicine_doses").select("medicine_id, scheduled_date, scheduled_time").eq("owner_id", ctx.userId).gte("scheduled_date", today).lte("scheduled_date", addDays(today, 1)) : none,
    enabled.has("medical_records") ? ctx.db.from("planned_tests").select("*").eq("owner_id", ctx.userId).gte("due_on", today).lte("due_on", addDays(today, 2)) : none,
    enabled.has("fitness") ? ctx.db.from("fitness_classes").select("*").eq("owner_id", ctx.userId).eq("active", true) : none,
    ctx.db.from("profiles").select("language, supplement_times").eq("id", ctx.userId).maybeSingle(),
    enabled.has("supplements") ? ctx.db.from("supplements").select("*").eq("owner_id", ctx.userId).eq("active", true) : none,
    enabled.has("supplements") ? ctx.db.from("supplement_logs").select("supplement_id, log_date").eq("owner_id", ctx.userId).gte("log_date", today) : none,
  ]);
  // Supplements that ring: their timing's clock time, and the days (today, tomorrow) they're due.
  const sTimes = timingTimes((profile.data as { supplement_times?: Record<string, string> | null } | null)?.supplement_times ?? null);
  const supplements = ((supps.data ?? []) as (Supplement & { created_at: string })[])
    .filter((x) => x.ring_alarm !== false && sTimes[x.timing])
    .map((x) => ({ id: x.id, name: x.name, dose: x.dose, time: sTimes[x.timing]!, dueOn: [today, addDays(today, 1)].filter((d) => isDueOn(supplementRepeat(x, (iso) => localDate(iso, ctx.tz)), d)), pill_shape: (x as { pill_shape?: string | null }).pill_shape, pill_color: (x as { pill_color?: string | null }).pill_color, stock_count: x.stock_count }));
  const suppTaken = new Set(((suppLogs.data ?? []) as { supplement_id: string; log_date: string }[]).map((l) => `${l.supplement_id}|${l.log_date}`));
  const lang = (profile.data as { language?: string } | null)?.language;
  const alarms = planAlarms({
    today,
    now: localTime(new Date(), ctx.tz),
    medicines: (meds.data ?? []) as Medicine[],
    doses: (doses.data ?? []) as Pick<MedicineDose, "medicine_id" | "scheduled_date" | "scheduled_time">[],
    tests: (tests.data ?? []) as PlannedTest[],
    classes: (classes.data ?? []) as FitnessClass[],
    supplements,
    suppTaken,
    privacy: ctx.privacy,
    tr: makeT(isLang(lang) ? lang : "en"),
  }).map((a) => ({ ...a, at: Date.parse(zonedIso(a.date, a.time, ctx.tz)) }));
  const tr = makeT(isLang(lang) ? lang : "en");
  const caring = await carerAlarms(ctx, today, tr);
  // Items family chose to alert this person about ("Alert family" on a medicine, supplement or test).
  const watching = (await watchPlans(ctx.db, ctx.userId, ctx.householdId, tr)).map((a) => (ctx.privacy === "private" ? hideNames(a, tr) : a));
  // Fetch again within 6 hours, and soon after midnight so tomorrow's second day is always there.
  return json({ alarms: [...alarms, ...caring, ...watching].sort((a, b) => a.at - b.at), tz: ctx.tz, lang: isLang(lang) ? lang : "en", refreshAt: Date.now() + 6 * 3600_000 });
});

/**
 * Hand-over: the dose alarms of people who handed theirs to this person (until a date), as long as they still share
 * Medicines with write access and live in the same household. Each item carries `ownerId`, so Taken logs it for them.
 */
async function carerAlarms(ctx: WidgetCtx, today: string, tr: T) {
  const { data: hand } = await ctx.db.from("notification_prefs").select("user_id, alarm_handover_until").eq("alarm_handover_to", ctx.userId).gte("alarm_handover_until", today);
  const out: (ReturnType<typeof planAlarms>[number] & { at: number })[] = [];
  for (const h of (hand ?? []) as { user_id: string; alarm_handover_until: string }[]) {
    const [{ data: share }, { data: member }, { data: owner }] = await Promise.all([
      ctx.db.from("module_shares").select("level").eq("owner_id", h.user_id).eq("grantee_id", ctx.userId).eq("module_key", "medicines").maybeSingle(),
      ctx.db.from("household_members").select("user_id").eq("household_id", ctx.householdId).eq("user_id", h.user_id).maybeSingle(),
      ctx.db.from("profiles").select("display_name, timezone").eq("id", h.user_id).maybeSingle(),
    ]);
    if (share?.level !== "write" || !member || !owner) continue;
    const tz = (owner.timezone as string) || ctx.tz;
    const ownerToday = todayIn(tz);
    const [meds, doses] = await Promise.all([
      ctx.db.from("medicines").select("*").eq("owner_id", h.user_id).eq("active", true),
      ctx.db.from("medicine_doses").select("medicine_id, scheduled_date, scheduled_time").eq("owner_id", h.user_id).gte("scheduled_date", ownerToday).lte("scheduled_date", addDays(ownerToday, 1)),
    ]);
    const name = owner.display_name as string;
    const planned = planAlarms({ today: ownerToday, now: localTime(new Date(), tz), medicines: (meds.data ?? []) as Medicine[], doses: (doses.data ?? []) as Pick<MedicineDose, "medicine_id" | "scheduled_date" | "scheduled_time">[], tests: [], privacy: "full", tr });
    for (const a of planned) {
      if (a.kind !== "dose" || a.date > h.alarm_handover_until) continue;
      out.push({
        ...a,
        id: `care:${h.user_id}:${a.id}`,
        title: tr("{what} (for {name})", { name, what: a.title }),
        speak: `${tr("For {name}", { name })}. ${a.speak}`,
        items: a.items.map((i) => ({ ...i, ownerId: h.user_id })),
        at: Date.parse(zonedIso(a.date, a.time, tz)),
      });
    }
  }
  return out;
}

