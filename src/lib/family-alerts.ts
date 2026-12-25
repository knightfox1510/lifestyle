import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { localDate, localTime } from "@/lib/dates";
import { notifyUser } from "@/lib/push";
import { makeT, isLang } from "@/lib/i18n/core";
import { lateDoses } from "@/modules/alarms/family";
import type { Medicine } from "@/lib/types";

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
