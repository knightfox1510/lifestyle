import { saved } from "@/lib/saved";
import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";
import { classesOn } from "@/modules/fitness/meta";
import type { FitnessClass } from "@/lib/types";

/**
 * POST /api/widget/fitness  { "classId": "<uuid>", "status": "done" | "skipped" | null }
 * Marks one of today's scheduled classes (null clears it). Same effect as the app's Done / Skipped buttons.
 */
const body = z.object({ classId: z.uuid(), status: z.enum(["done", "skipped"]).nullable() });

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const { classId, status } = parsed.data;
  const today = todayIn(ctx.tz);

  const [enabled, cls] = await Promise.all([
    enabledModules(ctx),
    ctx.db.from("fitness_classes").select("*").eq("id", classId).eq("owner_id", ctx.userId).eq("active", true).maybeSingle(),
  ]);
  if (!enabled?.has("fitness")) return json({ error: "Fitness is turned off for your household" }, 403);
  const c = cls.data as FitnessClass | null;
  if (!c || !classesOn([c], today).length) return json({ error: "That class isn't scheduled today" }, 404);

  saved(await ctx.db.from("workout_logs").delete().eq("class_id", classId).eq("performed_on", today).eq("owner_id", ctx.userId));
  if (status) {
    const { error } = await ctx.db.from("workout_logs").insert({
      owner_id: ctx.userId,
      household_id: ctx.householdId,
      performed_on: today,
      class_id: classId,
      kind: c.kind,
      title: c.name,
      status,
      duration_minutes: status === "done" ? c.duration_minutes : null,
    });
    if (error) return json({ error: "Couldn't save" }, 500);
  }
  return json({ ok: true, summary: await loadWidgetSummary(ctx, parseSections("rings,next,arc,fitness")) });
});
