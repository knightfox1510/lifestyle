import { ExercisePicker } from "@/components/fitness/exercise-picker";
import { exerciseContext } from "@/lib/exercise-context";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { addDays, dayOfWeek, todayIn } from "@/lib/dates";
import { Card, EmptyState } from "@/components/ui";
import { StatChips } from "@/components/blocks";
import { BodyMap } from "@/components/body/body-map";
import { Spark } from "@/components/body/spark";
import { MUSCLES, MUSCLE_LABEL, setsByMuscle, topLifts, weeklyBand, weeklyVolume, type StrengthSet } from "@/modules/body/muscles";
import { deleteSet } from "@/app/(app)/body/strength-actions";
import { RepeatSessions, SetAgain } from "@/components/body/quick-lifts";
import { ActionForm } from "@/components/action-form";
import { RecordMomentHost } from "@/components/body/record-moment";
import { personalBests, prEvents, recordMuscles, type LiftRow } from "@/modules/body/records";
import { readiness } from "@/modules/body/recomp";
import { loadAndReadiness } from "@/modules/body/training";
import { Trophy } from "lucide-react";

export const metadata = { title: "Strength" };

export default async function StrengthPage() {
  const session = await getSession();
  const t = await getT(session);
  const ownerId = session.subject.user_id;
  const today = todayIn(session.profile.timezone);
  const fitnessOn = session.isModuleEnabled("fitness");
  const access = fitnessOn ? session.accessTo("fitness", ownerId) : "none";
  if (access === "none") {
    return <EmptyState title={t("Strength lives in Fitness")}>{t("Turn on Fitness (or ask your partner to share it) to log sets and see the body map.")}</EmptyState>;
  }
  const weekOf = (d: string) => addDays(d, -((dayOfWeek(d) + 6) % 7));
  const from = addDays(today, -27);
  const medicalOn = session.isModuleEnabled("medical_records") && session.accessTo("medical_records", ownerId) !== "none";
  const [{ data }, { data: mp }, { data: allTime }] = await Promise.all([
    session.supabase.from("strength_sets").select("id, performed_on, exercise, muscle, weight_kg, reps, created_at").eq("owner_id", ownerId).gte("performed_on", addDays(today, -84)).order("performed_on", { ascending: false }).order("created_at", { ascending: false }).limit(2000),
    // Only to pick the body map's figure.
    medicalOn ? session.supabase.from("medical_profiles").select("sex").eq("owner_id", ownerId).maybeSingle() : Promise.resolve({ data: null }),
    // Every weighted set ever, for personal bests (records are rare, the history isn't big).
    session.supabase.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", ownerId).not("weight_kg", "is", null).order("performed_on").limit(20000),
  ]);
  const history = ((allTime ?? []) as LiftRow[]).map((s) => ({ ...s, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg) }));
  const events = prEvents(history);
  const bests = personalBests(history).slice(0, 8);
  const recentFrom = addDays(today, -13);
  const freshRecords = recordMuscles(events, recentFrom);
  const recordsThisMonth = events.filter((e) => e.date >= addDays(today, -29)).length;
  const rows = ((data ?? []) as (StrengthSet & { id: string })[]).map((s) => ({ ...s, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg) }));
  const last4 = rows.filter((s) => s.performed_on >= from);
  const byMuscle = setsByMuscle(rows, from);
  const lifts = topLifts(rows, weekOf);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(weekOf(today), -7 * (7 - i)));
  const volume = weeklyVolume(rows, weeks, weekOf);
  const peak = Math.max(1, ...volume);
  const days = new Set(last4.map((s) => s.performed_on)).size;
  const under = MUSCLES.filter((m) => ["none", "low"].includes(weeklyBand(byMuscle[m] / 4)));
  // Per muscle: last trained, sets this week, recovering / ready / due. Per exercise: last session and best.
  const ctx = exerciseContext(rows, today, t);
  const kg = (n: number) => `${Math.round(n).toLocaleString("en-IN")} kg`;
  // Training load against readiness, 14 days: minutes trained (a set ~3 min) and that morning's readiness.
  const days14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const wearOn = session.isModuleEnabled("wearables") && session.accessTo("wearables", ownerId) !== "none";
  const [{ data: wl }, { data: wr }] = await Promise.all([
    session.supabase.from("workout_logs").select("performed_on, duration_minutes, status").eq("owner_id", ownerId).eq("status", "done").gte("performed_on", days14[0]),
    wearOn ? session.supabase.from("wearable_daily").select("day, hrv_ms, resting_hr, sleep_minutes").eq("owner_id", ownerId).gte("day", addDays(today, -80)).order("day") : Promise.resolve({ data: [] }),
  ]);
  const minutes = new Map<string, number>();
  for (const w of (wl ?? []) as { performed_on: string; duration_minutes: number | null }[]) minutes.set(w.performed_on, (minutes.get(w.performed_on) ?? 0) + (w.duration_minutes ?? 0));
  for (const s of rows.filter((x) => x.performed_on >= days14[0])) minutes.set(s.performed_on, (minutes.get(s.performed_on) ?? 0) + 3);
  const wear = (wr ?? []) as { day: string; hrv_ms: number | null; resting_hr: number | null; sleep_minutes: number | null }[];
  const readyBy = new Map<string, number>();
  for (const d of days14) { const upTo = wear.filter((x) => x.day <= d); if (upTo.at(-1)?.day === d) { const r = readiness(upTo, d); if (r) readyBy.set(d, r.score); } }
  const lr = loadAndReadiness(days14, minutes, readyBy);
  const lastDay = rows[0]?.performed_on;
  const lastSession = lastDay ? rows.filter((s) => s.performed_on === lastDay) : [];
  // The last few sessions before today, to log again in one tap.
  const pastDays = [...new Set(rows.map((s) => s.performed_on))].filter((d) => d < today).slice(0, 3);
  const lang = `${session.profile.language ?? "en"}-IN`;
  const past = pastDays.map((d) => {
    const sets = rows.filter((s) => s.performed_on === d);
    const names = [...new Set(sets.map((s) => s.exercise))];
    return { date: d, sets: sets.length, label: new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), summary: names.slice(0, 4).join(", ") + (names.length > 4 ? ` +${names.length - 4}` : "") };
  });

  return (
    <div className="space-y-4">
      <RecordMomentHost />
      <StatChips
        items={[
          { tone: "blue", value: String(last4.length), label: t("sets, 4 weeks") },
          { tone: "green", value: String(days), label: t("lifting days") },
          { tone: "lilac", value: volume.at(-1) ? `${Math.round(volume.at(-1)! / 100) / 10}t` : "0", label: t("this week") },
        ]}
      />

      {access === "write" && past.length ? (
        <section className="space-y-2">
          <h2 className="px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Do it again")}</h2>
          <RepeatSessions ownerId={ownerId} today={today} sessions={past} />
        </section>
      ) : null}

      {access === "write" ? (
        // The exercise library: browse or start from a muscle, then one exercise with its variations, and log.
        <ExercisePicker ownerId={ownerId} today={today} {...ctx} label={t("Log new sets")} />
      ) : null}

      <Card className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold">{t("Sets by muscle")}</h2>
          <span className="text-[12px] text-fg-muted">{t("Last 4 weeks")}</span>
        </div>
        <BodyMap
          sets={byMuscle}
          records={freshRecords}
          sex={(mp as { sex: "female" | "male" | "other" | null } | null)?.sex ?? null}
          footer={under.length && rows.length ? <p className="rounded-xl bg-surface-2 px-3 py-2 text-[13px]">{t("Light on: {list}. For fat loss without losing muscle, aim for about 10 hard sets a week for each big muscle.", { list: under.slice(0, 5).map((m) => t(MUSCLE_LABEL[m]).toLowerCase()).join(", ") })}</p> : null}
        />
      </Card>

      {lifts.length ? (
        <Card className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{t("Top lifts · estimated 1RM")}</h2>
            <span className="text-[12px] text-fg-muted">{t("by week")}</span>
          </div>
          <ul className="divide-y divide-border">
            {lifts.map((l) => (
              <li key={l.name} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{l.name}</p>
                  <p className="text-[12px] text-fg-muted tabular">{t("Last top set {w} × {r}", { w: l.last.weight_kg ?? 0, r: l.last.reps })}</p>
                </div>
                <Spark values={l.trend} color="var(--green)" />
                <p className="font-display w-16 text-right text-[22px] tabular-nums">{Math.round(l.latest)}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {readyBy.size >= 5 ? (
        <Card className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{t("Training load and readiness")}</h2>
            <span className="text-[12px] text-fg-muted">{t("14 days")}</span>
          </div>
          <div className="relative h-24" role="img" aria-label={t("Minutes trained each day as bars, readiness as a line")}>
            <div className="absolute inset-0 flex items-end gap-1">
              {lr.series.map((s) => <div key={s.day} className="flex-1 rounded-t bg-orange" style={{ height: `${Math.min(100, (s.load / 90) * 100)}%`, opacity: s.load ? 1 : 0 }} />)}
            </div>
            <svg viewBox="0 0 140 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
              <polyline fill="none" stroke="var(--yellow)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" points={lr.series.map((s, i) => (s.ready === null ? null : `${i * 10 + 5},${100 - s.ready}`)).filter(Boolean).join(" ")} />
            </svg>
          </div>
          <div className="flex gap-4 text-[12px] text-fg-muted">
            <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-orange" />{t("Minutes trained")}</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-yellow" />{t("Readiness")}</span>
          </div>
          {lr.afterHard !== null && lr.afterEasy !== null ? (
            <p className="text-[13px]">{lr.afterHard < lr.afterEasy - 5 ? t("After a hard day your readiness is about {h}; after an easy one, {e}. Keep an easy day between hard ones.", { h: lr.afterHard, e: lr.afterEasy }) : t("Readiness holds up after hard days ({h} vs {e} after easy ones): you're recovering well.", { h: lr.afterHard, e: lr.afterEasy })}</p>
          ) : null}
        </Card>
      ) : null}

      {bests.length ? (
        <Card tone="yellow" className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold"><Trophy className="size-4" aria-hidden /> {t("Personal bests")}</h2>
            <span className="text-[12px] text-fg-muted">{recordsThisMonth ? t("{n} new in 30 days", { n: recordsThisMonth }) : t("estimated 1RM")}</span>
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {bests.map((b) => {
              const fresh = b.date >= recentFrom && b.records > 0;
              return (
                <li key={b.exercise} className={fresh ? "relative rounded-2xl bg-ink p-3 text-cream" : "relative rounded-2xl bg-surface/80 p-3"}>
                  {fresh ? <span className="absolute right-2 top-2 rounded-full bg-yellow px-1.5 py-0.5 text-[11px] font-bold uppercase text-ink">{t("New")}</span> : null}
                  <p className="truncate pr-8 text-[12px] font-semibold opacity-80">{b.exercise}</p>
                  <p className="font-display text-[24px] leading-tight tabular-nums">{Math.round(b.e1rm)}<span className="text-[13px] font-normal opacity-70"> kg</span></p>
                  <p className="text-[12px] opacity-70 tabular">{b.weight} × {b.reps} · {new Date(`${b.date}T12:00:00Z`).toLocaleDateString(`${session.profile.language ?? "en"}-IN`, { day: "numeric", month: "short", timeZone: "UTC" })}{b.records ? ` · ${t("beaten {n}×", { n: b.records })}` : ""}</p>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold">{t("Weekly volume")}</h2>
          <span className="text-[12px] text-fg-muted tabular">{t("this week {kg}", { kg: kg(volume.at(-1) ?? 0) })}</span>
        </div>
        <ol className="flex h-24 items-end gap-2" aria-label={t("Kilos moved each week, last 8 weeks")}>
          {volume.map((v, i) => (
            <li key={weeks[i]} className="flex h-full flex-1 flex-col justify-end" title={kg(v)}>
              <span className="block origin-bottom rounded-t-[8px] [animation:bar-grow_.7s_cubic-bezier(.3,.8,.3,1)_both]" style={{ height: `${Math.max(4, (v / peak) * 88)}px`, background: i === volume.length - 1 ? "var(--blue)" : "color-mix(in oklab, var(--blue) 45%, var(--surface-2))", animationDelay: `${i * 40}ms` }} />
            </li>
          ))}
        </ol>
      </Card>

      {lastSession.length ? (
        <Card className="space-y-1">
          <h2 className="text-[13px] font-semibold">{t("Last session · {date}", { date: new Date(`${lastDay}T12:00:00Z`).toLocaleDateString(`${session.profile.language ?? "en"}-IN`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) })}</h2>
          <ul className="divide-y divide-border">
            {lastSession.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-[14px]">
                <span className="min-w-0 truncate">{s.exercise} <span className="text-fg-muted">· {t(MUSCLE_LABEL[s.muscle])}</span></span>
                <span className="flex shrink-0 items-center gap-2 tabular">
                  {s.weight_kg ? `${s.weight_kg} kg × ${s.reps}` : `× ${s.reps}`}
                  {access === "write" ? <SetAgain setId={s.id} today={today} hasWeight={Boolean(s.weight_kg)} /> : null}
                  {session.userId === ownerId ? (
                    <ActionForm action={deleteSet.bind(null, s.id)}><button className="text-[12px] text-fg-muted hover:text-danger" aria-label={t("Delete set")}>✕</button></ActionForm>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : !rows.length ? (
        <EmptyState title={t("Log your first lift")}>{t("Sets you log colour in the body map, so you can see what's getting work and what isn't.")}</EmptyState>
      ) : null}
      <p className="text-[12px] text-fg-muted"><Link href="/fitness" className="underline">{t("Workouts and classes are in Fitness.")}</Link></p>
    </div>
  );
}
