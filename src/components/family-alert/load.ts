import "server-only";

import type { AppSession } from "@/lib/session";
import { watchPeople, type WatchKind, type WatchPerson, type WatchRow } from "@/modules/family-watch";

/** For a page listing YOUR items: who can be alerted about this kind, and the alerts set. Empty for someone else's. */
export async function familyAlerts(session: AppSession, ownerId: string, kind: WatchKind): Promise<{ people: WatchPerson[]; watches: WatchRow[] }> {
  if (ownerId !== session.userId) return { people: [], watches: [] };
  const people = watchPeople({ userId: session.userId, members: session.members, shares: session.shares }, kind);
  if (!people.length) return { people, watches: [] };
  const { data } = await session.supabase.from("family_watches").select("id, watcher_id, item_kind, item_id, mode, after_min").eq("owner_id", session.userId).eq("item_kind", kind);
  return { people, watches: (data ?? []) as WatchRow[] };
}
