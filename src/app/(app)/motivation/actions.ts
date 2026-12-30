"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { todayIn } from "@/lib/dates";
import { mondayOf } from "@/lib/motivation";
import { VOICES } from "@/modules/motivation/lines";
import { PROMISE_KINDS } from "@/modules/motivation/progress";
import type { ActionResult } from "@/lib/types";

const FAILED = "Couldn't save. Run the latest database update in Supabase if this keeps happening.";
const done = (message?: string): ActionResult => {
  revalidatePath("/motivation");
  revalidatePath("/");
  return { ok: true, message };
};

async function save(values: Record<string, unknown>, message?: string): Promise<ActionResult> {
  const session = await getSession();
  const { error } = await session.supabase.from("motivation").upsert({ owner_id: session.userId, ...values });
  return error ? { error: FAILED } : done(message);
}

export async function saveVoice(voice: string): Promise<ActionResult> {
  return (VOICES as readonly string[]).includes(voice) ? save({ voice }) : { error: "Pick one of the voices." };
}

export async function saveWhy(form: FormData): Promise<ActionResult> {
  const why = String(form.get("why") ?? "").trim().slice(0, 200);
  const session = await getSession();
  return save({ why: why || null, why_on: why ? todayIn(session.profile.timezone) : null }, "Saved.");
}

export async function saveTreat(form: FormData): Promise<ActionResult> {
  const p = z.object({ name: z.string().trim().min(1).max(80), goal: z.coerce.number().int().min(1).max(1_000_000), per: z.coerce.number().int().min(1).max(100_000) })
    .safeParse({ name: form.get("name"), goal: form.get("goal"), per: form.get("per") });
  if (!p.success) return { error: "Name the treat, what it costs and what each workout adds." };
  const session = await getSession();
  const { data } = await session.supabase.from("motivation").select("treat_name, treat_since").eq("owner_id", session.userId).maybeSingle();
  const old = data as { treat_name: string | null; treat_since: string | null } | null;
  // Changing the price keeps what you've saved; a new treat starts from today.
  const since = old?.treat_name === p.data.name && old.treat_since ? old.treat_since : todayIn(session.profile.timezone);
  return save({ treat_name: p.data.name, treat_goal: p.data.goal, treat_per: p.data.per, treat_since: since }, "Saved.");
}

export async function removeTreat(): Promise<ActionResult> {
  return save({ treat_name: null, treat_goal: null, treat_per: null, treat_since: null });
}

export async function savePromise(form: FormData): Promise<ActionResult> {
  const p = z.object({ kind: z.enum(PROMISE_KINDS), title: z.string().trim().min(1).max(80), target: z.coerce.number().int().min(1).max(7) })
    .safeParse({ kind: form.get("kind"), title: form.get("title"), target: form.get("target") });
  if (!p.success) return { error: "Say what you'll do and how many times." };
  const session = await getSession();
  const { error } = await session.supabase.from("weekly_promises").upsert({ owner_id: session.userId, week_start: mondayOf(todayIn(session.profile.timezone)), ...p.data });
  return error ? { error: FAILED } : done("Promise made.");
}

/** Tick (or untick) today on this week's promise. */
export async function tickPromise(on: boolean): Promise<ActionResult> {
  const session = await getSession();
  const today = todayIn(session.profile.timezone);
  const week = mondayOf(today);
  const { data } = await session.supabase.from("weekly_promises").select("ticks").eq("owner_id", session.userId).eq("week_start", week).maybeSingle();
  if (!data) return { error: "There's no promise this week." };
  const rest = ((data as { ticks: string[] }).ticks ?? []).filter((d) => d !== today);
  const { error } = await session.supabase.from("weekly_promises").update({ ticks: on ? [...rest, today] : rest }).eq("owner_id", session.userId).eq("week_start", week);
  return error ? { error: FAILED } : done();
}

export async function removePromise(): Promise<ActionResult> {
  const session = await getSession();
  const { error } = await session.supabase.from("weekly_promises").delete().eq("owner_id", session.userId).eq("week_start", mondayOf(todayIn(session.profile.timezone)));
  return error ? { error: FAILED } : done();
}
