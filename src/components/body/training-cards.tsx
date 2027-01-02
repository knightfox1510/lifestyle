import { QuickDone } from "@/components/workout/quick";
import { SwapExercise } from "@/components/body/swap-exercise";
import { Show3D } from "@/components/fitness/exercise-3d";
import Link from "next/link";
import { Card, cx } from "@/components/ui";
import type { getT } from "@/lib/i18n/server";
import { SessionBody } from "@/components/body/session-body";
import { MUSCLE_LABEL, type Muscle } from "@/modules/body/muscles";
import type { Gap } from "@/modules/body/training";
import type { PlanDay } from "@/modules/recomp/plan";

type T = Awaited<ReturnType<typeof getT>>;
const DOW = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export type SessionMove = { alternatives: { id: string; name: string; equipment: string }[]; id: string; name: string; sets: number; reps: string; weight: number | null; up: boolean; last: string | null; muscle: Muscle | null };

/** Today's session: the muscles it works on a front and back figure, each move with today's weight and last time's. */
export function SessionCard({ ownerId, date, w, moves, main, help, worked = false, sex = null, done, t }: { ownerId: string; date: string; w: PlanDay; moves: SessionMove[]; main: Muscle[]; help: Muscle[]; /** The muscles are from what you logged today, not the plan. */ worked?: boolean; sex?: "female" | "male" | "other" | null; done: boolean; t: T }) {
  const names = (ms: Muscle[]) => ms.map((m) => t(MUSCLE_LABEL[m])).join(", ") || "–";
  const figure = (
    <>
      <SessionBody main={main} help={help} sex={sex} labels={{ front: t("Front"), back: t("Back"), aria: t("Works {main}; helped by {help}", { main: names(main), help: names(help) }) }} />
      <div className="flex flex-wrap gap-3 text-[12px] text-fg-muted">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-green" />{t("Main work")}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-lilac" />{t("Helps")}</span>
      </div>
      {worked ? <p className="text-[12.5px]"><b className="font-semibold">{t("Worked today")}:</b> {names([...main, ...help])}</p> : null}
    </>
  );
  if (w.kind !== "strength") {
    // A rest day is never "done": training on it gets said, not ticked.
    const rest = w.kind === "rest";
    return (
      <Card className={cx("space-y-3", done && !rest && "is-done")}>
        <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Today's session")}</p>
          <p className="text-[16px] font-semibold">{w.kind === "rest" ? t("Rest day") : `${t(w.title)} · ${t("{n} min", { n: w.minutes })}`}</p>
          <p className="text-[12px] text-fg-muted">{rest ? (done ? t("You trained today anyway. Now rest and sleep well") : t("Recover: sleep well, a short walk is fine")) : done ? t("Done today") : w.kind === "walk" ? t("Log your walk here and it's ticked off") : t("Counts toward your workouts this week")}</p>
        </div>
        {rest ? null : done ? <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-fg">✓</span> : <QuickDone ownerId={ownerId} date={date} day={w} />}
        </div>
        {worked ? figure : null}
      </Card>
    );
  }
  const ups = moves.filter((m) => m.up).length;
  return (
    <section aria-label={t("Today's session")} className="space-y-3 rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold">{t("Today's session")} · {t(w.title)}</h2>
        <span className={cx("text-[12px]", done ? "font-semibold text-accent" : "text-fg-muted")}>{done ? `✓ ${t("done today")}` : t("{n} min", { n: w.minutes })}</span>
      </div>
      {figure}
      <ol className="divide-y divide-border">
        {moves.map((m, i) => (
          <li key={`${m.name}-${i}`} className="flex items-center gap-3 py-2.5">
            <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full text-[12px] text-fg-muted ring-2 ring-inset ring-border">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14.5px] font-semibold">{m.name}</p>
              <p className="truncate text-[12px] text-fg-muted">{[m.muscle ? t(MUSCLE_LABEL[m.muscle]) : null, m.last ? t("last {x}", { x: m.last }) : t("new")].filter(Boolean).join(" · ")}</p>
            </div>
            <SwapExercise ownerId={ownerId} dow={w.dow} from={m.id} name={m.name} options={m.alternatives} />
            <Show3D id={m.id} name={m.name} />
            <div className="shrink-0 text-right">
              <p className="font-display text-[17px] tabular-nums">{m.weight !== null ? `${m.weight} kg` : "–"}{m.up ? <span className="ml-1 text-[11px] font-sans text-accent">▲</span> : null}</p>
              <p className="text-[12px] tabular-nums text-fg-muted">{m.sets} × {m.reps}</p>
            </div>
          </li>
        ))}
      </ol>
      {ups ? <p className="text-[12px] text-fg-muted">{t("▲ goes up a step: every set reached the top of the range last time.")}</p> : null}
      <Link href="/my-body/workout" className="block rounded-full bg-accent py-3 text-center text-[15px] font-semibold text-accent-fg">{done ? t("Open the workout") : t("Start workout")}</Link>
    </section>
  );
}

/** This week's hard sets per muscle against the 10–20 that grow muscle, with what the rest of the plan adds and the gaps. */
/** A striped mark: worked by a cardio routine, which isn't counted as sets. */
const STRIPES = { backgroundImage: "repeating-linear-gradient(135deg, color-mix(in oklab, var(--orange) 32%, transparent) 0 2px, transparent 2px 7px)" };

export function WeekMusclesCard({ rows, gaps, also = [], t }: { rows: { muscle: Muscle; done: number; planned: number }[]; gaps: Gap[]; /** Worked by cardio routines this week. */ also?: Muscle[]; t: T }) {
  const pct = (n: number) => Math.min(100, (n / 20) * 100);
  return (
    <section aria-label={t("Muscles this week")} className="space-y-3 rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold">{t("Muscles this week")}</h2>
        <Link href="/fitness/strength" className="text-[13px] font-medium text-accent">{t("Body map")} →</Link>
      </div>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.muscle} className="grid grid-cols-[88px_1fr_64px] items-center gap-2.5 text-[13px]">
            <span className="flex items-center gap-1.5">{t(MUSCLE_LABEL[r.muscle])}{also.includes(r.muscle) ? <span role="img" aria-label={t("also worked by cardio")} className="h-2 w-3.5 shrink-0 rounded-full bg-surface-2" style={STRIPES} /> : null}</span>
            <div className="relative h-2.5 overflow-hidden rounded-full bg-surface-2">
              <div aria-hidden className="absolute inset-y-0 left-1/2 right-0 rounded-r-full bg-green/15" />
              <div aria-hidden className="absolute inset-y-0 left-0 rounded-full bg-green/35" style={{ width: `${pct(r.done + r.planned)}%` }} />
              <div aria-hidden className="absolute inset-y-0 left-0 rounded-full bg-green" style={{ width: `${pct(r.done)}%` }} />
            </div>
            <span className={`text-right tabular-nums ${r.done + r.planned < 6 ? "text-danger" : "text-fg-muted"}`}>{Math.round(r.done)}{r.planned ? `+${Math.round(r.planned)}` : ""}</span>
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-fg-muted">{t("Hard sets done, then what the rest of your plan adds. The shaded half is the 10–20 that grow muscle.")}</p>
      {rows.some((r) => also.includes(r.muscle)) ? <p className="flex items-center gap-2 text-[12px] text-fg-muted"><span aria-hidden className="h-2.5 w-6 shrink-0 rounded-full bg-surface-2" style={STRIPES} />{t("Striped mark: also worked by your cardio routines. Not counted as sets.")}</p> : null}
      {gaps.length ? (
        <div className="space-y-1 rounded-2xl bg-yellow p-3 text-yellow-ink">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-75">{t("Fill the gaps")}</p>
          <ul className="space-y-1 text-[13px]">
            {gaps.map((g) => (
              <li key={g.muscle}>
                <b className="font-semibold">{t(MUSCLE_LABEL[g.muscle])}</b> · {t("{n} sets so far", { n: Math.round(g.sets) })}
                {g.move ? <> · {t("add {move} 3 × 10–12", { move: g.move.name })}{g.day ? ` ${t("on {day} ({title})", { day: t(DOW[g.day.dow]), title: t(g.day.title) })}` : ""}</> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
