import "server-only";

import type { AppSession } from "@/lib/session";
import type { Jar, JarEntry } from "@/lib/types";

export type JarWithEntries = { jar: Jar; entries: JarEntry[]; canWrite: boolean };

/** The jars the signed-in person can see (own, shared by the partner, and household jars), newest entries first. */
export async function loadJars(session: AppSession): Promise<JarWithEntries[]> {
  const { data } = await session.supabase.from("jars").select("*").order("created_at");
  const jars = ((data ?? []) as Jar[]).filter((j) => j.scope === "household" || j.owner_id === session.subject.user_id);
  if (!jars.length) return [];
  const { data: es } = await session.supabase.from("jar_entries").select("*").in("jar_id", jars.map((j) => j.id)).order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(5000);
  const by = new Map<string, JarEntry[]>();
  for (const e of (es ?? []) as JarEntry[]) by.set(e.jar_id, [...(by.get(e.jar_id) ?? []), { ...e, amount: Number(e.amount) }]);
  return jars.map((jar) => ({
    jar: { ...jar, target: Number(jar.target) },
    entries: by.get(jar.id) ?? [],
    canWrite: jar.scope === "household" || session.accessTo("jars", jar.owner_id) === "write",
  }));
}
