import type { getT } from "@/lib/i18n/server";
import type { CheckinRecord } from "@/lib/recomp";
import type { Checkin } from "@/modules/recomp/checkin";
import { CheckinButtons } from "@/app/(app)/body/plan/plan-controls";

type T = Awaited<ReturnType<typeof getT>>;

/**
 * The weekly check-in: how the week went against the plan, the reasons, and at most one change for next week
 * (Apply / Keep as it is). Once applied: what changed, with Undo.
 */
export function CheckinCard({ c, week, record, ownerId, canWrite, t }: { c: Checkin; week: number; record: CheckinRecord | null; ownerId: string; canWrite: boolean; t: T }) {
  const applied = record?.applied && Object.keys(record.applied).length ? record.applied : null;
  const tiles = [
    [t("Ate"), c.ateAvg !== null ? `${c.ateAvg.toLocaleString()}` : "—", c.daysLogged ? t("avg, {n} days logged", { n: c.daysLogged }) : t("not logged")],
    [t("Workouts"), `${c.sessionsDone} / ${c.plannedSessions}`, t("this week")],
    [t("Steps"), c.stepsAvg !== null ? c.stepsAvg.toLocaleString() : "—", c.stepsAvg !== null ? t("a day") : t("not tracked")],
  ];
  return (
    <section aria-label={t("Weekly check-in")} className="space-y-3 rounded-[22px] bg-ink p-4 text-cream">
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-yellow">{t("Weekly check-in · week {n}", { n: week })}</p>
      <h2 className="font-display text-[21px] leading-tight">{t(c.headline)}</h2>
      <div className="grid grid-cols-3 gap-2">
        {tiles.map(([a, b, d]) => (
          <div key={a} className="rounded-xl bg-white/8 p-2">
            <p className="text-[11px] opacity-70">{a}</p>
            <p className="text-[15px] font-semibold tabular-nums">{b}</p>
            <p className="text-[11px] opacity-70">{d}</p>
          </div>
        ))}
      </div>
      {c.notes.length ? <ul className="list-disc space-y-1 pl-4 text-[13px] opacity-85">{c.notes.map((n) => <li key={n}>{t(n)}</li>)}</ul> : null}
      {applied ? (
        <p className="text-[13px]">
          ✓ {applied.kcal ? t("Calories {a} → {b}", { a: applied.kcal[0].toLocaleString(), b: applied.kcal[1].toLocaleString() }) : t("Steps {a} → {b}", { a: applied.steps![0].toLocaleString(), b: applied.steps![1].toLocaleString() })}
        </p>
      ) : c.change ? (
        <p className="text-[14px] font-medium">
          {c.change.kcal ? t("Next week, eat {n} kcal a day.", { n: c.change.kcal.toLocaleString() }) : t("Next week, walk {n} steps a day.", { n: (c.change.steps ?? 0).toLocaleString() })}
        </p>
      ) : (
        <p className="text-[14px] font-medium">{t("No change needed. Keep going as you are.")}</p>
      )}
      {canWrite && !record?.dismissed ? <CheckinButtons ownerId={ownerId} week={week} hasChange={Boolean(c.change)} applied={Boolean(applied)} /> : null}
    </section>
  );
}
