import "server-only";

import type { AppSession } from "@/lib/session";
import type { Goal, GoalMilestone } from "@/lib/types";

export type GoalWithSteps = { goal: Goal; milestones: GoalMilestone[]; canWrite: boolean };

/**
 * The goals the signed-in person can see for whoever is being viewed: their
 * personal goals plus the household's shared ones. The database already hides
 * a partner's personal goals unless they've shared them.
 */
export async function loadGoals(session: AppSession): Promise<GoalWithSteps[]> {
  const { data } = await session.supabase.from("goals").select("*").order("created_at");
  const goals = ((data ?? []) as Goal[]).filter((g) => g.scope === "household" || g.owner_id === session.subject.user_id);
  if (!goals.length) return [];
  const { data: ms } = await session.supabase.from("goal_milestones").select("*").in("goal_id", goals.map((g) => g.id)).order("position");
  const byGoal = new Map<string, GoalMilestone[]>();
  for (const m of (ms ?? []) as GoalMilestone[]) byGoal.set(m.goal_id, [...(byGoal.get(m.goal_id) ?? []), m]);
  return goals.map((goal) => ({
    goal,
    milestones: byGoal.get(goal.id) ?? [],
    canWrite: goal.scope === "household" || session.accessTo("goals", goal.owner_id) === "write",
  }));
}
