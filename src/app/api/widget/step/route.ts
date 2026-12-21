import { z } from "zod";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";

/**
 * POST /api/widget/step  { "id": "<milestone uuid>", "done": true | false }
 * Ticks a goal's step. Like the app: ticking the last step finishes the goal, un-ticking one reopens it.
 */
const body = z.object({ id: z.uuid(), done: z.boolean() });

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const { id, done } = parsed.data;

  const enabled = await enabledModules(ctx);
  if (!enabled?.has("goals")) return json({ error: "Goals are turned off for your household" }, 403);

  // The step must belong to a goal in this household that is either shared or the caller's own.
  const { data: m } = await ctx.db.from("goal_milestones").select("id, goal_id").eq("id", id).maybeSingle();
  if (!m) return json({ error: "Step not found" }, 404);
  const { data: g } = await ctx.db.from("goals").select("id, status, scope, owner_id, household_id").eq("id", m.goal_id).maybeSingle();
  if (!g || g.household_id !== ctx.householdId || (g.scope !== "household" && g.owner_id !== ctx.userId)) return json({ error: "Step not found" }, 404);

  const { error } = await ctx.db.from("goal_milestones").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  if (error) return json({ error: "Couldn't save" }, 500);

  const { data: all } = await ctx.db.from("goal_milestones").select("done_at").eq("goal_id", g.id);
  const total = all?.length ?? 0;
  const allDone = total > 0 && (all ?? []).every((x) => x.done_at);
  if (g.status === "active" && allDone) await ctx.db.from("goals").update({ status: "done", completed_at: new Date().toISOString() }).eq("id", g.id);
  else if (g.status === "done" && !allDone) await ctx.db.from("goals").update({ status: "active", completed_at: null }).eq("id", g.id);

  return json({ ok: true, summary: await loadWidgetSummary(ctx, parseSections("rings,goals,plan")) });
});
