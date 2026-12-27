"use server";

import { z } from "zod";
import { getSession } from "@/lib/session";
import { errorMessage, refreshModule } from "@/lib/guards";
import type { ActionResult } from "@/lib/types";

/** Your own daily step target (used when no body plan sets one). Null clears it. */
export async function setStepsTarget(steps: number | null): Promise<ActionResult> {
  const v = z.number().int().min(1000).max(50000).nullable().safeParse(steps);
  if (!v.success) return { error: "Pick between 1,000 and 50,000 steps." };
  try {
    const session = await getSession();
    const { error } = await session.supabase.from("profiles").update({ steps_target: v.data }).eq("id", session.userId);
    if (error) return { error: "Couldn't save the step target." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/targets");
  refreshModule("/wearables");
  return { ok: true, message: v.data ? "Step target saved." : "Step target cleared." };
}
