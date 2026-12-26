import "server-only";

import type { AppSession } from "@/lib/session";
import { WATCH_MODULE_KEY, watchPeople, type WatchKind, type WatchPerson, type WatchRow } from "@/modules/family-watch";

/**
 * For a page listing someone's items. Yours: who can be alerted (people you share this section with) and the
 * alerts set. Someone else's that you can edit: just you ("Alert me"). Otherwise nobody (`mode: "none"`).
 */
export async function familyAlerts(session: AppSession, ownerId: string, kind: WatchKind): Promise<{ people: WatchPerson[]; watches: WatchRow[]; ownerId: string; mode: "owner" | "me" | "none" }> {
  const self = ownerId === session.userId;
  const people = self
    ? watchPeople({ userId: session.userId, members: session.members, shares: session.shares }, kind)
    : session.accessTo(WATCH_MODULE_KEY[kind], ownerId) === "write" ? [{ id: session.userId, name: session.me.display_name, canLog: true }] : [];
  const mode = self ? "owner" : people.length ? "me" : "none";
  if (!people.length) return { people, watches: [], ownerId, mode };
  let q = session.supabase.from("family_watches").select("id, watcher_id, item_kind, item_id, mode, after_min").eq("owner_id", ownerId).eq("item_kind", kind);
  if (!self) q = q.eq("watcher_id", session.userId);
  const { data } = await q;
  return { people, watches: (data ?? []) as WatchRow[], ownerId, mode };
}
