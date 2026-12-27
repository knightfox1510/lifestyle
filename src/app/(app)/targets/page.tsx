import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { addDays, todayIn } from "@/lib/dates";
import { Card } from "@/components/ui";
import { ScreenHero, StatChips } from "@/components/blocks";
import { BodyGoalsForm } from "@/app/(app)/body/forms";
import { GoalsForm } from "@/app/(app)/food/goals/goals-form";
import { GoalsCard } from "@/app/(app)/fitness/goals-card";
import { personFacts } from "@/lib/ai/person-facts";
import { waterSettings } from "@/lib/today";
import { goalProgress, withLiftDays, type FitnessGoal } from "@/modules/fitness/goals";
import { WaterTarget } from "./water-target";
import type { BodyGoals, NutritionGoals, WorkoutLog } from "@/lib/types";

export const metadata = { title: "My targets" };

/** Every target in one place: weight, food, weekly workouts and water. Your own. */
export default async function TargetsPage() {
  const session = await getSession();
  const t = await getT(session);
  const me = session.userId;
  const today = todayIn(session.profile.timezone);
  const on = (k: string) => session.isModuleEnabled(k) && !session.isHiddenFor(k, me);
  const none = Promise.resolve({ data: null });
  const [facts, water, bg, fg, logs, lifts] = await Promise.all([
    personFacts(session, me),
    waterSettings(session.supabase, me),
    on("body_recomp") ? session.supabase.from("body_goals").select("*").eq("owner_id", me).maybeSingle() : none,
    on("fitness") ? session.supabase.from("fitness_goals").select("*").eq("owner_id", me).eq("active", true).order("created_at") : none,
    on("fitness") ? session.supabase.from("workout_logs").select("*").eq("owner_id", me).gte("performed_on", addDays(today, -84)) : none,
    on("fitness") ? session.supabase.from("strength_sets").select("performed_on").eq("owner_id", me).gte("performed_on", addDays(today, -84)) : none,
  ]);
  const goals = bg.data as BodyGoals | null;
  const nutrition = facts.nutrition as NutritionGoals | null;
  const goalLogs = withLiftDays((logs.data ?? []) as WorkoutLog[], ((lifts.data ?? []) as { performed_on: string }[]).map((r) => r.performed_on));
  const weekly = ((fg.data ?? []) as FitnessGoal[]).map((x) => ({ id: x.id, kind: x.kind, times_per_week: x.times_per_week, min_minutes: x.min_minutes, progress: goalProgress(x, goalLogs, today) }));
  const chips = [
    ...(on("body_recomp") ? [{ tone: "green" as const, value: goals?.target_weight_kg ? `${goals.target_weight_kg} kg` : "–", label: t("goal") }] : []),
    ...(on("food_diary") ? [{ tone: "orange" as const, value: nutrition?.protein_g ? `${nutrition.protein_g} g` : "–", label: t("protein") }] : []),
    ...(on("fitness") ? [{ tone: "blue" as const, value: weekly.length ? String(weekly.reduce((a, g) => a + g.times_per_week, 0)) : "–", label: t("a week") }] : []),
    { tone: "lilac" as const, value: `${(water.target / 1000).toLocaleString("en-IN")} L`, label: t("water") },
  ];
  return (
    <div className="space-y-4">
      <ScreenHero title={t("My targets")} subtitle={t("Everything you're aiming for, in one place. Change any of it here.")} compact />
      <StatChips items={chips} />
      {on("body_recomp") ? (
        <section id="weight" className="scroll-mt-20 space-y-1.5">
          <h2 className="text-[13px] font-semibold">{t("Weight and body fat")}</h2>
          <BodyGoalsForm ownerId={me} goals={goals} current={facts.weight} />
        </section>
      ) : null}
      {on("food_diary") ? (
        <section id="food" className="scroll-mt-20 space-y-1.5">
          <h2 className="text-[13px] font-semibold">{t("Calories and protein")}</h2>
          <Card><GoalsForm ownerId={me} goals={nutrition} canWrite maintenance={facts.maintenance} weight={facts.weight} defaultUseHealth={session.profile.ai_use_medical_history} /></Card>
        </section>
      ) : null}
      {on("fitness") ? (
        <section id="workouts" className="scroll-mt-20 space-y-1.5">
          <h2 className="text-[13px] font-semibold">{t("Workouts each week")}</h2>
          <GoalsCard ownerId={me} today={today} goals={weekly} canWrite isSelf />
        </section>
      ) : null}
      <section id="water" className="scroll-mt-20 space-y-1.5">
        <h2 className="text-[13px] font-semibold">{t("Water")}</h2>
        <Card><WaterTarget current={water.target} weight={facts.weight} /></Card>
        <p className="px-1 text-[12px] text-fg-muted"><Link href="/settings/notifications" className="underline">{t("Water reminders and hours are in Notifications")}</Link></p>
      </section>
    </div>
  );
}
