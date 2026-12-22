import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { Card } from "@/components/ui";
import { ScreenHero, StatChips } from "@/components/blocks";
import { MOVE_FILL, MoveGrid } from "@/components/fitness/move-year";
import { moveYear } from "@/modules/fitness/year";

export const metadata = { title: "Your year of movement" };

export default async function MoveYearPage({ searchParams }: PageProps<"/fitness/year">) {
  const session = await getSession();
  const t = await getT(session);
  const ownerId = session.subject.user_id;
  const today = todayIn(session.profile.timezone);
  const thisYear = Number(today.slice(0, 4));
  const { year: yp } = await searchParams;
  const year = typeof yp === "string" && /^\d{4}$/.test(yp) ? Math.min(thisYear, Math.max(thisYear - 5, Number(yp))) : thisYear;
  const from = `${year}-01-01`, to = `${year}-12-31`;
  const wearOn = session.isModuleEnabled("wearables") && session.accessTo("wearables", ownerId) !== "none";
  const [{ data: w }, { data: l }, { data: s }] = await Promise.all([
    session.supabase.from("workout_logs").select("performed_on, duration_minutes").eq("owner_id", ownerId).eq("status", "done").gte("performed_on", from).lte("performed_on", to).limit(3000),
    session.supabase.from("strength_sets").select("performed_on").eq("owner_id", ownerId).gte("performed_on", from).lte("performed_on", to).limit(10000),
    wearOn ? session.supabase.from("wearable_daily").select("day, steps").eq("owner_id", ownerId).gte("day", from).lte("day", to) : Promise.resolve({ data: [] }),
  ]);
  const y = moveYear({
    year,
    today,
    workouts: (w ?? []) as { performed_on: string; duration_minutes: number | null }[],
    liftDays: new Set(((l ?? []) as { performed_on: string }[]).map((r) => r.performed_on)),
    steps: new Map(((s ?? []) as { day: string; steps: number | null }[]).filter((r) => r.steps != null).map((r) => [r.day, r.steps!])),
  });
  const lang = `${session.profile.language ?? "en"}-IN`;
  const monthLabels = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, m, 15))));
  const fmt = (d: string) => new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const peak = Math.max(1, ...y.months);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link href={`/fitness/year?year=${year - 1}`} className="pressable grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label={t("Previous year")}><ChevronLeft className="size-4" aria-hidden /></Link>
        <p className="font-display text-[20px]">{year}</p>
        {year < thisYear ? <Link href={`/fitness/year?year=${year + 1}`} className="pressable grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label={t("Next year")}><ChevronRight className="size-4" aria-hidden /></Link> : <span className="size-9" aria-hidden />}
      </div>
      <ScreenHero inline kicker={t("Your year of movement")} title={t("{n} sessions, {d} days moving", { n: y.sessions, d: y.moving })} height={140} />
      <StatChips
        items={[
          { tone: "green", value: String(y.sessions), label: t("sessions") },
          { tone: "blue", value: String(y.moving), label: t("days moving") },
          { tone: "orange", value: String(y.longestRun), label: t("longest run") },
        ]}
      />
      <Card className="space-y-3">
        <h2 className="text-[13px] font-semibold">{t("Every day of {year}", { year })}</h2>
        <MoveGrid
          days={y.days}
          startDow={y.startDow}
          today={today}
          monthLabels={monthLabels}
          label={(d) => `${fmt(d.date)}: ${d.sessions ? t("{n} sessions", { n: d.sessions }) : t("no session")}${d.minutes ? `, ${d.minutes} min` : ""}${d.steps ? `, ${d.steps.toLocaleString("en-IN")} ${t("steps")}` : ""}`}
        />
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-muted">
          {[t("Rest"), t("Steps only"), t("A session"), t("40+ min"), t("75+ min")].map((x, i) => (
            <li key={x} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: MOVE_FILL[i] }} aria-hidden />{x}</li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-[13px] font-semibold">{t("Sessions by month")}</h2>
        <ol className="flex h-28 items-end gap-1.5">
          {y.months.map((n, i) => (
            <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${monthLabels[i]}: ${n}`}>
              {n ? <span className="text-[10px] tabular-nums text-fg-muted">{n}</span> : null}
              <span className="block w-full origin-bottom rounded-t-[6px] [animation:bar-grow_.7s_cubic-bezier(.3,.8,.3,1)_both]" style={{ height: `${Math.max(3, (n / peak) * 80)}px`, background: n ? "var(--green)" : "var(--surface-2)", animationDelay: `${i * 40}ms` }} />
              <span className="text-[10px] text-fg-muted">{monthLabels[i].slice(0, 1)}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
