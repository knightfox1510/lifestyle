import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { Badge, buttonClass } from "@/components/ui";
import { EditRecord } from "@/components/edit-record";
import { GoalSteps } from "@/components/goals/goal-steps";
import { AREA_BY_KEY, GOAL_AREAS, dayNum, dueLabel, goalProgress, pace } from "@/modules/goals/logic";
import type { Goal, GoalMilestone } from "@/lib/types";
import { deleteGoal, setGoalStatus, updateGoal } from "../actions";
import { ActionForm } from "@/components/action-form";

import { MeasuredHint } from "@/components/goals/measured-hint";
import { measuredContext, measuredGoals } from "@/lib/measured-goals";
import { detectMeasured } from "@/modules/goals/measured";

export const metadata = { title: "Goal" };

export default async function GoalPage({ params }: PageProps<"/plan/[id]">) {
  const { id } = await params;
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const { data: g } = await session.supabase.from("goals").select("*").eq("id", id).maybeSingle();
  if (!g) notFound();
  const goal = g as Goal;
  const { data: ms } = await session.supabase.from("goal_milestones").select("*").eq("goal_id", id).order("position");
  const milestones = (ms ?? []) as GoalMilestone[];
  const canWrite = goal.scope === "household" || session.accessTo("goals", goal.owner_id) === "write";
  const isOwner = goal.owner_id === session.userId;
  const area = AREA_BY_KEY[goal.area];
  const pr = goalProgress(goal, milestones);
  const hintCtx = isOwner && detectMeasured(goal.title) ? await measuredContext(session, (await measuredGoals(session, today, t)).currentWeight) : null;
  const pc = pace(goal, pr, today);
  const dueText = Object.fromEntries(
    milestones.filter((m) => m.due_date).map((m) => {
      const inDays = dayNum(m.due_date!) - dayNum(today);
      return [m.id, m.done_at ? "" : dueLabel(inDays, m.due_date, locale)];
    }),
  );
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const owner = session.members.find((m) => m.user_id === goal.owner_id);

  return (
    <div className="space-y-5">
      <Link href="/plan" className="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[13px] text-fg-muted hover:bg-surface-2"><ChevronLeft className="size-4" aria-hidden />{t("All goals")}</Link>
      <header className="space-y-2">
        <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: area.color }}><span aria-hidden>{area.emoji}</span> {t(area.label)}</p>
        <h1 className="text-[28px] font-display leading-tight tracking-[-0.03em]">{goal.title}</h1>
        {goal.why ? <p className="max-w-prose text-[15px] text-fg-muted">{goal.why}</p> : null}
        {/* A hand-ticked goal the app could measure: offer to switch it to the measured kind (and drop this copy). */}
        {hintCtx ? <MeasuredHint title={goal.title} ctx={hintCtx} planGoalId={goal.id} /> : null}
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
          {goal.scope === "household" ? <Badge tone="accent">{t("Shared")}{owner && !isOwner ? ` · ${owner.display_name}` : ""}</Badge> : null}
          {goal.status === "paused" ? <Badge>{t("Paused")}</Badge> : null}
          {pc === "ahead" ? <Badge tone="accent">{t("Ahead of pace")}</Badge> : pc === "behind" ? <Badge tone="warn">{t("Behind pace")}</Badge> : pc === "on-track" ? <Badge>{t("On track")}</Badge> : null}
          <span>{fmt(goal.start_date)}{goal.due_date ? ` → ${fmt(goal.due_date)}` : ""}</span>
        </div>
      </header>

      <GoalSteps goal={{ id: goal.id, status: goal.status, title: goal.title }} steps={milestones.map((m) => ({ id: m.id, title: m.title, due_date: m.due_date, done_at: m.done_at, position: m.position }))} canWrite={canWrite} dueText={dueText} />

      {canWrite ? (
        <div className="flex flex-wrap items-center gap-2">
          <EditRecord
            iconOnly={false}
            label={t("Edit goal")}
            fields={[
              { name: "title", label: t("Goal"), type: "text", maxLength: 120, required: true },
              { name: "area", label: t("Area"), type: "select", options: GOAL_AREAS.map((a) => ({ value: a.key, label: `${a.emoji} ${t(a.label)}` })) },
              { name: "why", label: t("Why it matters"), type: "textarea", maxLength: 500 },
              { name: "start_date", label: t("Start"), type: "date" },
              { name: "due_date", label: t("Finish line"), type: "date" },
            ]}
            values={{ title: goal.title, area: goal.area, why: goal.why, start_date: goal.start_date, due_date: goal.due_date }}
            onSave={updateGoal.bind(null, goal.id)}
          />
          {goal.status !== "done" ? (
            <ActionForm action={setGoalStatus.bind(null, goal.id, goal.status === "paused" ? "active" : "paused")}>
              <button className={buttonClass("secondary", "sm")}>{goal.status === "paused" ? t("Resume") : t("Pause")}</button>
            </ActionForm>
          ) : null}
          {isOwner ? (
            <form action={deleteGoal.bind(null, goal.id)}>
              <button className={buttonClass("danger", "sm")}>{t("Delete goal")}</button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
