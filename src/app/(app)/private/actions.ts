"use server";

import { z } from "zod";
import { refreshModule } from "@/lib/guards";
import { getSession } from "@/lib/session";
import { todayIn } from "@/lib/dates";
import type { ActionResult } from "@/lib/types";
import { PRIVATE_KINDS } from "@/modules/private-log/meta";
import { DRINK_BY_ID, MIXERS, drinkTotals, kcalForAbv } from "@/modules/alcohol/drinks";

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const entrySchema = z.object({
  kind: z.enum(PRIVATE_KINDS),
  detail: z.preprocess(blank, z.string().trim().max(60).nullable()),
  amount: z.preprocess(blank, z.coerce.number().positive().max(100).nullable()),
  occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.preprocess(blank, z.string().trim().max(500).nullable()),
  // A measured drink: one serving's ml, how many, the mixer, and the strength for one not in the list.
  ml: z.preprocess(blank, z.coerce.number().positive().max(5000).nullable()).optional(),
  count: z.preprocess(blank, z.coerce.number().positive().max(30).nullable()).optional(),
  mixer: z.preprocess(blank, z.enum(MIXERS.map((m) => m.key) as [string, ...string[]]).nullable()).optional(),
  abv: z.preprocess(blank, z.coerce.number().min(0).max(96).nullable()).optional(),
});

/** Only the owner writes their private log (a partner it's shared with can only look). */
export async function addPrivateEntry(input: z.input<typeof entrySchema>): Promise<ActionResult & { id?: string }> {
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data.kind === "other" && !parsed.data.detail) return { error: "Say what it was." };
  const { ml, count, mixer, abv, ...entry } = parsed.data;
  let measured = {};
  if (entry.kind === "alcohol" && ml) {
    // Strength and energy come from the drinks list (not the client), or from the strength given for your own drink.
    const drink = entry.detail ? DRINK_BY_ID.get(entry.detail) : undefined;
    const strength = drink?.abv ?? abv;
    if (strength == null) return { error: "How strong is it? Add the % alcohol from the label." };
    const kcal100 = drink?.kcal100 ?? kcalForAbv(strength);
    const t = drinkTotals({ ml, abv: strength, kcal100, mixer: (mixer ?? "none") as never, count: count ?? 1 });
    if (t.standardDrinks > 100) return { error: "That's more than 100 standard drinks: check the amount." };
    entry.amount = Math.max(0.1, t.standardDrinks);
    measured = { volume_ml: t.totalMl, abv: strength, alcohol_g: t.alcoholG, kcal: t.kcal, mixer: mixer && mixer !== "none" ? mixer : null };
  }
  const session = await getSession();
  const { data, error } = await session.supabase
    .from("private_logs")
    .insert({ ...entry, ...measured, owner_id: session.userId, household_id: session.household.id })
    .select("id")
    .single();
  if (error) return { error: error.code === "42P01" ? "Run the latest database update in Supabase first." : "Couldn't save." };
  refreshModule("/private");
  if (entry.kind === "alcohol") refreshModule("/food");
  return { ok: true, id: data.id };
}

export async function deletePrivateEntry(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { error: "Not found" };
  const session = await getSession();
  const { error } = await session.supabase.from("private_logs").delete().eq("id", id).eq("owner_id", session.userId);
  if (error) return { error: "Couldn't delete." };
  refreshModule("/private");
  refreshModule("/food");
  return { ok: true };
}

/** For Log → Drinks: today and your recent drinks (one serving each), newest first. */
export async function getDrinkPickerData(): Promise<{ today: string; recent: { detail: string; ml: number }[] } | null> {
  const session = await getSession();
  if (!session.isModuleEnabled("private_log")) return null;
  const today = todayIn(session.profile.timezone);
  const { data } = await session.supabase.from("private_logs").select("detail, volume_ml").eq("owner_id", session.userId).eq("kind", "alcohol").not("volume_ml", "is", null).order("created_at", { ascending: false }).limit(40);
  const recent = ((data ?? []) as { detail: string | null; volume_ml: number }[]).filter((r) => r.detail).map((r) => ({ detail: r.detail!, ml: Number(r.volume_ml) })).filter((r, i, a) => a.findIndex((x) => x.detail === r.detail) === i).slice(0, 4);
  return { today, recent };
}

/** Lets the AI coach count drinks (alcohol matters for fat loss and sleep). Nothing else from the log is ever sent. */
export async function setAlcoholForAi(on: boolean): Promise<ActionResult> {
  const session = await getSession();
  const { error } = await session.supabase.from("profiles").update({ ai_include_alcohol: on }).eq("id", session.userId);
  if (error) return { error: "Run the latest database update in Supabase first." };
  refreshModule("/private");
  return { ok: true, message: on ? "The AI coach can now count your drinks." : "Drinks are no longer sent to the AI coach." };
}
