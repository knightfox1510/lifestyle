"use server";

import { z } from "zod";
import { dbErrorMessage, errorMessage, refreshModule, requireModule } from "@/lib/guards";
import { todayIn } from "@/lib/dates";
import { nextPage } from "@/modules/library/logic";
import type { ActionResult, LibraryItem } from "@/lib/types";

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const pages = z.preprocess(blank, z.coerce.number().int("Whole pages only").min(1, "At least 1").max(20000, "That's too long").nullable());

const itemSchema = z.object({
  title: z.string().trim().min(1, "Give it a title").max(160),
  author: z.preprocess(blank, z.string().trim().max(120).nullable()),
  kind: z.enum(["book", "course", "article"]).catch("book"),
  total_pages: pages,
  goal_id: z.preprocess(blank, z.string().uuid().nullable()),
  start: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

export async function addItem(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = itemSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("library");
    const { start, ...v } = parsed.data;
    const { data, error } = await session.supabase
      .from("library_items")
      .insert({ ...v, household_id: session.household.id, status: start ? "reading" : "want", started_on: start ? todayIn(session.profile.timezone) : null })
      .select("id")
      .single();
    if (error || !data) return { error: dbErrorMessage(error, "Couldn't save it.") };
    refreshModule("/library");
    return { ok: true, message: "Added.", id: data.id };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function updateItem(id: string, input: Record<string, unknown>): Promise<ActionResult> {
  const parsed = itemSchema.pick({ title: true, author: true, total_pages: true }).safeParse(Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v == null ? "" : v])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("library");
    const { data: cur } = await session.supabase.from("library_items").select("current_page").eq("id", id).maybeSingle();
    if (parsed.data.total_pages && cur && cur.current_page > parsed.data.total_pages) return { error: "You're already past that page" };
    const { data, error } = await session.supabase.from("library_items").update(parsed.data).eq("id", id).select("id");
    if (error || !data?.length) return { error: dbErrorMessage(error, "Couldn't save the changes.") };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/library");
  return { ok: true, message: "Saved." };
}

export type ProgressResult = ActionResult & { page?: number; finished?: boolean };

/** Starts a "want to read" item. */
export async function startItem(id: string): Promise<ActionResult> {
  try {
    const session = await requireModule("library");
    const { error } = await session.supabase.from("library_items").update({ status: "reading", started_on: todayIn(session.profile.timezone), finished_on: null }).eq("id", id).eq("status", "want");
    if (error) return { error: dbErrorMessage(error, "Couldn't start it.") };
    refreshModule("/library");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/**
 * Logs pages (a number to add, or the page you are now on). Reaching the last
 * page finishes the item: that's reported back so the screen can celebrate and ask for a rating.
 */
export async function logPages(id: string, change: { add: number } | { to: number }): Promise<ProgressResult> {
  try {
    const session = await requireModule("library");
    const { data } = await session.supabase.from("library_items").select("*").eq("id", id).maybeSingle();
    if (!data) return { error: "Couldn't find that" };
    const item = data as LibraryItem;
    if (item.status !== "reading") return { error: "Start it first" };
    const delta = "add" in change ? change.add : change.to - item.current_page;
    if (!Number.isFinite(delta) || ("to" in change && (change.to < 0 || !Number.isInteger(change.to)))) return { error: "Enter a page number" };
    const page = nextPage(item, delta);
    const finished = Boolean(item.total_pages) && page >= (item.total_pages ?? Infinity);
    const patch = finished
      ? { current_page: page, status: "done" as const, finished_on: todayIn(session.profile.timezone) }
      : { current_page: page };
    const { error } = await session.supabase.from("library_items").update(patch).eq("id", id);
    if (error) return { error: dbErrorMessage(error, "Couldn't save your page.") };
    refreshModule("/library");
    return { ok: true, page, finished };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Marks it finished (for items with no page count, or to call it done early), with an optional rating. */
export async function finishItem(id: string, rating: number | null): Promise<ActionResult> {
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return { error: "Pick a rating from 1 to 5" };
  try {
    const session = await requireModule("library");
    const { data } = await session.supabase.from("library_items").select("total_pages, started_on").eq("id", id).maybeSingle();
    if (!data) return { error: "Couldn't find that" };
    const today = todayIn(session.profile.timezone);
    const patch: Record<string, unknown> = { status: "done", finished_on: today, rating };
    if (data.total_pages) patch.current_page = data.total_pages;
    if (!data.started_on) patch.started_on = today;
    const { error } = await session.supabase.from("library_items").update(patch).eq("id", id);
    if (error) return { error: dbErrorMessage(error, "Couldn't save that.") };
    refreshModule("/library");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function rateItem(id: string, rating: number | null): Promise<ActionResult> {
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return { error: "Pick a rating from 1 to 5" };
  try {
    const session = await requireModule("library");
    const { error } = await session.supabase.from("library_items").update({ rating }).eq("id", id);
    if (error) return { error: dbErrorMessage(error, "Couldn't save the rating.") };
    refreshModule("/library");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function reopenItem(id: string): Promise<ActionResult> {
  const session = await requireModule("library");
  const { data, error } = await session.supabase.from("library_items").update({ status: "reading", finished_on: null }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't change it." };
  refreshModule("/library");
  return { ok: true };
}

export async function deleteItem(id: string): Promise<ActionResult> {
  const session = await requireModule("library");
  const { data, error } = await session.supabase.from("library_items").delete().eq("id", id).eq("owner_id", session.userId).select("id");
  if (error || !data?.length) return { error: "Only the person who added it can delete it." };
  refreshModule("/library");
  return { ok: true };
}
