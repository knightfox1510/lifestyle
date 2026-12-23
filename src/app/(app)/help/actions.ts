"use server";

import { z } from "zod";
import { getSession } from "@/lib/session";
import { adminUserIds, isAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/push";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  kind: z.enum(["idea", "problem", "question", "other"]),
  message: z.string().trim().min(3, "Write a few words").max(2000),
  path: z.string().max(300).optional(),
  appVersion: z.string().max(40).optional(),
  userAgent: z.string().max(300).optional(),
});

/** Feedback from inside the app: saved for the admins, and a push to them. */
export async function sendFeedback(input: unknown): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const session = await getSession();
  const f = parsed.data;
  // At most 10 a day per person (it notifies the admins each time); admins aren't limited.
  const admin = createAdminClient();
  const { count } = isAdmin(session.email) ? { count: 0 } : await admin.from("feedback").select("id", { count: "exact", head: true }).eq("user_id", session.userId).gte("created_at", new Date(Date.now() - 864e5).toISOString());
  if ((count ?? 0) >= 10) return { error: "That's 10 messages today: thank you! Send more tomorrow, or email us." };
  const id = crypto.randomUUID();
  const { error } = await session.supabase.from("feedback").insert({ id, user_id: session.userId, kind: f.kind, message: f.message, path: f.path?.split(/[?#]/)[0] ?? null, app_version: f.appVersion ?? null, user_agent: f.userAgent ?? null });
  if (error) return { error: "Couldn't send it. Try again in a minute." };
  // Tell the admins (best effort). One notification per message per admin.
  const ids = await adminUserIds();
  await Promise.allSettled(ids.map((adminId) => notifyUser(admin, adminId, { kind: "feedback", refKey: `feedback:${id}`, title: `💬 ${f.kind === "problem" ? "Problem" : f.kind === "idea" ? "Idea" : "Feedback"} from ${session.me.display_name}`, body: f.message.slice(0, 140), url: "/admin#feedback" })));
  return { ok: true, message: "Thanks! It went straight to the people who make Daybeat." };
}
