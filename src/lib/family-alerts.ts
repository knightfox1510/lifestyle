import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { localDate, localTime } from "@/lib/dates";
import { notifyUser } from "@/lib/push";
import { makeT, isLang } from "@/lib/i18n/core";
import { lateDoses } from "@/modules/alarms/family";
import type { Medicine } from "@/lib/types";
import { watchPlans } from "@/lib/family-watch";

/**
 * For each person who turned on "Tell family if a dose is late": the household members they share Medicines with
 * get one heads-up per late dose time ("Riya's 8:00 medicine isn't marked yet"), never which medicine. Those with
 * write access get "{name} took it", which logs it for them. Runs with the 5-minute reminder job.
 */
export async function runFamilyDoseAlerts(admin: SupabaseClient, now = new Date()): Promise<number> {
  const { data: prefs } = await admin.from("notification_prefs").select("user_id, dose_alert_after").eq("dose_alert_family", true);
  if (!prefs?.length) return 0;
  let sent = 0;
  for (const p of prefs as { user_id: string; dose_alert_after: number }[]) {
    try {
      const { data: owner } = await admin.from("profiles").select("id, display_name, timezone, active_household_id").eq("id", p.user_id).maybeSingle();
      if (!owner?.active_household_id) continue;
      const hid = owner.active_household_id as string;
      const tz = (owner.timezone as string) || "Asia/Kolkata";
      const today = localDate(now, tz);
      const [{ data: mod }, { data: shares }, { data: members }] = await Promise.all([
        admin.from("household_modules").select("enabled").eq("household_id", hid).eq("module_key", "medicines").maybeSingle(),
        admin.from("module_shares").select("grantee_id, level").eq("owner_id", owner.id).eq("module_key", "medicines"),
        admin.from("household_members").select("user_id").eq("household_id", hid),
      ]);
      if (!mod?.enabled) continue;
      const inHome = new Set(((members ?? []) as { user_id: string }[]).map((m) => m.user_id));
      const family = ((shares ?? []) as { grantee_id: string; level: "read" | "write" }[]).filter((s) => inHome.has(s.grantee_id));
      if (!family.length) continue;
      const [{ data: meds }, { data: doses }, { data: close }] = await Promise.all([
        admin.from("medicines").select("*").eq("owner_id", owner.id).eq("active", true),
        admin.from("medicine_doses").select("medicine_id, scheduled_time").eq("owner_id", owner.id).eq("scheduled_date", today),
        admin.from("day_closes").select("skipped").eq("owner_id", owner.id).eq("day", today).maybeSingle(),
      ]);
      const late = lateDoses({
        medicines: (meds ?? []) as Medicine[],
        doses: (doses ?? []) as { medicine_id: string; scheduled_time: string }[],
        skipped: new Set(((close?.skipped as string[] | null) ?? [])),
        today,
        now: localTime(now, tz),
        after: p.dose_alert_after,
      });
      for (const slot of late) {
        for (const f of family) {
          const { data: fp } = await admin.from("profiles").select("language").eq("id", f.grantee_id).maybeSingle();
          const tr = makeT(isLang(fp?.language) ? fp!.language : "en");
          const r = await notifyUser(admin, f.grantee_id, {
            kind: "family_dose",
            refKey: `famdose:${owner.id}:${today}:${slot.time}`,
            title: `💊 ${tr("{name}'s {time} medicine isn't marked yet", { name: owner.display_name, time: slot.time })}`,
            body: tr("A quick call or message might help."),
            url: "/medicines",
            ...(f.level === "write"
              ? { actions: [{ action: "dose-taken", title: tr("{name} took it", { name: owner.display_name }) }], data: { ownerId: owner.id as string, medicineIds: slot.medicineIds.join(","), time: slot.time, date: today } }
              : {}),
          });
          if (r === "sent") sent += 1;
        }
      }
    } catch (err) {
      console.error("family dose alert failed", p.user_id, err);
    }
  }
  return sent;
}

/**
 * Family alerts on chosen items, as a push (for phones without the Android alarm, or as well as it): what fell due in
 * the last five minutes for each watcher. One per alarm (the notification log drops repeats). A medicine they may log
 * for the owner gets "{name} took it".
 */
export async function runWatchAlerts(admin: SupabaseClient, now = new Date()): Promise<number> {
  const { data } = await admin.from("family_watches").select("watcher_id, household_id");
  const pairs = [...new Set(((data ?? []) as { watcher_id: string; household_id: string }[]).map((r) => `${r.watcher_id}|${r.household_id}`))];
  let sent = 0;
  for (const pair of pairs) {
    const [watcherId, householdId] = pair.split("|");
    try {
      const { data: wp } = await admin.from("profiles").select("language").eq("id", watcherId).maybeSingle();
      const tr = makeT(isLang(wp?.language) ? wp!.language : "en");
      const since = new Date(now.getTime() - 5 * 60_000);
      const due = (await watchPlans(admin, watcherId, householdId, tr, since)).filter((a) => a.at > since.getTime() && a.at <= now.getTime());
      for (const a of due) {
        const ownerId = a.id.split(":")[1];
        const meds = a.items.filter((i) => !i.supp && i.ownerId);
        const r = await notifyUser(admin, watcherId, {
          kind: "family_watch",
          refKey: a.id,
          title: `${a.kind === "fast" || a.kind === "leave" ? "🩺" : "💊"} ${a.title}`,
          body: a.body.split("\n")[0] ?? "",
          url: a.kind === "fast" || a.kind === "leave" ? "/medical" : "/medicines",
          ...(meds.length && meds.length === a.items.length
            ? { actions: [{ action: "dose-taken", title: tr("Taken") }], data: { ownerId, medicineIds: meds.map((i) => i.medicineId).join(","), time: meds[0].time, date: meds[0].date } }
            : {}),
        });
        if (r === "sent") sent += 1;
      }
    } catch (err) {
      console.error("family watch alert failed", watcherId, err);
    }
  }
  return sent;
}
