import { saved } from "@/lib/saved";
import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { json, readJson, widgetRoute } from "@/lib/widget/auth";
import { enabledModules, loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";
import { isScheduledOn, timesOn } from "@/modules/medicines/logic";
import type { Medicine } from "@/lib/types";
import { mayLogFromWatch } from "@/lib/family-watch";

/**
 * POST /api/widget/dose  { "medicineId": "<uuid>", "time": "13:00", "status": "taken" | "skipped", "ownerId"?: "<uuid>" }
 * Only today's scheduled slots of the caller's own medicines, or (a carer's alarm) of someone who handed their
 * alarms to the caller, or set a family alert on that medicine for them, and shares Medicines with write access,
 * in the same household. Repeating the
 * same tap just sets the same status again.
 */
const body = z.object({
  medicineId: z.uuid(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  status: z.enum(["taken", "skipped"]).default("taken"),
  ownerId: z.uuid().optional(),
});

export const POST = widgetRoute(async (ctx, request) => {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: "Invalid dose" }, 400);
  const { medicineId, time, status } = parsed.data;
  const owner = parsed.data.ownerId ?? ctx.userId;
  let tz = ctx.tz;
  if (owner !== ctx.userId) {
    const [{ data: share }, { data: member }, { data: hand }, { data: prof }] = await Promise.all([
      ctx.db.from("module_shares").select("level").eq("owner_id", owner).eq("grantee_id", ctx.userId).eq("module_key", "medicines").maybeSingle(),
      ctx.db.from("household_members").select("user_id").eq("household_id", ctx.householdId).eq("user_id", owner).maybeSingle(),
      ctx.db.from("notification_prefs").select("alarm_handover_to, alarm_handover_until").eq("user_id", owner).maybeSingle(),
      ctx.db.from("profiles").select("timezone").eq("id", owner).maybeSingle(),
    ]);
    tz = (prof?.timezone as string) || ctx.tz;
    const handedOver = share?.level === "write" && member && hand?.alarm_handover_to === ctx.userId && hand.alarm_handover_until && hand.alarm_handover_until >= todayIn(tz);
    // Or a family alert the owner set on this medicine for the caller.
    if (!handedOver && !(await mayLogFromWatch(ctx.db, { watcherId: ctx.userId, ownerId: owner, householdId: ctx.householdId, kind: "medicine", itemId: medicineId }))) return json({ error: "Not allowed" }, 403);
  }
  const today = todayIn(tz);

  const [enabled, med] = await Promise.all([
    enabledModules(ctx),
    ctx.db.from("medicines").select("*").eq("id", medicineId).eq("owner_id", owner).eq("active", true).maybeSingle(),
  ]);
  if (!enabled?.has("medicines")) return json({ error: "Medicines are turned off for your household" }, 403);
  const medicine = med.data as Medicine | null;
  if (!medicine || !timesOn(medicine, today).includes(time) || !isScheduledOn(medicine, today)) return json({ error: "That dose isn't scheduled today" }, 404);

  const { data: existing } = await ctx.db
    .from("medicine_doses")
    .select("id")
    .eq("medicine_id", medicineId)
    .eq("scheduled_date", today)
    .eq("scheduled_time", time)
    .maybeSingle();
  if (existing) {
    saved(await ctx.db.from("medicine_doses").update({ status, taken_at: new Date().toISOString() }).eq("id", existing.id));
  } else {
    const { error } = await ctx.db.from("medicine_doses").insert({
      medicine_id: medicineId,
      owner_id: owner,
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
