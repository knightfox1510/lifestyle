import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { spawnNextTask } from "@/lib/tasks";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";

/** POST /api/widget/task  { "id": "<task uuid>", "done": true | false }. Your own tasks only. */
const body = z.object({ id: z.uuid(), done: z.boolean() });

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const { id, done } = parsed.data;

  const enabled = await enabledModules(ctx);
  if (!enabled?.has("goals")) return json({ error: "Goals are turned off for your household" }, 403);

  const { data, error } = await ctx.db
    .from("tasks")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("owner_id", ctx.userId)
    .eq("household_id", ctx.householdId)
    .select("id");
  if (error) return json({ error: "Couldn't save" }, 500);
  if (!data?.length) return json({ error: "Task not found" }, 404);
  if (done) await spawnNextTask(ctx.db, id, todayIn(ctx.tz), ctx.userId);
  return json({ ok: true, summary: await loadWidgetSummary(ctx, parseSections("rings,plan")) });
});
