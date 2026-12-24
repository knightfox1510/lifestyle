import "server-only";

import type { AppSession } from "@/lib/session";

/**
 * The private log's drink calories per day ("empty calories"): only a number per day, never what was drunk.
 * Anyone who can read the person's food diary gets it (the database function checks). Everything that adds up a
 * day's intake uses this, so Food, Today, Body and patterns agree.
 *
 * `forAi`: for anything sent to an AI model. Then it's only your own, and only with "Let the AI coach count my
 * drinks" on; otherwise an empty map, so AI never learns about drinks you kept private.
 */
export async function emptyKcalByDay(session: AppSession, ownerId: string, from: string, to: string, opts: { forAi?: boolean } = {}): Promise<Map<string, number>> {
  if (opts.forAi && !aiCanCountDrinks(session, ownerId)) return new Map();
  if (!session.isModuleEnabled("food_diary")) return new Map();
  const { data, error } = await session.supabase.rpc("private_empty_kcal", { p_owner: ownerId, p_from: from, p_to: to });
  if (error) return new Map();
  return new Map(((data ?? []) as { day: string; kcal: number }[]).map((r) => [r.day, Number(r.kcal)]));
}

/** Whether AI may see this person's drinks: your own, with the private log's AI switch on. */
export function aiCanCountDrinks(session: AppSession, ownerId: string) {
  return ownerId === session.userId && Boolean((session.profile as { ai_include_alcohol?: boolean }).ai_include_alcohol);
}
