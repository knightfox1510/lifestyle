import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";
import { isScheduledOn } from "@/modules/medicines/logic";
import type { Medicine } from "@/lib/types";

/**
 * POST /api/widget/dose  { "medicineId": "<uuid>", "time": "13:00", "status": "taken" | "skipped" }
 * Only today's scheduled slots of the caller's own medicines. Repeating the
 * same tap just sets the same status again.
 */
const body = z.object({
  medicineId: z.uuid(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  status: z.enum(["taken", "skipped"]).default("taken"),
});

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid dose" }, 400);
  const { medicineId, time, status } = parsed.data;
  const today = todayIn(ctx.tz);

  const [enabled, med] = await Promise.all([
    enabledModules(ctx),
    ctx.db.from("medicines").select("*").eq("id", medicineId).eq("owner_id", ctx.userId).eq("active", true).maybeSingle(),
  ]);
  if (!enabled?.has("medicines")) return json({ error: "Medicines are turned off for your household" }, 403);
  const medicine = med.data as Medicine | null;
  if (!medicine || !medicine.times.includes(time) || !isScheduledOn(medicine, today)) return json({ error: "That dose isn't scheduled today" }, 404);

  const { data: existing } = await ctx.db
    .from("medicine_doses")
    .select("id")
    .eq("medicine_id", medicineId)
    .eq("scheduled_date", today)
    .eq("scheduled_time", time)
    .maybeSingle();
  if (existing) {
    await ctx.db.from("medicine_doses").update({ status, taken_at: new Date().toISOString() }).eq("id", existing.id);
  } else {
    const { error } = await ctx.db.from("medicine_doses").insert({
      medicine_id: medicineId,
      owner_id: ctx.userId,
      scheduled_date: today,
      scheduled_time: time,
      status,
      logged_by: ctx.userId,
    });
    // A double tap lost the race to the unique slot index: the dose is logged either way.
    if (error && error.code !== "23505") return json({ error: "Couldn't log the dose" }, 500);
  }
  const summary = await loadWidgetSummary(ctx, parseSections("rings,next,arc"));
  return json({ ok: true, summary });
});
