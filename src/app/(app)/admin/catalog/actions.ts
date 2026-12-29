"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUCKETS, QuotaError, buildKeysAvailable, detailNext, isBuildKey, listBucket, type BuildKey } from "@/lib/ai/catalog-build";
import { resetCatalogCache } from "@/lib/nutrition/catalog";
import { energyAddsUp } from "@/modules/nutrition/catalog-verify";
import type { ActionResult } from "@/lib/types";
import { importIfct, importIndb, importOffPage } from "@/lib/nutrition/library-import";
import { LIBRARY_SOURCES, SOURCE_NAME, type LibrarySource } from "@/modules/nutrition/library";

const isLibrarySource = (v: string): v is LibrarySource => (LIBRARY_SOURCES as readonly string[]).includes(v);

async function admin() {
  const session = await getSession();
  if (!isAdmin(session.email)) throw new Error("Only admins can do that.");
  return session;
}

/** Which groups have been listed already. */
async function listedBuckets(): Promise<string[]> {
  const { data } = await createAdminClient().from("app_settings").select("value").eq("key", "catalog_lists").maybeSingle();
  return Array.isArray(data?.value) ? (data!.value as string[]) : [];
}

/** The key the build uses (chosen on the page, remembered for next time). */
export async function setCatalogKey(key: string): Promise<ActionResult> {
  try {
    const session = await admin();
    if (!isBuildKey(key)) return { error: "Pick a key." };
    if (!(await buildKeysAvailable(session.userId))[key]) return { error: "That key isn't set up." };
    await createAdminClient().from("app_settings").upsert({ key: "catalog_key", value: key, updated_at: new Date().toISOString() });
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** One step of the build: list the next group, or detail the next few items. The page calls it until done. */
export async function catalogStep(source: BuildKey): Promise<ActionResult & { phase?: "list" | "detail" | "done"; note?: string; left?: number; quota?: "minute" | "day" }> {
  try {
    const session = await admin();
    if (!isBuildKey(source)) return { error: "Pick a key." };
    const done = await listedBuckets();
    const next = BUCKETS.find((b) => !done.includes(b.id));
    const db = createAdminClient();
    if (next) {
      const r = await listBucket(next.id, session.userId, source);
      await db.from("app_settings").upsert({ key: "catalog_lists", value: [...done, next.id], updated_at: new Date().toISOString() });
      return { ok: true, phase: "list", note: `${next.label.split(" (")[0]}: ${r.added} new foods listed (${done.length + 1} of ${BUCKETS.length} groups)` };
    }
    const r = await detailNext(session.userId, source);
    if (!r.done) { resetCatalogCache(); revalidatePath("/admin/catalog"); return { ok: true, phase: "done", note: "All done.", left: 0 }; }
    return { ok: true, phase: "detail", note: `Checked ${r.done}: ${r.verified} verified${r.labels ? ` (${r.labels} from real labels, no AI)` : ""}, ${r.flagged} to review. ${r.left} left.`, left: r.left };
  } catch (e) {
    if (e instanceof QuotaError) return { error: e.message, quota: e.scope };
    return { error: (e as Error).message };
  }
}

const reviewSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "reject", "restore"]),
  calories: z.number().min(0).max(950).optional(),
  protein_g: z.number().min(0).max(100).optional(),
  carbs_g: z.number().min(0).max(100).optional(),
  fat_g: z.number().min(0).max(100).optional(),
});

/** Approve (optionally with corrected numbers), reject, or put back an item. */
export async function catalogReview(input: unknown): Promise<ActionResult> {
  try {
    await admin();
    const p = reviewSchema.safeParse(input);
    if (!p.success) return { error: "Check the numbers." };
    const db = createAdminClient();
    const { data: row } = await db.from("food_catalog").select("per100, checks").eq("id", p.data.id).maybeSingle();
    if (!row) return { error: "Not found." };
    const per100 = { ...(row.per100 as Record<string, number> | null ?? {}) };
    for (const k of ["calories", "protein_g", "carbs_g", "fat_g"] as const) if (p.data[k] !== undefined) per100[k] = p.data[k]!;
    if (p.data.decision === "approve" && !energyAddsUp({ calories: per100.calories ?? 0, protein_g: per100.protein_g ?? 0, carbs_g: per100.carbs_g ?? 0, fat_g: per100.fat_g ?? 0, fiber_g: per100.fiber_g })) {
      return { error: "Those calories don't match protein, carbs and fat (4/4/9 per gram). Fix one of them first." };
    }
    const status = p.data.decision === "approve" ? "approved" : p.data.decision === "reject" ? "rejected" : "flagged";
    await db.from("food_catalog").update({ status, per100, updated_at: new Date().toISOString(), checks: { ...(row.checks as object ?? {}), reviewed_at: new Date().toISOString() } }).eq("id", p.data.id);
    resetCatalogCache();
    revalidatePath("/admin/catalog");
    return { ok: true, message: status === "approved" ? "Approved: it's live." : status === "rejected" ? "Rejected." : "Back in review." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Start again for one group (lists it again on the next build step). */
export async function catalogRelist(bucketId: string): Promise<ActionResult> {
  try {
    await admin();
    const done = (await listedBuckets()).filter((b) => b !== bucketId);
    await createAdminClient().from("app_settings").upsert({ key: "catalog_lists", value: done, updated_at: new Date().toISOString() });
    revalidatePath("/admin/catalog");
    return { ok: true, message: "It will be listed again (new foods only) on the next build." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** One step of a public database import. Open Food Facts comes a page at a time; the others in one go. */
export async function libraryStep(source: string, page = 1): Promise<ActionResult & { note?: string; next?: number | null; busy?: boolean }> {
  try {
    await admin();
    if (!isLibrarySource(source) || !Number.isInteger(page) || page < 1 || page > 2000) return { error: "Unknown database." };
    if (source !== "off") {
      const n = source === "indb" ? await importIndb() : await importIfct();
      revalidatePath("/admin/catalog");
      return { ok: true, note: `${SOURCE_NAME[source]}: ${n} foods.`, next: null };
    }
    const r = await importOffPage(page);
    if (r.busy) return { ok: true, busy: true, next: page, note: "Open Food Facts is busy: trying that page again." };
    const next = page < r.pages ? page + 1 : null;
    await createAdminClient().from("app_settings").upsert({ key: "library_off_page", value: next ?? 1, updated_at: new Date().toISOString() });
    if (!next) revalidatePath("/admin/catalog");
    return { ok: true, next, note: `Open Food Facts: page ${page} of ${r.pages}, ${r.saved} foods saved.` };
  } catch (e) {
    return { error: (e as Error).message === "busy" ? "That site is busy. Try again in a minute." : (e as Error).message };
  }
}

/** Takes one database's foods out again. What's already in diaries stays. */
export async function removeLibrary(source: string): Promise<ActionResult> {
  try {
    await admin();
    if (!isLibrarySource(source)) return { error: "Unknown database." };
    const db = createAdminClient();
    const { error } = await db.from("food_library").delete().eq("source", source);
    if (error) return { error: error.message };
    if (source === "off") await db.from("app_settings").delete().eq("key", "library_off_page");
    revalidatePath("/admin/catalog");
    return { ok: true, message: `${SOURCE_NAME[source]} removed.` };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
