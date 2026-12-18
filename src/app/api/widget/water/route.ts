import { z } from "zod";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";

/**
 * POST /api/widget/water  { "ml": 250, "requestId": "<uuid>" }
 * `requestId` makes a retried tap harmless: the same id never logs twice.
 * Replies with the fresh summary so the widget can redraw without a second call.
 */
const body = z.object({ ml: z.number().int().min(50).max(1500), requestId: z.uuid().optional() });

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid amount" }, 400);
  const { error } = await ctx.db.from("fluid_intake").upsert(
    {
      ...(parsed.data.requestId ? { id: parsed.data.requestId } : {}),
      owner_id: ctx.userId,
      created_by: ctx.userId,
      household_id: ctx.householdId,
      drink: "water",
      volume_ml: parsed.data.ml,
      caffeinated: false,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) return json({ error: "Couldn't save" }, 500);
  const summary = await loadWidgetSummary(ctx, parseSections("rings,next,arc"));
  return json({ ok: true, summary });
});
