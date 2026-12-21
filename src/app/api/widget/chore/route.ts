import { z } from "zod";
import { todayIn } from "@/lib/dates";
import type { Chore } from "@/lib/types";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { nextAssignee, nextDueAfter } from "@/modules/chores/logic";
import { parseSections } from "@/modules/widget/summary";

/**
 * POST /api/widget/chore  { "id": "<chore uuid>", "requestId": "<uuid>" }
 * Records that you did the chore today and schedules the next time, as the app's Done button does.
 * A retried tap is harmless: a second call when you already did it today is a no-op.
 */
const body = z.object({ id: z.uuid(), requestId: z.string().max(80).optional() });

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const today = todayIn(ctx.tz);

  const enabled = await enabledModules(ctx);
  if (!enabled?.has("chores")) return json({ error: "Chores are turned off for your household" }, 403);

  const { data } = await ctx.db.from("chores").select("*").eq("id", parsed.data.id).eq("household_id", ctx.householdId).is("archived_at", null).maybeSingle();
  const chore = data as Chore | null;
  if (!chore) return json({ error: "Chore not found" }, 404);

  // Already done today by this person (a retry): leave it alone.
  const { data: already } = await ctx.db.from("chore_log").select("id").eq("chore_id", chore.id).eq("done_by", ctx.userId).eq("done_on", today).limit(1);
  if (!already?.length) {
    const { error } = await ctx.db.from("chore_log").insert({ chore_id: chore.id, household_id: chore.household_id, done_by: ctx.userId, points: chore.points, done_on: today });
    if (error) return json({ error: "Couldn't save" }, 500);
    const { data: members } = await ctx.db.from("household_members").select("user_id").eq("household_id", ctx.householdId);
    const ids = ((members ?? []) as { user_id: string }[]).map((m) => m.user_id);
    const { error: e2 } = await ctx.db
      .from("chores")
      .update({ last_done_on: today, next_due_on: nextDueAfter(today, chore.every_days), assigned_to: nextAssignee(chore, ids, ctx.userId) })
      .eq("id", chore.id);
    if (e2) return json({ error: "Saved, but couldn't schedule the next time" }, 500);
  }
  return json({ ok: true, summary: await loadWidgetSummary(ctx, parseSections("rings,chores")) });
});
