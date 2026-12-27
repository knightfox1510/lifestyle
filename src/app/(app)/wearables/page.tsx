import { Footprints, HeartPulse, Moon, RefreshCw, Smartphone } from "lucide-react";
import { dayNotes } from "@/lib/day-notes";
import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import { addDays, lastNDays, shortDate, todayIn } from "@/lib/dates";
import { Card, EmptyState, Notice, buttonClass, Section, StatTile } from "@/components/ui";
import { ColumnChart, LineChart } from "@/components/charts";
import type { WearableDay } from "@/lib/types";
import { CsvImport, ManualDayForm, TokenCreator } from "./client";
import { HealthConnectSync, type SyncStatus } from "./health-connect";
import { revokeIngestToken } from "./actions";
import { getT } from "@/lib/i18n/server";
import { Block } from "@/components/blocks";
import { BandChart } from "@/components/body/band-chart";
import { normalBand, readiness, readinessReasons, type ReadinessReason } from "@/modules/body/recomp";
import Link from "next/link";
import { dowOf, effectiveTargets, loadPlan, planStepsToday, planWeekNo } from "@/lib/recomp";
import { dayWithMode } from "@/modules/recomp/plan";
import { ClearDayMode, TakeItEasy } from "@/app/(app)/body/plan/plan-controls";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Steps & sleep" };

