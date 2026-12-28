"use server";

import { saved } from "@/lib/saved";
import { z } from "zod";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/lib/types";
import { refreshModule } from "@/lib/guards";
import { WATCH_MODULE_KEY, watchPeople, type WatchKind } from "@/modules/family-watch";

const TABLE: Record<WatchKind, string> = { medicine: "medicines", supplement: "supplements", test: "planned_tests" };
const PATH: Record<WatchKind, string> = { medicine: "/medicines", supplement: "/supplements", test: "/medical" };

const input = z.object({
  /** Whose item. Someone else's: only "Alert me", with edit access to that section. */
  ownerId: z.uuid().optional(),
  kind: z.enum(["medicine", "supplement", "test"]),
  itemId: z.uuid(),
  watcherId: z.uuid(),
  mode: z.enum(["off", "ring_with", "if_late"]),
  after: z.coerce.number().int().min(5).max(240).default(30),
});

/**
 * Turn a family alert on or off. On YOUR item: for one person you share that section with. On someone else's
 * item ("Alert me"): only for yourself, with edit access to that section of theirs.
 */
export async function setFamilyAlert(raw: unknown): Promise<ActionResult> {
  const p = input.safeParse(raw);
  if (!p.success) return { error: "Invalid alert" };
  const session = await getSession();
  const { kind, itemId, watcherId, mode, after } = p.data;
  const ownerId = p.data.ownerId ?? session.userId;
  const self = ownerId === session.userId;
  if (!session.isModuleEnabled(WATCH_MODULE_KEY[kind])) return { error: "That section is off for your household." };
  let name: string;
  if (self) {
    const person = watchPeople({ userId: session.userId, members: session.members, shares: session.shares }, kind).find((x) => x.id === watcherId);
    if (!person) return { error: "Share this section with them first (Settings → Sharing)." };
    name = person.name;
  } else {
    if (watcherId !== session.userId) return { error: "You can only alert yourself about someone else's items." };
    if (session.accessTo(WATCH_MODULE_KEY[kind], ownerId) !== "write") return { error: "They need to share this with you, with edit access." };
    name = "You";
  }
  const { data: item } = await session.supabase.from(TABLE[kind]).select("id").eq("id", itemId).eq("owner_id", ownerId).maybeSingle();
  if (!item) return { error: "Item not found." };
  if (mode === "off") {
    saved(await session.supabase.from("family_watches").delete().eq("owner_id", ownerId).eq("item_kind", kind).eq("item_id", itemId).eq("watcher_id", watcherId));
  } else {
    const { error } = await session.supabase.from("family_watches").upsert(
      { owner_id: ownerId, household_id: session.household.id, watcher_id: watcherId, item_kind: kind, item_id: itemId, mode: kind === "test" ? "ring_with" : mode, after_min: after },
      { onConflict: "item_kind,item_id,watcher_id" },
    );
    if (error) return { error: "Couldn't save." };
  }
  refreshModule(PATH[kind]);
  return { ok: true, message: self ? (mode === "off" ? `${name} won't be alerted.` : `${name} will be alerted.`) : mode === "off" ? "You won't be alerted." : "You'll be alerted." };
}
