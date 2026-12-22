"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { razorpay, validPaymentSignature, type RzSubscription } from "@/lib/razorpay";
import { razorpayReady } from "@/lib/plus";
import type { ActionResult } from "@/lib/types";

/** Start a Plus subscription: Razorpay makes it, the browser's checkout takes the first payment. */
export async function startPlus(period: "month" | "year" = "month"): Promise<ActionResult & { subscriptionId?: string; key?: string; email?: string | null; name?: string }> {
  if (!razorpayReady()) return { error: "Payments aren't set up yet." };
  const session = await getSession();
  const yearly = period === "year" && Boolean(process.env.RAZORPAY_PLAN_ID_YEARLY);
  try {
    const sub = await razorpay<RzSubscription>("/subscriptions", {
      method: "POST",
      body: { plan_id: yearly ? process.env.RAZORPAY_PLAN_ID_YEARLY : process.env.RAZORPAY_PLAN_ID, total_count: yearly ? 10 : 120, customer_notify: 1, notes: { household_id: session.household.id, user_id: session.userId } },
    });
    await createAdminClient().from("households").update({ razorpay_subscription_id: sub.id, razorpay_status: sub.status }).eq("id", session.household.id);
    return { ok: true, subscriptionId: sub.id, key: process.env.RAZORPAY_KEY_ID, email: session.email, name: session.me.display_name };
  } catch (e) {
    return { error: `Couldn't start checkout: ${(e as Error).message}` };
  }
}

/** After checkout: check Razorpay's signature, then switch Plus on until the paid period ends. */
export async function confirmPlus(input: { paymentId: string; subscriptionId: string; signature: string }): Promise<ActionResult> {
  const session = await getSession();
  const h = session.household as typeof session.household & { razorpay_subscription_id?: string | null };
  if (!input.subscriptionId || h.razorpay_subscription_id !== input.subscriptionId) return { error: "That payment isn't for this household." };
  if (!validPaymentSignature(input.paymentId, input.subscriptionId, input.signature)) return { error: "The payment couldn't be verified. If you were charged, it will sort itself out within minutes." };
  try {
    const sub = await razorpay<RzSubscription>(`/subscriptions/${input.subscriptionId}`);
    // Until the end of the paid period (Razorpay's current_end), or a month if it isn't set yet.
    const paid = sub.current_end ? sub.current_end * 1000 : Date.now() + 31 * 86_400_000;
    const have = (session.household as { plus_until?: string | null }).plus_until;
    const until = new Date(Math.max(paid, have ? Date.parse(have) : 0));
    await createAdminClient().from("households").update({ plus_until: until.toISOString(), plus_source: "razorpay", razorpay_status: sub.status }).eq("id", session.household.id);
  } catch (e) {
    return { error: `Payment received, but couldn't confirm it yet: ${(e as Error).message}. It will switch on within minutes.` };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Welcome to Plus! AI is on for your household." };
}

/** Cancel at the end of the paid period: Plus stays on until then. */
export async function cancelPlus(): Promise<ActionResult> {
  const session = await getSession();
  const h = session.household as typeof session.household & { razorpay_subscription_id?: string | null };
  if (!h.razorpay_subscription_id) return { error: "There's no subscription to cancel." };
  try {
    const sub = await razorpay<RzSubscription>(`/subscriptions/${h.razorpay_subscription_id}/cancel`, { method: "POST", body: { cancel_at_cycle_end: 1 } });
    await createAdminClient().from("households").update({ razorpay_status: sub.status === "active" ? "cancelling" : sub.status }).eq("id", session.household.id);
  } catch (e) {
    return { error: `Couldn't cancel: ${(e as Error).message}` };
  }
  revalidatePath("/settings/plus");
  return { ok: true, message: "Cancelled. Plus stays on until the end of the period you paid for." };
}
