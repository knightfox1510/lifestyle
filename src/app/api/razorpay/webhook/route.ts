import { createAdminClient } from "@/lib/supabase/admin";
import { validWebhookSignature, type RzSubscription } from "@/lib/razorpay";

/**
 * Razorpay webhook (Dashboard → Webhooks → this URL, with RAZORPAY_WEBHOOK_SECRET): each payment
 * moves plus_until to the end of the new period; cancellations and failures just record the status
 * (Plus runs out on its own at plus_until).
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validWebhookSignature(raw, request.headers.get("x-razorpay-signature") ?? "")) return new Response("bad signature", { status: 400 });
  const evt = JSON.parse(raw) as { event: string; payload?: { subscription?: { entity?: RzSubscription } } };
  const sub = evt.payload?.subscription?.entity;
  const householdId = sub?.notes?.household_id;
  if (!sub || !householdId) return Response.json({ ok: true, ignored: true });
  const db = createAdminClient();
  const patch: Record<string, unknown> = { razorpay_subscription_id: sub.id, razorpay_status: sub.status };
  if ((evt.event === "subscription.activated" || evt.event === "subscription.charged") && sub.current_end) {
    // Never shorten Plus: free days (a trial or a friend's month) already beyond the paid period stay.
    const { data: cur } = await db.from("households").select("plus_until").eq("id", householdId).maybeSingle();
    const paid = sub.current_end * 1000;
    const have = cur?.plus_until ? Date.parse(cur.plus_until) : 0;
    patch.plus_until = new Date(Math.max(paid, have)).toISOString();
    patch.plus_source = "razorpay";
  }
  const { error } = await db.from("households").update(patch).eq("id", householdId);
  if (error) return new Response("couldn't save", { status: 500 });
  return Response.json({ ok: true });
}
