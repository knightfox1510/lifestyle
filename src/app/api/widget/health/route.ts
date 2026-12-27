import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules } from "@/lib/widget/summary";
import { saveSessions } from "@/lib/health-connect-import";
import { exerciseKind, MIN_SESSION_MINUTES } from "@/modules/wearables/health-connect";

/**
 * POST /api/widget/health: daily totals the Daybeat Android app read from Health Connect on the phone.
 * { "days": [{ "date": "2027-01-04", "steps": 8123, "sleep_minutes": 412, "deep_sleep_minutes": 80, "resting_hr": 61,
 *   "avg_hr": 74, "active_minutes": 45, "calories_burned": 2100, "hrv_ms": 42 }],
 *   "sources": ["Zepp"], "kinds": ["steps", "sleep", "heart_rate"],
 *   "sessions": [{ "date": "2027-01-04", "start": 1799990000000, "minutes": 45, "type": 70 }] }
 * Sessions are workouts recorded by the band or phone (Health Connect exercise types); with Workouts on they become
 * workouts, skipping any you logged by hand that day and any you deleted (the same rules as the export import).
 * Only fields sent are updated (a band that doesn't record HRV never wipes one typed by hand). The caller's own
 * data only, and only with Steps & sleep (wearables) on for the household.
 */
const metric = (max: number) => z.number().min(0).max(max).optional();
const day = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  steps: metric(200000),
  resting_hr: metric(220),
  avg_hr: metric(220),
  sleep_minutes: metric(1440),
  deep_sleep_minutes: metric(1440),
  nap_minutes: metric(600),
  nap_at: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  active_minutes: metric(1440),
  calories_burned: metric(20000),
  hrv_ms: metric(500),
});
const body = z.object({
  days: z.array(day).max(60),
  sources: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  kinds: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  sessions: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), start: z.number().int().min(0), minutes: z.number().int().min(1).max(600), type: z.number().int().min(0).max(200), title: z.string().trim().max(80).nullish(), steps: z.number().int().min(0).max(200000).nullish() })).max(200).default([]),
});

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid data" }, 400);
  const enabled = await enabledModules(ctx);
  if (!enabled?.has("wearables")) return json({ error: "Steps & sleep is turned off for your household" }, 403);
  const { days, sources, kinds, sessions } = parsed.data;
  // Group days by the fields they carry, so each upsert only touches those columns.
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const d of days) {
    const { date, ...metrics } = d;
    const fields = Object.entries(metrics).filter(([, v]) => v !== undefined && v !== null);
    if (!fields.length) continue;
    const key = fields.map(([k]) => k).sort().join(",");
    groups.set(key, [...(groups.get(key) ?? []), { owner_id: ctx.userId, household_id: ctx.householdId, day: date, source: "health_connect", ...Object.fromEntries(fields.map(([k, v]) => [k, typeof v === "number" ? Math.round(v) : v])) }]);
  }
  for (const rows of groups.values()) {
    const { error } = await ctx.db.from("wearable_daily").upsert(rows, { onConflict: "owner_id,day" });
    if (error) return json({ error: "Couldn't save" }, 500);
  }
  // Workouts: short auto-detected strolls aren't workouts.
  const workouts = enabled.has("fitness")
    ? await saveSessions(ctx.db, ctx.userId, ctx.householdId, sessions.filter((x) => x.minutes >= MIN_SESSION_MINUTES).map((x) => ({ day: x.date, start: x.start, minutes: x.minutes, type: x.type, kind: exerciseKind(x.type), title: x.title ?? null, steps: x.steps ?? null }))).catch(() => 0)
    : 0;
  const lastDay = days.map((d) => d.date).sort().at(-1) ?? null;
  const admin = createAdminClient();
  const { data: prev } = await admin.from("health_connect_syncs").select("days_imported").eq("user_id", ctx.userId).maybeSingle();
  await admin.from("health_connect_syncs").upsert({
    user_id: ctx.userId, via: "app", last_run_at: new Date().toISOString(), last_status: "ok",
    last_message: days.length ? `${days.length} day${days.length === 1 ? "" : "s"}${workouts ? ` and ${workouts} new workout${workouts === 1 ? "" : "s"}` : ""} from the Daybeat app${sources.length ? ` · ${sources.join(", ")}` : ""}` : "Nothing new in Health Connect",
    last_day: lastDay, days_imported: (prev?.days_imported ?? 0) + days.length, data_sources: sources, data_kinds: kinds, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  return json({ ok: true, days: days.length, workouts });
});
