"use server";

import { z } from "zod";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/lib/types";
import { refreshModule } from "@/lib/guards";
import { WATCH_MODULE_KEY, watchPeople, type WatchKind } from "@/modules/family-watch";

const TABLE: Record<WatchKind, string> = { medicine: "medicines", supplement: "supplements", test: "planned_tests" };
const PATH: Record<WatchKind, string> = { medicine: "/medicines", supplement: "/supplements", test: "/medical" };

const input = z.object({
  kind: z.enum(["medicine", "supplement", "test"]),
  itemId: z.uuid(),
  watcherId: z.uuid(),
  mode: z.enum(["off", "ring_with", "if_late"]),
  after: z.coerce.number().int().min(5).max(240).default(30),
});

/** Turn a family alert on one of YOUR items on or off for one person you share that section with. */
export async function setFamilyAlert(raw: unknown): Promise<ActionResult> {
  const p = input.safeParse(raw);
  if (!p.success) return { error: "Invalid alert" };
  const session = await getSession();
  const { kind, itemId, watcherId, mode, after } = p.data;
  if (!session.isModuleEnabled(WATCH_MODULE_KEY[kind])) return { error: "That section is off for your household." };
  const person = watchPeople({ userId: session.userId, members: session.members, shares: session.shares }, kind).find((x) => x.id === watcherId);
  if (!person) return { error: "Share this section with them first (Settings → Sharing)." };
  // Only your own items.
  const { data: item } = await session.supabase.from(TABLE[kind]).select("id").eq("id", itemId).eq("owner_id", session.userId).maybeSingle();
  if (!item) return { error: "Only your own items can alert family." };
  if (mode === "off") {
    await session.supabase.from("family_watches").delete().eq("owner_id", session.userId).eq("item_kind", kind).eq("item_id", itemId).eq("watcher_id", watcherId);
  } else {
    const { error } = await session.supabase.from("family_watches").upsert(
      { owner_id: session.userId, household_id: session.household.id, watcher_id: watcherId, item_kind: kind, item_id: itemId, mode: kind === "test" ? "ring_with" : mode, after_min: after },
      { onConflict: "item_kind,item_id,watcher_id" },
    );
    if (error) return { error: "Couldn't save." };
  }
  refreshModule(PATH[kind]);
  return { ok: true, message: mode === "off" ? `${person.name} won't be alerted.` : `${person.name} will be alerted.` };
}
