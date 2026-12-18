import { z } from "zod";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";
import { guessCategory } from "@/modules/groceries/meta";

/**
 * POST /api/widget/grocery
 *   { "add": "Tomatoes", "id": "<uuid>" }          add an item (id makes a retry harmless)
 *   { "toggle": "<item uuid>", "checked": true }   tick or untick one
 * The list is shared by the household; the token's household is the only one touched.
 */
const body = z.union([
  z.object({ add: z.string().trim().min(1).max(120), id: z.uuid().optional() }),
  z.object({ toggle: z.uuid(), checked: z.boolean() }),
]);

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const enabled = await enabledModules(ctx);
  if (!enabled?.has("groceries")) return json({ error: "The grocery list is turned off for your household" }, 403);

  const d = parsed.data;
  if ("add" in d) {
    const { error } = await ctx.db.from("grocery_items").upsert(
      { id: d.id ?? crypto.randomUUID(), household_id: ctx.householdId, created_by: ctx.userId, name: d.add, category: guessCategory(d.add) },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) return json({ error: "Couldn't add it" }, 500);
  } else {
    const { error } = await ctx.db
      .from("grocery_items")
      .update({ checked: d.checked, checked_by: d.checked ? ctx.userId : null, checked_at: d.checked ? new Date().toISOString() : null })
      .eq("id", d.toggle)
      .eq("household_id", ctx.householdId);
    if (error) return json({ error: "Couldn't update it" }, 500);
  }
  const summary = await loadWidgetSummary(ctx, parseSections("groceries"));
  return json({ ok: true, summary });
});
