"use server";

import { z } from "zod";
import { getSession } from "@/lib/session";
import { adminUserIds } from "@/lib/admin";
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
  const id = crypto.randomUUID();
  const { error } = await session.supabase.from("feedback").insert({ id, user_id: session.userId, kind: f.kind, message: f.message, path: f.path?.split(/[?#]/)[0] ?? null, app_version: f.appVersion ?? null, user_agent: f.userAgent ?? null });
  if (error) return { error: "Couldn't send it. Try again in a minute." };
  // Tell the admins (best effort).
  const admin = createAdminClient();
  const ids = await adminUserIds();
  await Promise.allSettled(ids.map((id) => notifyUser(admin, id, { kind: "feedback", refKey: `feedback:${id}`, title: `💬 ${f.kind === "problem" ? "Problem" : f.kind === "idea" ? "Idea" : "Feedback"} from ${session.me.display_name}`, body: f.message.slice(0, 140), url: "/admin#feedback" })));
  return { ok: true, message: "Thanks! It went straight to the people who make Daybeat." };
}
