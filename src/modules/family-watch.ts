/** Who can be alerted about an item, and how a family alert reads. Shared by the server pages and the sheet. */
export type WatchKind = "medicine" | "supplement" | "test";
export const WATCH_MODULE_KEY: Record<WatchKind, string> = { medicine: "medicines", supplement: "supplements", test: "medical_records" };
export type WatchPerson = { id: string; name: string; canLog: boolean };
export type WatchRow = { id: string; watcher_id: string; item_kind: WatchKind; item_id: string; mode: "ring_with" | "if_late"; after_min: number };

/** Household members (not you) you share this section with: only they can be alerted about it. */
export function watchPeople(o: { userId: string; members: { user_id: string; display_name: string }[]; shares: { owner_id: string; grantee_id: string; module_key: string; level: string }[] }, kind: WatchKind): WatchPerson[] {
  return o.members
    .filter((m) => m.user_id !== o.userId)
    .flatMap((m) => {
      const s = o.shares.find((x) => x.owner_id === o.userId && x.grantee_id === m.user_id && x.module_key === WATCH_MODULE_KEY[kind]);
      return s ? [{ id: m.user_id, name: m.display_name, canLog: s.level === "write" }] : [];
    });
}

/** What a page passes to each item's "Alert family" chip. `mode`: owner (your items), me ("Alert me" on someone's items you can edit), none. */
export type FamilyAlertData = { people: WatchPerson[]; watches: WatchRow[]; ownerId: string; mode: "owner" | "me" | "none" };
