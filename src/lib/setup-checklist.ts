import "server-only";

import type { AppSession } from "@/lib/session";
import { MODULES } from "@/modules/registry";
import { currentPacks, orderSetup } from "@/modules/packs";

export type SetupItem = { key: string; label: string; href: string; done: boolean };

/**
 * What's left to set up, for the checklist on Today: only items for features you use, each
 * linking to where it's done. Reads your own rows (counts and a few columns).
 */
export async function setupChecklist(session: AppSession, t: (k: string) => string): Promise<SetupItem[]> {
  const me = session.userId;
  const db = session.supabase;
  const shown = (k: string) => session.isShown(k);
  const none = Promise.resolve({ data: null, count: null });
  const [mp, goal, ng, wp, push, widget, shares, goals] = await Promise.all([
    shown("body_recomp") && session.isModuleEnabled("medical_records") ? db.from("medical_profiles").select("height_cm, sex").eq("owner_id", me).maybeSingle() : none,
    shown("body_recomp") ? db.from("body_goals").select("target_weight_kg").eq("owner_id", me).maybeSingle() : none,
    shown("food_diary") ? db.from("nutrition_goals").select("protein_g, water_ml").eq("owner_id", me).maybeSingle() : none,
    db.from("notification_prefs").select("water_target_ml").eq("user_id", me).maybeSingle(),
    db.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", me),
    db.from("widget_tokens").select("id", { count: "exact", head: true }).eq("user_id", me),
    session.partner ? db.from("module_shares").select("module_key", { count: "exact", head: true }).eq("owner_id", me) : none,
    shown("goals") ? db.from("goals").select("id", { count: "exact", head: true }).eq("owner_id", me) : none,
  ]);
  const items: SetupItem[] = [];
  const add = (on: boolean, key: string, label: string, href: string, done: boolean) => on && items.push({ key, label, href, done });
  const body = mp.data as { height_cm: number | null; sex: string | null } | null;
  add(shown("body_recomp") && session.isModuleEnabled("medical_records"), "basics", t("Height and sex, for BMI and calories"), "/body#basics", Boolean(body?.height_cm && body?.sex));
  add(shown("body_recomp"), "goal", t("A goal weight and date"), "/targets#weight", Boolean((goal.data as { target_weight_kg: number | null } | null)?.target_weight_kg));
  add(shown("food_diary"), "protein", t("Your calorie and protein targets"), "/targets#food", Boolean((ng.data as { protein_g: number | null } | null)?.protein_g));
  const water = (wp.data as { water_target_ml: number | null } | null)?.water_target_ml ?? (ng.data as { water_ml: number | null } | null)?.water_ml ?? null;
  add(true, "water", t("Your daily water target"), "/targets#water", water !== null);
  add(true, "reminders", t("Reminders on this phone"), "/settings/notifications", (push.count ?? 0) > 0);
  add(!session.household.solo || session.members.length > 1, "partner", t("Invite your partner"), "/settings/household", session.members.length > 1);
  add(Boolean(session.partner), "sharing", t("Choose what your partner can see"), "/settings/sharing", (shares.count ?? 0) > 0);
  add(shown("goals"), "first_goal", t("One goal for the year"), "/plan", (goals.count ?? 0) > 0);
  add(true, "widget", t("A Daybeat widget on your phone"), "/settings/widgets", (widget.count ?? 0) > 0);
  // What you came for (the packs you picked in Welcome) goes first.
  const features = MODULES.filter((m) => m.href && session.isModuleEnabled(m.key)).map((m) => m.key);
  const packs = currentPacks(new Set(features.filter((k) => session.isHiddenFor(k, me))), features);
  return orderSetup(items, packs);
}
