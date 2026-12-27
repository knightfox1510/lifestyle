import { getSession } from "@/lib/session";
import { ScreenHero } from "@/components/blocks";
import { HubGrid, HubList } from "@/components/hub";
import { MODULES } from "@/modules/registry";
import { getT } from "@/lib/i18n/server";
import { hubStatuses } from "@/lib/hub-status";
import { HealthScoreCard } from "@/components/health-score";
import { BodyTodayCard } from "@/components/body-today";
import { loadBodyToday } from "@/lib/body-today";
import Link from "next/link";
import { loadPatternDays } from "@/lib/patterns-data";
import { findPatterns } from "@/modules/patterns";
import { loadDays, waterSettings } from "@/lib/today";
import { waterAccess } from "@/lib/water";
import { todayIn } from "@/lib/dates";
import { ClipboardList, FileText, FlaskConical, ShieldCheck, Target, Sunrise } from "lucide-react";

export const metadata = { title: "Health" };

export default async function HealthHub() {
  const session = await getSession();
  const t = await getT(session);
  const subject = session.subject.user_id;
  const can = (m: string) => session.isShown(m) && session.accessTo(m, subject) !== "none";
  const tz = session.profile.timezone;
  const isSelf = subject === session.userId;
  const [status, water] = await Promise.all([hubStatuses(session, t), waterSettings(session.supabase, subject)]);
  const waterAcc = isSelf ? "write" : waterAccess(session, subject);
  const [days, patternDays] = await Promise.all([loadDays(session.supabase, subject, {
    tz,
    today: todayIn(tz),
    days: 14,
    enabled: { medicines: can("medicines"), food: can("food_diary"), checkin: can("checkin"), supplements: can("supplements"), water: waterAcc !== "none" },
    waterTarget: water.target,
    supplementTimes: session.profile.supplement_times,
  }), loadPatternDays(session, subject)]);
  const patterns = findPatterns(patternDays).found;
  // The pages people open most, one tap from the Health tab; and the body's day on top.
  const jumps = [
    { href: "/body", label: t("Body"), m: "body_recomp" },
    { href: "/wearables", label: t("Steps & sleep"), m: "wearables" },
    { href: "/fitness", label: t("Workouts"), m: "fitness" },
    { href: "/targets", label: t("Targets"), m: "body_recomp" },
    { href: "/medicines", label: t("Medicines"), m: "medicines" },
    { href: "/supplements", label: t("Supplements"), m: "supplements" },
  ].filter((j) => can(j.m));
  const body = await loadBodyToday(session, subject);
  const tile = (keys: string[]) =>
    keys
      .map((k) => MODULES.find((m) => m.key === k))
      .filter((m): m is NonNullable<typeof m> => Boolean(m?.href && session.isShown(m.key)))
      .map((m) => ({ href: m.href!, iconKey: m.key, name: t(m.name), status: status[m.key]?.text ?? null, alert: status[m.key]?.alert, count: status[m.key]?.count }));
  // Related features sit together; anything new in the Health group lands in "More".
  const sections: [string, string[]][] = [
    ["Every day", ["medicines", "supplements", "checkin", "habits"]],
    ["Bladder & pelvic health", ["bladder_diary", "pelvic_floor", "cycle"]],
    ["Body & activity", ["body_recomp", "fitness", "wearables"]],
    ["Records", ["medical_records"]],
  ];
  const placed = new Set(sections.flatMap(([, k]) => k));
  const more = MODULES.filter((m) => m.group === "Health" && !placed.has(m.key)).map((m) => m.key);
  const tools = [
    // Your targets (weight goal, calories and protein, workouts, water) and routines live with health on phones too.
    { href: "/targets", name: t("My targets"), hint: t("Weight goal, calories and protein, workouts a week, water"), icon: <Target />, tint: "var(--accent)" },
    ...(session.isShown("habits") ? [{ href: "/routines", name: t("Routines"), hint: t("Morning and evening checklists in one go"), icon: <Sunrise />, tint: "var(--sun)" }] : []),
    ...(session.isShown("medical_records") ? [{ href: "/medical/visit", name: t("Doctor visit summary"), hint: t("One page to show or send your doctor"), icon: <FileText />, tint: "var(--accent)" }] : []),
    ...(session.isShown("medicines") ? [{ href: "/medicines/checks", name: t("Safety checks"), hint: t("Interactions, duplicates and timing"), icon: <ShieldCheck />, tint: "var(--cat-meds)" }] : []),
    ...(session.isShown("medical_records") ? [{ href: "/medical/labs", name: t("Blood work & labs"), hint: t("Results and trends"), icon: <FlaskConical />, tint: "var(--danger)" }] : []),
    ...(session.isShown("bladder_diary") ? [{ href: "/bladder/report", name: t("Bladder diary report"), hint: t("For your doctor or physio"), icon: <ClipboardList />, tint: "var(--cat-water)" }] : []),
  ];
  return (
    <div className="space-y-6">
      <ScreenHero title={t("Health")} subtitle={t("Medicines, records and daily health tracking.")} compact />
      {jumps.length ? (
        <nav aria-label={t("Go to")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {jumps.map((j) => (
            <Link key={j.href} href={j.href} className="pressable shrink-0 rounded-full bg-surface px-3.5 py-2 text-[13px] font-medium shadow-[0_0_0_1px_var(--border)]">{j.label}</Link>
          ))}
        </nav>
      ) : null}
      {body ? <BodyTodayCard b={body} t={t} title={isSelf ? undefined : t("Their body today")} /> : null}
      <HealthScoreCard statuses={days.statuses} t={t} />
      <Link href="/health/patterns" className="pressable block rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
        <p className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Patterns")}</p>
        {patterns.length ? (
          <>
            <p className="mt-1 text-[15px] leading-snug">{patterns[0].text}</p>
            <p className="mt-1 text-[13px] text-accent">{patterns.length > 1 ? t("{n} more patterns →", { n: patterns.length - 1 }) : t("See how it's worked out →")}</p>
          </>
        ) : (
          <p className="mt-1 text-[14px] text-fg-muted">{t("What affects what in your days: shows up as you keep logging →")}</p>
        )}
      </Link>
      {sections.map(([title, keys]) => (
        <HubGrid key={title} title={t(title)} items={tile(keys)} />
      ))}
      <HubGrid title={t("More")} items={tile(more)} />
      {tools.length ? <HubList title={t("Targets, routines & reports")} items={tools} /> : null}
    </div>
  );
}
