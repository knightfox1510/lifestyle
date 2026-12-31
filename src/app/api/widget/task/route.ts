import { z } from "zod";
import { addDays, todayIn } from "@/lib/dates";
import { spawnNextTask } from "@/lib/tasks";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";
import { isNewTask, newTask, plannedDate } from "@/modules/widget/capture";

/**
 * POST /api/widget/task
 *   { "id": "<task uuid>", "done": true | false }  ticks one of your own tasks, or
 *   { "title": "Call the bank", "when": "today" | "tomorrow" | "someday" }  adds a new one (the phone's quick capture).
 */
const tick = z.object({ id: z.uuid(), done: z.boolean() });

export const POST = widgetRoute(async (ctx, request) => {
  const raw = await readJson(request);
  const enabled = await enabledModules(ctx);
  if (!enabled?.has("goals")) return json({ error: "Goals are turned off for your household" }, 403);

  if (isNewTask(raw)) {
    const today = todayIn(ctx.tz);
    const { title, when } = newTask.parse(raw);
    const { error } = await ctx.db.from("tasks").insert({
      owner_id: ctx.userId,
      household_id: ctx.householdId,
      title,
      est_minutes: 25,
      planned_date: plannedDate(when, today, addDays),
    });
    if (error) return json({ error: "Couldn't save" }, 500);
    return json({ ok: true, summary: await loadWidgetSummary(ctx, parseSections("rings,plan")) });
  }

  const parsed = tick.safeParse(raw);
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const { id, done } = parsed.data;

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
