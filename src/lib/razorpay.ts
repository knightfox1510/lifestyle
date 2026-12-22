import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/** Razorpay's REST API with the key pair from the environment (test or live keys). */
export async function razorpay<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const id = process.env.RAZORPAY_KEY_ID, secret = process.env.RAZORPAY_KEY_SECRET;
  if (!id || !secret) throw new Error("Razorpay isn't set up.");
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) throw new Error(json.error?.description ?? `Razorpay error ${res.status}`);
  return json;
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The checkout's success signature: HMAC-SHA256 of "payment_id|subscription_id" with the key secret. */
export function validPaymentSignature(paymentId: string, subscriptionId: string, signature: string, secret = process.env.RAZORPAY_KEY_SECRET ?? ""): boolean {
  if (!secret || !signature) return false;
  return same(createHmac("sha256", secret).update(`${paymentId}|${subscriptionId}`).digest("hex"), signature);
}

/** A webhook's X-Razorpay-Signature: HMAC-SHA256 of the raw body with the webhook secret. */
export function validWebhookSignature(rawBody: string, signature: string, secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? ""): boolean {
  if (!secret || !signature) return false;
  return same(createHmac("sha256", secret).update(rawBody).digest("hex"), signature);
}

export type RzSubscription = { id: string; status: string; current_end: number | null; notes?: Record<string, string> };
