"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { WIDGET_TOKEN_PREFIX } from "@/modules/widget/summary";
import type { ActionResult } from "@/lib/types";

const input = z.object({
  label: z.string().trim().min(1).max(60),
  platform: z.enum(["ios", "android", "other"]),
  privacy: z.enum(["private", "full"]),
});

/** Creates a token for one phone. The plain token is shown once; only its hash is stored. */
export async function createWidgetToken(raw: z.input<typeof input>): Promise<ActionResult & { token?: string }> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { error: "Give the phone a name." };
  const session = await getSession();
  const { count } = await session.supabase.from("widget_tokens").select("id", { count: "exact", head: true }).eq("user_id", session.userId);
  if ((count ?? 0) >= 6) return { error: "You already have 6 phones paired. Remove one first." };
  const token = `${WIDGET_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
  const { error } = await session.supabase.from("widget_tokens").insert({
    user_id: session.userId,
    token_hash: createHash("sha256").update(token).digest("hex"),
    ...parsed.data,
  });
  if (error) return { error: "Couldn't create the token." };
  revalidatePath("/settings/widgets");
  return { ok: true, token };
}

export async function setWidgetPrivacy(id: string, privacy: "private" | "full"): Promise<ActionResult> {
  const session = await getSession();
  const { error } = await session.supabase.from("widget_tokens").update({ privacy }).eq("id", id).eq("user_id", session.userId);
  if (error) return { error: "Couldn't save that. Try again." };
  revalidatePath("/settings/widgets");
  return { ok: true };
}

export async function revokeWidgetToken(id: string): Promise<ActionResult> {
  const session = await getSession();
  const { data: rows, error } = await session.supabase.from("widget_tokens").delete().eq("id", id).eq("user_id", session.userId).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  revalidatePath("/settings/widgets");
  return { ok: true };
}