export default async function WearablesPage() {
  const session = await getSession();
  const ownerId = session.subject.user_id;
  const isSelf = ownerId === session.userId;
  const today = todayIn(session.profile.timezone);
  const [{ data }, tokens, h, hc] = await Promise.all([
    session.supabase.from("wearable_daily").select("*").eq("owner_id", ownerId).gte("day", addDays(today, -89)).order("day"),
    isSelf ? session.supabase.from("ingest_tokens").select("id, label, created_at, last_used_at").eq("user_id", session.userId) : Promise.resolve({ data: [] }),
    headers(),
    isSelf ? session.supabase.from("health_connect_syncs").select("last_run_at, last_status, last_message, last_day, days_imported, via, data_sources").eq("user_id", session.userId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const rows = (data ?? []) as WearableDay[];
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const days30 = lastNDays(today, 30);
  const notes = (await dayNotes(session, ownerId, days30[0])).map((n) => ({ key: n.key, label: `📝 ${n.label}` }));
  const last7 = lastNDays(today, 7).map((d) => byDay.get(d)).filter(Boolean) as WearableDay[];
  const avg = (k: keyof WearableDay) => {
    const v = last7.map((r) => r[k]).filter((x): x is number => typeof x === "number");
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host") ?? "your-app"}`;
  const sleepAvg = avg("sleep_minutes");
  // The same 30 days, a month earlier: the dashed line, if there's data then.
  const prev30 = (k: "steps" | "sleep_minutes") => {
    const vals = days30.map((d) => byDay.get(addDays(d, -30))?.[k] ?? null);
    return vals.filter((v) => v != null).length >= 5 ? vals : undefined;
  };

  // Recovery: last night against your usual (the 60 days before), and readiness with what drove it.
  const t = await getT(session);
  const last = rows.at(-1);
  const fresh = last && last.day >= addDays(today, -1) ? last : null;
  const ready = fresh ? readiness(rows, today) : null;
  const before = rows.filter((r) => r.day < (fresh?.day ?? today)).slice(-60);
  const bands = { hrv: normalBand(before.map((r) => r.hrv_ms)), rhr: normalBand(before.map((r) => r.resting_hr)), sleep: normalBand(before.map((r) => r.sleep_minutes)) };
  const series = (k: "hrv_ms" | "resting_hr" | "sleep_minutes" | "steps") => days30.map((d) => byDay.get(d)?.[k] ?? null);
  const hm = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);
  const tone = ready ? (ready.score >= 70 ? "green" : ready.score >= 50 ? "yellow" : "orange") : "lilac";
  const headline = ready ? (ready.score >= 70 ? t("Your body is ready") : ready.score >= 50 ? t("A steady day") : t("Your body needs rest")) : null;

  // The body plan, if there is one: today's session, and the step target.
  const plan = isSelf || session.accessTo("body_recomp", ownerId) !== "none" ? await loadPlan(session, ownerId) : null;
  const canPlan = Boolean(plan) && session.accessTo("body_recomp", ownerId) === "write";
  const mode = plan?.day_modes?.[today] ?? null;
  const planDay = plan ? dayWithMode(effectiveTargets(plan), plan.week[dowOf(today)], mode, planWeekNo(plan, today)) : null;
  // No plan: their own step target from My targets.
  const ownSteps = plan ? null : isSelf ? session.profile.steps_target ?? null : ((await session.supabase.from("profiles").select("steps_target").eq("id", ownerId).maybeSingle()).data as { steps_target?: number | null } | null)?.steps_target ?? null;
  const stepTarget = plan ? planStepsToday(plan, today) : ownSteps;
  const hardDay = planDay && (planDay.workout.kind === "strength" || planDay.workout.kind === "activity");

  // How fresh the data is: the newest save, and (for your own) which apps it came from.
  const newest = rows.reduce<string | null>((a, r) => (!a || r.updated_at > a ? r.updated_at : a), null);
  const ago = newest ? hoursSince(newest) : null;
  const sync = (hc.data ?? null) as PhoneSync;
  const fromApps = sync?.via === "app" ? sync.data_sources ?? [] : [];
  const agoText = ago === null ? null : ago < 1 ? t("within the hour") : ago < 48 ? t("{n} h ago", { n: Math.round(ago) }) : t("{n} days ago", { n: Math.round(ago / 24) });
  const syncHealthy = Boolean(sync?.last_run_at && sync.last_status !== "error" && hoursSince(sync.last_run_at) < 36);

  const reasonText = (r: ReadinessReason) =>
    r.kind === "sleep"
      ? `${t("Sleep")} ${hm(r.value)} · ${r.diff >= 0 ? t("7 h or more") : t("{m} min short of 7 h", { m: -r.diff })}`
      : r.kind === "hrv"
        ? `${t("HRV")} ${r.value} ms · ${r.effect === "neutral" ? t("about your usual") : r.diff > 0 ? t("{n}% above your usual", { n: r.diff }) : t("{n}% below your usual", { n: -r.diff })}`
        : `${t("Resting HR")} ${r.value} · ${r.effect === "neutral" ? t("about your usual") : r.diff > 0 ? t("{n} above your usual", { n: r.diff }) : t("{n} below your usual", { n: -r.diff })}`;
  const avg7 = { steps: avg("steps"), sleep_minutes: sleepAvg, hrv_ms: avg("hrv_ms"), resting_hr: avg("resting_hr") };
  const fmt = (k: "steps" | "sleep_minutes" | "hrv_ms" | "resting_hr", v: number | null | undefined) => (v == null ? "–" : k === "sleep_minutes" ? hm(Math.round(v)) : k === "steps" ? Math.round(v).toLocaleString("en-IN") : String(Math.round(v)));

  const recovery = fresh ? (
    <div className="space-y-2.5">
      {ready ? (
        <Block tone={tone}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-80">{t("Readiness")} · {shortDate(fresh.day)}</p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <p className="font-display text-[28px] leading-[1.02]">{headline}<span className="text-orange">.</span></p>
            <p className="font-display text-[44px] leading-none tabular-nums">{ready.score}</p>
          </div>
          <p className="mt-1.5 text-[13px] opacity-90">{ready.score >= 70 ? t("A good day for a hard session.") : ready.score >= 50 ? t("Train as planned, nothing heroic.") : t("Keep it light: a walk, mobility or rest.")}</p>
          <ul className="mt-2 space-y-0.5 text-[12.5px]">
            {readinessReasons(ready).map((r) => (
              <li key={r.kind} className="flex items-center gap-1.5">
                <span aria-hidden className={`size-2 shrink-0 rounded-full ${r.effect === "bad" ? "bg-current" : r.effect === "good" ? "border-2 border-current" : "bg-current opacity-40"}`} />
                <span className="sr-only">{r.effect === "bad" ? t("Pulling it down:") : r.effect === "good" ? t("Helping:") : ""}</span>
                {reasonText(r)}
              </li>
            ))}
          </ul>
          {planDay ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg/40 px-3 py-2 text-[13px]">
              <Link href="/body/plan" className="min-w-0">
                <span className="opacity-80">{t("Today's plan")}: </span>
                <span className="font-semibold">{planDay.workout.kind === "rest" ? t("Rest day") : `${t(planDay.workout.title)} · ${t("{n} min", { n: planDay.workout.minutes })}`}</span>
              </Link>
              {canPlan && mode === "easy" ? (
                <ClearDayMode ownerId={ownerId} date={today} />
              ) : canPlan && !mode && hardDay && ready.score < 60 ? (
                <TakeItEasy ownerId={ownerId} date={today} />
              ) : null}
            </div>
          ) : null}
        </Block>
      ) : null}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {[
          { k: "sleep_minutes" as const, title: t("Sleep"), band: bands.sleep, color: "var(--blue)", unit: "", extra: [fresh.deep_sleep_minutes ? t("deep {d}", { d: hm(fresh.deep_sleep_minutes) }) : null, last?.day === today && last.nap_minutes ? t("+ nap {d}", { d: hm(last.nap_minutes) }) : null].filter(Boolean).join(" · ") || null, note: fresh.sleep_minutes == null ? null : fresh.sleep_minutes >= 420 ? t("7 h or more") : t("{m} min short of 7 h", { m: 420 - fresh.sleep_minutes }) },
          { k: "hrv_ms" as const, title: t("HRV"), band: bands.hrv, color: "var(--green)", unit: "ms", extra: null, note: null },
          { k: "resting_hr" as const, title: t("Resting HR"), band: bands.rhr, color: "var(--orange)", unit: "bpm", extra: null, note: null },
        ].map((c) => {
          const v = fresh[c.k];
          return (
            <Card key={c.k} className="space-y-1.5 !p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold">{c.title}</p>
                  <p className="font-display text-[26px] leading-tight tabular-nums">{fmt(c.k, v)}{c.unit && v != null ? <span className="ml-1 font-sans text-[12px] font-medium text-fg-muted">{c.unit}</span> : null}</p>
                  {c.note || c.extra ? <p className="text-[12px] text-fg-muted">{[c.extra, c.note].filter(Boolean).join(" · ")}</p> : null}
                </div>
                <dl className="shrink-0 space-y-0.5 text-right text-[12px] tabular-nums text-fg-muted">
                  <div><dt className="inline">{t("7-day avg")} </dt><dd className="inline font-semibold text-fg">{fmt(c.k, avg7[c.k])}</dd></div>
                  {c.band ? <div><dt className="inline">{t("usual")} </dt><dd className="inline">{fmt(c.k, c.band.low)}–{fmt(c.k, c.band.high)}</dd></div> : null}
                </dl>
              </div>
              <BandChart values={series(c.k)} band={c.band} color={c.color} height={44} label={t("{title}, last 30 days, with your usual range", { title: c.title })} />
              <div className="flex justify-between text-[11px] text-fg-muted"><span>{shortDate(days30[0])}</span><span>{shortDate(today)}</span></div>
            </Card>
          );
        })}
        <Card className="space-y-1.5 !p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold">{t("Steps")} {fresh.day === today ? <span className="font-normal text-fg-muted">· {t("today so far")}</span> : <span className="font-normal text-fg-muted">· {shortDate(fresh.day)}</span>}</p>
              <p className="font-display text-[26px] leading-tight tabular-nums">{fmt("steps", fresh.steps)}{stepTarget ? <span className="ml-1 font-sans text-[12px] font-medium text-fg-muted">/ {stepTarget.toLocaleString("en-IN")}</span> : null}</p>
            </div>
            <dl className="shrink-0 text-right text-[12px] tabular-nums text-fg-muted">
              <div><dt className="inline">{t("7-day avg")} </dt><dd className="inline font-semibold text-fg">{fmt("steps", avg7.steps)}</dd></div>
            </dl>
          </div>
          {stepTarget ? (
            <>
              <div className="h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full bg-[var(--cat-food)]" style={{ width: `${Math.min(100, Math.round(((fresh.steps ?? 0) / stepTarget) * 100))}%` }} /></div>
              <p className="text-[12px] text-fg-muted">{(fresh.steps ?? 0) >= stepTarget ? t("Step target reached") : plan ? t("{n} to go for your plan's target", { n: (stepTarget - (fresh.steps ?? 0)).toLocaleString("en-IN") }) : t("{n} to go for your target", { n: (stepTarget - (fresh.steps ?? 0)).toLocaleString("en-IN") })}</p>
            </>
          ) : (
            <>
              <BandChart values={series("steps")} band={null} color="var(--cat-food)" height={44} label={t("Steps, last 30 days")} />
              {isSelf ? <Link href="/targets#steps" className="text-[12px] font-medium text-accent">{t("Set a step target")} →</Link> : null}
            </>
          )}
        </Card>
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      {agoText ? (
        <p className="flex items-center gap-1.5 text-[12.5px] text-fg-muted">
          <span aria-hidden className={`size-2 rounded-full ${ago! < 36 ? "bg-green" : "bg-orange"}`} />
          {t("Updated {when}", { when: agoText })}
          {fromApps.length ? ` · ${t("from {apps}", { apps: fromApps.join(", ") })}` : ""}
          {last ? ` · ${t("newest day {day}", { day: shortDate(last.day) })}` : ""}
        </p>
      ) : null}
      {isSelf && ago !== null && ago >= 36 ? (
        <Notice tone="danger">
          {t("Nothing new from your band for over a day. Open Zepp so it syncs the band, then open the Daybeat app (it syncs when opened).")} <a href="#sync" className="font-semibold underline">{t("Sync options")}</a>
        </Notice>
      ) : null}
      {recovery}
      {!fresh && rows.length ? (
        <div className="grid grid-cols-3 gap-2.5">
          <StatTile label="Steps" hint="7-day average" value={avg("steps")?.toLocaleString("en-IN") ?? "–"} icon={<Footprints />} tint="var(--cat-food)" />
          <StatTile label="Sleep" hint="7-day average" value={sleepAvg ? `${Math.floor(sleepAvg / 60)}h ${sleepAvg % 60}m` : "–"} icon={<Moon />} tint="var(--cat-water)" />
          <StatTile label="Resting HR" hint="7-day average" value={avg("resting_hr") ?? "–"} icon={<HeartPulse />} tint="var(--danger)" />
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState title="No wearable data yet">Import your Zepp export below or set up an automatic sync.</EmptyState>
      ) : (
        <Section title="Last 30 days">
          <Card tone="blue">
            <ColumnChart title="Steps" data={days30.map((d) => ({ key: d, label: shortDate(d), value: byDay.get(d)?.steps ?? 0, tooltip: `${shortDate(d)}: ${byDay.get(d)?.steps?.toLocaleString("en-IN") ?? "no data"} steps${byDay.get(addDays(d, -30))?.steps ? ` (30 days before: ${byDay.get(addDays(d, -30))!.steps!.toLocaleString("en-IN")})` : ""}` }))} compare={prev30("steps")} compareLabel="Previous 30 days" best="max" markers={notes} height={120} />
          </Card>
          <Card>
            <ColumnChart title="Sleep (hours)" best="max" markers={notes} listMarkers={false} compare={prev30("sleep_minutes")?.map((v) => (v == null ? null : Math.round((v / 60) * 10) / 10))} compareLabel="Previous 30 days" data={days30.map((d) => ({ key: d, label: shortDate(d), value: Math.round(((byDay.get(d)?.sleep_minutes ?? 0) / 60) * 10) / 10, tooltip: `${shortDate(d)}: ${byDay.get(d)?.sleep_minutes ? `${Math.round((byDay.get(d)!.sleep_minutes! / 60) * 10) / 10} h` : "no data"}${byDay.get(d)?.deep_sleep_minutes ? ` (deep ${byDay.get(d)!.deep_sleep_minutes} min)` : ""}` }))} unit=" h" height={120} />
          </Card>
          {rows.some((r) => r.resting_hr) ? (
            <Card>
              <LineChart title="Resting heart rate" points={rows.filter((r) => r.resting_hr).map((r) => ({ date: r.day, value: r.resting_hr!, label: shortDate(r.day), tooltip: `${shortDate(r.day)}: ${r.resting_hr} bpm` }))} unit=" bpm" height={140} />
            </Card>
          ) : null}
        </Section>
      )}

      {isSelf ? (
        <Section title="Import & sync">
          <div id="sync" className="space-y-3 scroll-mt-20">
          <PhoneSyncCard status={sync} />
          <details className="group space-y-3" open={!syncHealthy || rows.length === 0}>
            <summary className="cursor-pointer list-none rounded-2xl bg-surface px-4 py-3 text-sm shadow-[0_0_0_1px_var(--border)] group-open:mb-3">
              <span className="font-semibold">{t("More ways to add data")}</span> <span className="text-fg-muted">· {t("Health Connect export, Google Drive, CSV, by hand, webhook")}</span>
            </summary>
            <div className="space-y-3">
          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-semibold"><span className="grid size-7 place-items-center rounded-lg bg-accent-soft text-accent" aria-hidden><RefreshCw className="size-4" /></span> Health Connect (Android)</h2>
            <HealthConnectSync origin={origin} status={(hc.data ?? null) as SyncStatus} tz={session.profile.timezone} />
          </Card>
          <Card className="space-y-2">
            <h2 className="font-semibold">Add a day by hand</h2>
            <ManualDayForm today={today} />
          </Card>
          <CsvImport />
          <Card className="space-y-3">
            <h2 className="font-semibold">Other automatic sync (webhook)</h2>
            <p className="text-sm text-fg-muted">
              For most people the Daybeat Android app above is the easiest way. This is for anything else: any automation that can read your data and send an HTTP request (for example Tasker on Android, or a Shortcuts automation from Apple Health on iPhone) can post daily totals to the address below once a day.</p>
            <TokenCreator origin={origin} />
            {(tokens.data ?? []).length ? (
              <ul className="divide-y divide-border text-sm">
                {(tokens.data as { id: string; label: string; created_at: string; last_used_at: string | null }[]).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span>{t.label} <span className="text-xs text-fg-muted">· created {new Date(t.created_at).toLocaleDateString("en-IN")}{t.last_used_at ? ` · last used ${new Date(t.last_used_at).toLocaleDateString("en-IN")}` : " · never used"}</span></span>
                    <ActionForm action={revokeIngestToken.bind(null, t.id)}><button className={buttonClass("ghost", "sm")}>Revoke</button></ActionForm>
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
            </div>
          </details>
          </div>
        </Section>
      ) : null}
    </div>
  );
}

/** Hours since a time (for "last synced 3 h ago"). */
const hoursSince = (iso: string) => (Date.now() - Date.parse(iso)) / 36e5;

type PhoneSync = { last_run_at: string | null; last_status: string | null; last_day: string | null; via: string | null; data_sources: string[] | null } | null;

/**
 * The recommended way: the Daybeat Android app reads Health Connect on the phone every few hours. Shows when it last
 * synced and which apps wrote the data (so a missing Zepp stands out), or how to set it up.
 */
async function PhoneSyncCard({ status }: { status: PhoneSync }) {
  const t = await getT(await getSession());
  const fromApp = status?.via === "app" && status.last_run_at;
  const hoursAgo = fromApp ? hoursSince(status!.last_run_at!) : null;
  const sources = status?.data_sources ?? [];
  return (
    <Card className="space-y-2">
      <h2 className="flex items-center gap-2 font-semibold"><span className="grid size-7 place-items-center rounded-lg bg-accent-soft text-accent" aria-hidden><Smartphone className="size-4" /></span> {t("Daybeat Android app (recommended)")}</h2>
      {fromApp ? (
        <>
          <p className="text-sm">
            {t("Last synced {when} from your phone", { when: hoursAgo! < 1 ? t("within the hour") : hoursAgo! < 48 ? t("{n} h ago", { n: Math.round(hoursAgo!) }) : t("{n} days ago", { n: Math.round(hoursAgo! / 24) }) })}
            {sources.length ? ` · ${t("data from {apps}", { apps: sources.join(", ") })}` : ""}
            {status!.last_day ? ` · ${t("newest day {day}", { day: status!.last_day })}` : ""}
          </p>
          {hoursAgo! > 36 ? <Notice tone="danger">{t("Nothing from the phone for over a day. Open the Daybeat app (it syncs when opened) and check Zepp has synced your band.")}</Notice> : null}
          {sources.length && !sources.includes("Zepp") ? <Notice tone="danger">{t("No data from Zepp yet. In Zepp, go to Profile, then Add accounts, then Health Connect, and allow everything.")}</Notice> : null}
        </>
      ) : (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-fg-muted">
          <li>{t("In Zepp, go to Profile, then Add accounts, then Health Connect, and allow everything.")}</li>
          <li>{t("Install the Daybeat Android app and pair it (Settings, then Phone alarms & widgets).")}</li>
          <li>{t("In the app, tap Connect Health Connect. It reads your steps, sleep and heart data every few hours, with no exports or scripts.")}</li>
        </ol>
      )}
    </Card>
  );
}
