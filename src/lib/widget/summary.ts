import "server-only";

import { addDays, localDate, localTime, todayIn, zonedIso } from "@/lib/dates";
import { loadDays, waterSettings } from "@/lib/today";
import { streakWithRest } from "@/lib/streak";
import { extraSections, shapeSummary, type WidgetSection, type WidgetSummary } from "@/modules/widget/summary";
import { loadExtras } from "./extras";
import { loadMeetings, type MeetingsResult } from "@/lib/calendar/feed";
import type { WidgetCtx } from "./auth";
import { quietDates, quietPeriods } from "@/lib/quiet";

/** Modules the person's household has switched on. Also proves the person is still a member. */
export async function enabledModules(ctx: WidgetCtx) {
  const [mods, member] = await Promise.all([
    ctx.db.from("household_modules").select("module_key").eq("household_id", ctx.householdId).eq("enabled", true),
    ctx.db.from("household_members").select("user_id").eq("household_id", ctx.householdId).eq("user_id", ctx.userId).maybeSingle(),
  ]);
  if (!member.data) return null;
  return new Set(((mods.data ?? []) as { module_key: string }[]).map((m) => m.module_key));
}

/**
 * One round of parallel queries (after the cached token lookup), no matter how
 * many blocks are asked for. Every query is scoped to the token's own person
 * or household because the service-role client skips row-level security.
 */
export async function loadWidgetSummary(ctx: WidgetCtx, sections: Set<WidgetSection>): Promise<WidgetSummary | null> {
  const now = new Date();
  const today = todayIn(ctx.tz);
  const wantRings = sections.has("rings");
  const wantGroceries = sections.has("groceries");

  const extraWanted = extraSections(sections);
  const wantCalendar = sections.has("calendar");
  const wantTasks = sections.has("tasks");
  const [enabled, water, day, activity, quietRows, grocery, extras, cal, taskRows] = await Promise.all([
    enabledModules(ctx),
    waterSettings(ctx.db, ctx.userId),
    // Only today is needed. All goals are loaded, then filtered by what the household has on.
    loadDays(ctx.db, ctx.userId, { tz: ctx.tz, today, days: 1, enabled: { medicines: true, food: true, checkin: true }, waterTarget: 1 }),
    wantRings ? ctx.db.rpc("activity_days_core", { target: ctx.userId, since: addDays(today, -400) }) : Promise.resolve({ data: null }),
    wantRings ? quietPeriods(ctx.db, ctx.userId, addDays(today, -400)) : Promise.resolve([]),
    wantGroceries
      ? ctx.db.from("grocery_items").select("id, name, quantity").eq("household_id", ctx.householdId).eq("checked", false).is("deleted_at", null).order("created_at").limit(40)
      : Promise.resolve({ data: null }),
    extraWanted.size ? loadExtras(ctx, extraWanted, today) : Promise.resolve(undefined),
    // A slow calendar server must never hold up the rest of the widget: give it 3 s,
    // then answer without it (the fetch keeps going and warms the cache for next time).
    wantCalendar
      ? Promise.race([
          loadMeetings(ctx.db, ctx.userId, ctx.tz, today),
          new Promise<MeetingsResult>((r) => setTimeout(() => r({ connected: true, meetings: [], error: "slow" }), 3000)),
        ]).catch((): MeetingsResult => ({ connected: false }))
      : Promise.resolve(null),
    // Today's open planned tasks (your own), for apps that draw them in Next up.
    wantTasks
      ? ctx.db.from("tasks").select("id, title, planned_start, est_minutes").eq("owner_id", ctx.userId).eq("planned_date", today).is("done_at", null).is("parent_id", null).limit(20)
      : Promise.resolve({ data: null }),
  ]);
  if (!enabled) return null;
  const tasks = wantTasks && enabled.has("goals")
    ? ((taskRows.data ?? []) as { id: string; title: string; planned_start: string | null; est_minutes: number }[]).map((r) => ({ id: r.id, title: r.title, start: r.planned_start ? r.planned_start.slice(0, 5) : null, minutes: r.est_minutes, goal: null }))
    : undefined;

  const dates = activity.data ? new Set((activity.data as string[]).map((d) => String(d).slice(0, 10))) : null;
  return shapeSummary({
    name: ctx.name,
    privacy: ctx.privacy,
    nowIso: now.toISOString(),
    date: localDate(now, ctx.tz),
    now: localTime(now, ctx.tz),
    enabled: { medicines: enabled.has("medicines"), food: enabled.has("food_diary"), checkin: enabled.has("checkin"), groceries: enabled.has("groceries") },
    water,
    day: { ...day, rings: day.today.rings },
    streak: dates ? streakWithRest(dates, today, 400, quietDates(quietRows)) : null,
    groceries: (grocery.data ?? undefined) as { id: string; name: string; quantity: string | null }[] | undefined,
    extras,
    calendar: cal && cal.connected ? { meetings: cal.meetings, error: Boolean(cal.error) } : null,
    enabledModules: enabled,
    tasks,
    atToday: (t) => zonedIso(today, t, ctx.tz),
  });
}
