import "server-only";

import type { AppSession } from "@/lib/session";

type PlusHousehold = { plus_until?: string | null; has_custom_ai_key?: boolean };

/** Plus is on while plus_until is in the future. */
export function isPlus(h: PlusHousehold, now = Date.now()): boolean {
  return Boolean(h.plus_until && Date.parse(h.plus_until) > now);
}

/** App-wide: does AI need Plus ("plus") or is it for everyone ("everyone", the default)? */
export async function aiAccessMode(session: Pick<AppSession, "supabase">): Promise<"everyone" | "plus"> {
  const { data, error } = await session.supabase.from("app_settings").select("value").eq("key", "ai_access").maybeSingle();
  if (error || !data) return "everyone";
  return data.value === "plus" ? "plus" : "everyone";
}

/** Can this household use AI on the app's key right now? (Its own key always works.) */
export async function canUseAppAi(session: Pick<AppSession, "supabase" | "household">): Promise<boolean> {
  const h = session.household as PlusHousehold;
  if (h.has_custom_ai_key || isPlus(h)) return true;
  return (await aiAccessMode(session)) === "everyone";
}

export const PLUS_PRICE = process.env.NEXT_PUBLIC_PLUS_PRICE ?? "₹149 a month";
/** A yearly plan, when RAZORPAY_PLAN_ID_YEARLY is set. */
export const PLUS_PRICE_YEARLY = process.env.NEXT_PUBLIC_PLUS_PRICE_YEARLY ?? "₹1,490 a year";
export const yearlyReady = () => Boolean(process.env.RAZORPAY_PLAN_ID_YEARLY);
export const razorpayReady = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_PLAN_ID);
