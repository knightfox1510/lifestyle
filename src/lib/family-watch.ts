import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, localDate, localTime, todayIn, zonedIso } from "@/lib/dates";
import type { Medicine, MedicineDose, Supplement } from "@/lib/types";
import type { PlannedTest } from "@/modules/medical/planned";
import { isDueOn } from "@/modules/schedule";
import { supplementRepeat, timingTimes } from "@/modules/supplements/meta";
import { planAlarms, type PlannedAlarm } from "@/modules/alarms/plan";
import { watchAlarms, type Watch, type WatchKind } from "@/modules/alarms/watch";
import type { T } from "@/lib/i18n/meta";

export const WATCH_MODULE: Record<WatchKind, string> = { medicine: "medicines", supplement: "supplements", test: "medical_records" };

type Row = Watch & { owner_id: string; household_id: string };

/**
 * The family alerts that ring for one person (the watcher): for each owner who chose items for them, the owner's
 * own plan narrowed to those items. Kept only while they live in the same household, the section is on there and
 * the owner still shares it with the watcher (any access; Taken needs write). `db` is the service-role client, so
 * every query here is scoped by hand.
 */
/** `since`: leave out what rang before this moment (default now); the 5-minute push job looks back over its window. */
export async function watchPlans(db: SupabaseClient, watcherId: string, householdId: string, tr: T, since = new Date()): Promise<(PlannedAlarm & { at: number })[]> {
  const { data } = await db.from("family_watches").select("owner_id, household_id, item_kind, item_id, mode, after_min").eq("watcher_id", watcherId).eq("household_id", householdId);
  const rows = (data ?? []) as Row[];
  const out: (PlannedAlarm & { at: number })[] = [];
  for (const ownerId of [...new Set(rows.map((r) => r.owner_id))]) {
    const [{ data: member }, { data: owner }, { data: shares }, { data: mods }] = await Promise.all([
      db.from("household_members").select("user_id").eq("household_id", householdId).eq("user_id", ownerId).maybeSingle(),
      db.from("profiles").select("display_name, timezone, supplement_times").eq("id", ownerId).maybeSingle(),
      db.from("module_shares").select("module_key, level").eq("owner_id", ownerId).eq("grantee_id", watcherId),
      db.from("household_modules").select("module_key").eq("household_id", householdId).eq("enabled", true),
    ]);
    if (!member || !owner) continue;
    const on = new Set(((mods ?? []) as { module_key: string }[]).map((m) => m.module_key));
    const level = new Map(((shares ?? []) as { module_key: string; level: string }[]).map((s) => [s.module_key, s.level]));
    const watches = rows.filter((r) => r.owner_id === ownerId && on.has(WATCH_MODULE[r.item_kind]) && level.has(WATCH_MODULE[r.item_kind]));
    if (!watches.length) continue;
    const want = new Set(watches.map((w) => w.item_kind));
    const tz = (owner.timezone as string) || "Asia/Kolkata";
    const today = todayIn(tz);
    const none = Promise.resolve({ data: [] as unknown[] });
    const [meds, doses, supps, suppLogs, tests] = await Promise.all([
      want.has("medicine") ? db.from("medicines").select("*").eq("owner_id", ownerId).eq("active", true) : none,
      want.has("medicine") ? db.from("medicine_doses").select("medicine_id, scheduled_date, scheduled_time").eq("owner_id", ownerId).gte("scheduled_date", today).lte("scheduled_date", addDays(today, 1)) : none,
      want.has("supplement") ? db.from("supplements").select("*").eq("owner_id", ownerId).eq("active", true) : none,
      want.has("supplement") ? db.from("supplement_logs").select("supplement_id, log_date").eq("owner_id", ownerId).gte("log_date", today) : none,
      want.has("test") ? db.from("planned_tests").select("*").eq("owner_id", ownerId).gte("due_on", today).lte("due_on", addDays(today, 2)) : none,
    ]);
    const sTimes = timingTimes((owner.supplement_times as Record<string, string> | null) ?? null);
    const planned = planAlarms({
      today, now: "00:00", privacy: "full", tr,
      medicines: (meds.data ?? []) as Medicine[],
      doses: (doses.data ?? []) as Pick<MedicineDose, "medicine_id" | "scheduled_date" | "scheduled_time">[],
      tests: (tests.data ?? []) as PlannedTest[],
      supplements: ((supps.data ?? []) as (Supplement & { created_at: string })[]).filter((x) => sTimes[x.timing]).map((x) => ({
        id: x.id, name: x.name, dose: x.dose, time: sTimes[x.timing]!, dueOn: [today, addDays(today, 1)].filter((d) => isDueOn(supplementRepeat(x, (iso) => localDate(iso, tz)), d)),
        pill_shape: (x as { pill_shape?: string | null }).pill_shape, pill_color: (x as { pill_color?: string | null }).pill_color, stock_count: x.stock_count,
      })),
      suppTaken: new Set(((suppLogs.data ?? []) as { supplement_id: string; log_date: string }[]).map((l) => `${l.supplement_id}|${l.log_date}`)),
    });
    const alarms = watchAlarms({
      planned, watches, ownerId, ownerName: owner.display_name as string, today, now: localTime(since, tz), tr,
      canLog: (k) => level.get(WATCH_MODULE[k]) === "write",
    });
    for (const a of alarms) out.push({ ...a, at: Date.parse(zonedIso(a.date, a.time, tz)) });
  }
  return out;
}

/** Whether `watcherId` may log `kind` item `itemId` for `ownerId` from a family alert (a watch on it, write access, same home). */
export async function mayLogFromWatch(db: SupabaseClient, o: { watcherId: string; ownerId: string; householdId: string; kind: WatchKind; itemId: string }): Promise<boolean> {
  const [{ data: w }, { data: share }, { data: member }] = await Promise.all([
    db.from("family_watches").select("id").eq("owner_id", o.ownerId).eq("watcher_id", o.watcherId).eq("item_kind", o.kind).eq("item_id", o.itemId).eq("household_id", o.householdId).maybeSingle(),
    db.from("module_shares").select("level").eq("owner_id", o.ownerId).eq("grantee_id", o.watcherId).eq("module_key", WATCH_MODULE[o.kind]).maybeSingle(),
    db.from("household_members").select("user_id").eq("household_id", o.householdId).eq("user_id", o.ownerId).maybeSingle(),
  ]);
  return Boolean(w && share?.level === "write" && member);
}
