"use server";

import { saved } from "@/lib/saved";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, errorMessage, refreshModule, requireModule } from "@/lib/guards";
import { todayIn } from "@/lib/dates";
import { balance } from "@/modules/jars/logic";
import type { ActionResult } from "@/lib/types";

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const day = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date").nullable());
const money = z.coerce.number({ message: "Enter an amount" }).finite().min(0.01, "Enter an amount above zero").max(100000000, "That's too large");

const jarSchema = z.object({
  name: z.string().trim().min(1, "Name the jar").max(80),
  emoji: z.preprocess(blank, z.string().trim().max(8).nullable()),
  target: money,
  target_date: day,
  scope: z.enum(["personal", "household"]).catch("personal"),
  goal_id: z.preprocess(blank, z.string().uuid().nullable()),
  remind_day: z.preprocess(blank, z.coerce.number().int("Pick a day from 1 to 28").min(1, "Pick a day from 1 to 28").max(28, "Pick a day from 1 to 28").nullable()),
  remind_amount: z.preprocess(blank, z.coerce.number().finite().min(0.01, "Enter an amount above zero").max(100000000, "That's too large").nullable()),
});

export async function addJar(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = jarSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("jars");
    if (parsed.data.target_date && parsed.data.target_date < todayIn(session.profile.timezone)) return { error: "The date to fill it by is in the past" };
    const { data, error } = await session.supabase.from("jars").insert({ ...parsed.data, household_id: session.household.id }).select("id").single();
    if (error || !data) return { error: dbErrorMessage(error, "Couldn't save the jar.") };
    refreshModule("/jars");
    return { ok: true, message: "Jar added.", id: data.id };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function updateJar(id: string, input: Record<string, unknown>): Promise<ActionResult> {
  const parsed = jarSchema.omit({ scope: true }).safeParse(Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v == null ? "" : v])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("jars");
    const { data, error } = await session.supabase.from("jars").update(parsed.data).eq("id", id).select("id");
    if (error || !data?.length) return { error: dbErrorMessage(error, "Couldn't save the changes.") };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/jars");
  return { ok: true, message: "Saved." };
}

const entrySchema = z.object({ amount: money, direction: z.enum(["in", "out"]), note: z.preprocess(blank, z.string().trim().max(120).nullable()) });

/** Put money in, or take it out (never more than is in the jar). Only what you type: Daybeat never connects to a bank. */
export async function addEntry(jarId: string, input: { amount: number | string; direction: "in" | "out"; note?: string | null }): Promise<ActionResult & { balance?: number }> {
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("jars");
    const { data: rows, error: e0 } = await session.supabase.from("jar_entries").select("amount").eq("jar_id", jarId).limit(5000);
    if (e0) return { error: dbErrorMessage(e0, "Couldn't read the jar.") };
    const have = balance((rows ?? []) as { amount: number }[]);
    const { amount, direction, note } = parsed.data;
    if (direction === "out" && amount > have) return { error: "There isn't that much in the jar" };
    const { error } = await session.supabase.from("jar_entries").insert({ jar_id: jarId, amount: direction === "out" ? -amount : amount, entry_date: todayIn(session.profile.timezone), note });
    if (error) return { error: dbErrorMessage(error, "Couldn't save that.") };
    refreshModule("/jars");
    return { ok: true, balance: Math.round((have + (direction === "out" ? -amount : amount)) * 100) / 100 };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function deleteEntry(id: string): Promise<ActionResult> {
  const session = await requireModule("jars");
  const { data: rows, error } = await session.supabase.from("jar_entries").delete().eq("id", id).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  refreshModule("/jars");
  return { ok: true };
}

export async function setJarArchived(id: string, archived: boolean): Promise<ActionResult> {
  const session = await requireModule("jars");
  const { error } = await session.supabase.from("jars").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { error: "Couldn't save that. Try again." };
  refreshModule("/jars");
  return { ok: true };
}

export async function deleteJar(id: string) {
  const session = await requireModule("jars");
  saved(await session.supabase.from("jars").delete().eq("id", id).eq("owner_id", session.userId));
  refreshModule("/jars");
  redirect("/jars");
}
