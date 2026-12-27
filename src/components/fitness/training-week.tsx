import { BLOCK_CLASS } from "@/components/blocks";
import { cx } from "@/components/ui";
import { GROUP_LABEL, GROUP_TONE, SESSION_GROUPS, type DaySession, type SessionGroup } from "@/modules/fitness/week";

type T = (key: string, vars?: Record<string, string | number>) => string;
const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

/**
 * The training week: one column per day with the day's meeting load as a blue bar (from Outlook),
 * and each session as a chip in its group's colour: solid when done, dashed when still planned,
 * faded when skipped or missed.
 */
export function TrainingWeek({ week, today, sessions, meetingMin, dayLabel, t }: { week: string[]; today: string; sessions: DaySession[][]; meetingMin: number[] | null; dayLabel: (d: string) => string; t: T }) {
  const peak = Math.max(240, ...(meetingMin ?? [0]));
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {week.map((d, i) => {
        const isToday = d === today;
        return (
          <div key={d} className={cx("flex min-h-[150px] flex-col gap-1 rounded-2xl p-1.5 [animation:rise-in_.4s_cubic-bezier(.2,.8,.2,1)_both]", isToday ? "bg-yellow/35 ring-2 ring-yellow" : "bg-surface-2/60")} style={{ animationDelay: `${i * 40}ms` }}>
            <p className={cx("text-center text-[12px]", isToday ? "font-bold" : "text-fg-muted")}>{dayLabel(d)}</p>
            <p className="font-display -mt-1 text-center text-[17px] leading-none tabular-nums">{Number(d.slice(8))}</p>
            {meetingMin ? (
              <div className="relative mx-auto h-8 w-2.5 overflow-hidden rounded-full bg-surface" title={meetingMin[i] ? t("{time} in meetings", { time: hm(meetingMin[i]) }) : t("No meetings")}>
                <div className="absolute inset-x-0 bottom-0 origin-bottom rounded-full [animation:bar-grow_.7s_cubic-bezier(.3,.8,.3,1)_both]" style={{ height: `${Math.min(100, (meetingMin[i] / peak) * 100)}%`, background: meetingMin[i] >= 300 ? "var(--orange)" : "var(--blue)", animationDelay: `${i * 40}ms` }} />
              </div>
            ) : null}
            <ul className="mt-0.5 space-y-1">
              {sessions[i].map((s) => (
                <li
                  key={s.key}
                  title={`${s.plan ? `${t("Body plan")}: ` : ""}${s.title}${s.count ? ` × ${s.count}` : ""}${s.time ? ` · ${s.time}` : ""}${s.minutes ? ` · ${s.minutes} min` : ""} · ${t(s.state === "done" ? "Done" : s.state === "planned" ? "Planned" : s.state === "skipped" ? "Skipped" : "Missed")}`}
                  className={cx(
                    "rounded-lg px-0.5 py-1 text-center text-[9.5px] font-semibold leading-tight tracking-tight",
                    s.state === "done" && BLOCK_CLASS[GROUP_TONE[s.group]],
                    s.state === "planned" && "border-[1.5px] border-dashed bg-surface",
                    (s.state === "skipped" || s.state === "missed") && "bg-surface text-fg-muted line-through opacity-70",
                  )}
                  style={s.state === "planned" ? { borderColor: `var(--${GROUP_TONE[s.group]})` } : undefined}
                >
                  {s.time ? <span className="block whitespace-nowrap font-mono text-[8.5px] opacity-80">{s.time}</span> : null}
                  <span className="block truncate">{s.plan ? "◆ " : ""}{s.title}</span>
                  {s.count ? <span className="block text-[9px] opacity-80 tabular-nums">× {s.count}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Sessions done by group over the last weeks: a grid whose cells deepen with each session. */
export function SessionGrid({ grid, weeks, weekLabel, t }: { grid: Record<SessionGroup, number[]>; weeks: string[]; weekLabel: (w: string) => string; t: T }) {
  return (
    <div className="space-y-1.5">
      {SESSION_GROUPS.map((g, gi) => (
        <div key={g} className="grid grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-2">
          <p className="truncate text-[12px] font-medium">{t(GROUP_LABEL[g])}</p>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
            {grid[g].map((n, i) => (
              <span
                key={weeks[i]}
                title={t("{group}, week of {week}: {n}", { group: t(GROUP_LABEL[g]), week: weekLabel(weeks[i]), n })}
                className="block h-6 rounded-md [animation:pop_.35s_ease-out_both]"
                style={{ background: n ? `color-mix(in oklab, var(--${GROUP_TONE[g]}) ${Math.min(100, 30 + n * 22)}%, var(--surface-2))` : "var(--surface-2)", animationDelay: `${gi * 60 + i * 25}ms` }}
              />
            ))}
          </div>
        </div>
      ))}
      <div className="grid grid-cols-[minmax(0,7.5rem)_1fr] gap-2">
        <span />
        <div className="grid gap-1 text-center text-[11px] text-fg-muted" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
          {weeks.map((w, i) => <span key={w}>{i === weeks.length - 1 ? t("now") : weekLabel(w)}</span>)}
        </div>
      </div>
    </div>
  );
}
