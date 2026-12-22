"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/push";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  title: z.string().trim().min(1, "Give it a title").max(80),
  body: z.string().trim().max(300).optional().transform((v) => v || null),
  url: z.string().trim().regex(/^\/[A-Za-z0-9/_?=&#.-]*$/, "A link inside the app, like /routines").optional().or(z.literal("")).transform((v) => v || null),
  push: z.boolean(),
});

/** Post an announcement: a banner for everyone, and (if asked) a push to everyone who allows news. */
export async function postAnnouncement(input: unknown): Promise<ActionResult & { sent?: number }> {
  const session = await getSession();
  if (!isAdmin(session.email)) return { error: "Only admins can do that." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = createAdminClient();
  const { title, body, url, push } = parsed.data;
  const { data, error } = await db.from("announcements").insert({ title, body, url, pushed: push }).select("id").single();
  if (error || !data) return { error: "Couldn't post it. Run the latest database update in Supabase if this keeps happening." };
  let sent = 0;
  if (push) {
    const [{ data: subs }, { data: off }] = await Promise.all([
      db.from("push_subscriptions").select("user_id"),
      db.from("notification_prefs").select("user_id").eq("news", false),
    ]);
    const skip = new Set(((off ?? []) as { user_id: string }[]).map((r) => r.user_id));
    const ids = [...new Set(((subs ?? []) as { user_id: string }[]).map((r) => r.user_id))].filter((id) => !skip.has(id));
    for (let i = 0; i < ids.length; i += 20) {
      const out = await Promise.allSettled(ids.slice(i, i + 20).map((id) => notifyUser(db, id, { kind: "news", refKey: `news:${data.id}`, title: `📣 ${title}`, body: body ?? "", url: url ?? "/" })));
      sent += out.filter((o) => o.status === "fulfilled" && o.value === "sent").length;
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, message: push ? `Posted, and sent to ${sent} ${sent === 1 ? "person" : "people"}.` : "Posted as a banner.", sent };
}
