import { saved } from "@/lib/saved";
import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules } from "@/lib/widget/summary";
import { mayLogFromWatch } from "@/lib/family-watch";

/**
 * POST /api/widget/supplement  { "supplementId": "<uuid>", "ownerId"?: "<uuid>" }
 * Ticks one of the caller's own active supplements for today (from the alarm's Taken). Repeating it does nothing more;
 * stock goes down once, as when ticked in the app.
 */
const body = z.object({ supplementId: z.uuid(), ownerId: z.uuid().optional() });

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid supplement" }, 400);
  const enabled = await enabledModules(ctx);
  if (!enabled?.has("supplements")) return json({ error: "Supplements are turned off for your household" }, 403);
  // Someone else's: only from a family alert they set on it for the caller, with write access (same household).
  const owner = parsed.data.ownerId ?? ctx.userId;
  let tz = ctx.tz;
  if (owner !== ctx.userId) {
    if (!(await mayLogFromWatch(ctx.db, { watcherId: ctx.userId, ownerId: owner, householdId: ctx.householdId, kind: "supplement", itemId: parsed.data.supplementId }))) return json({ error: "Not allowed" }, 403);
    const { data: prof } = await ctx.db.from("profiles").select("timezone").eq("id", owner).maybeSingle();
    tz = (prof?.timezone as string) || ctx.tz;
  }
  const { data: sup } = await ctx.db.from("supplements").select("id, stock_count").eq("id", parsed.data.supplementId).eq("owner_id", owner).eq("active", true).maybeSingle();
  if (!sup) return json({ error: "Not found" }, 404);
  const { data: added, error } = await ctx.db
    .from("supplement_logs")
    .upsert({ supplement_id: sup.id, owner_id: owner, log_date: todayIn(tz) }, { onConflict: "supplement_id,log_date", ignoreDuplicates: true })
    .select("supplement_id");
  if (error) return json({ error: "Couldn't save" }, 500);
  if (added?.length && sup.stock_count != null) saved(await ctx.db.from("supplements").update({ stock_count: Math.max(0, Number(sup.stock_count) - 1) }).eq("id", sup.id));
  return json({ ok: true });
});
