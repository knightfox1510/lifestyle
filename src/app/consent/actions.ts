"use server";

import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { CONSENT_VERSION } from "@/lib/brand";
import { safeNext } from "./safe-next";

/** Saves the person's consent (both boxes ticked), then carries on where they were going. */
export async function acceptConsent(_: { error?: string } | null, form: FormData): Promise<{ error?: string }> {
  if (form.get("agree") !== "on" || form.get("adult") !== "on") return { error: "Tick both boxes to continue." };
  const { supabase, userId } = await getUser();
  const { error } = await supabase.from("profiles").update({ consent_at: new Date().toISOString(), consent_version: CONSENT_VERSION }).eq("id", userId);
  if (error) return { error: "Couldn't save. Try again in a moment." };
  redirect(safeNext(form.get("next")));
}
