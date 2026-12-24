import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadJars } from "@/lib/jars";
import { loadGoals } from "@/lib/goals";
import { Card, EmptyState } from "@/components/ui";
import { Block } from "@/components/blocks";
import { JarSvg } from "@/components/jars/jar";
import { AddJarForm, QuickAdd } from "@/components/jars/jar-actions";
import { balance, formatMoney, jarPace, jarPct } from "@/modules/jars/logic";

export const metadata = { title: "Jars" };

export default async function JarsPage() {
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const isSelf = session.subject.user_id === session.userId;
  const [all, goals] = await Promise.all([loadJars(session), loadGoals(session)]);
  const live = all.filter((j) => !j.jar.archived_at);
  const archived = all.filter((j) => j.jar.archived_at);
  const fmtDate = (d: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

  return (
    <div className="space-y-5">
      {live.length === 0 ? (
        <EmptyState title={t("Fill your first jar")}>{t("Pick something to save for, set a target, and put money in as you set it aside. Daybeat works out when it will fill.")}</EmptyState>
      ) : (
        <>
          {live.slice(0, 1).map(({ jar, entries, canWrite }) => {
            const saved = balance(entries);
            const pct = jarPct(saved, jar.target);
            const pace = jarPace({ entries, target: jar.target, targetDate: jar.target_date, today });
            const money = (n: number) => formatMoney(n, jar.currency, locale);
            return (
              <div key={jar.id} className="space-y-2.5">
                <Link href={`/jars/${jar.id}`} className="pressable card-lift block">
                  <Block tone="yellow" className="flex items-center gap-4" style={{ "--surface": "#fff6dc", "--fg": "#14120f", "--sun": "#f6c453" } as React.CSSProperties}>
                    <JarSvg uid={jar.id} pct={pct} color="var(--orange)" label={t("{name} is {pct}% full", { name: jar.name, pct })} />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-[12px] font-bold uppercase tracking-[0.04em]">
                        <span className="truncate">{jar.emoji ? `${jar.emoji} ` : ""}{jar.name}</span>
                        {jar.scope === "household" ? <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] text-cream">{t("Shared")}</span> : null}
                      </p>
                      <p className="font-display mt-1 text-[34px] leading-none tabular-nums">{money(saved)}</p>
                      <p className="mt-1 text-[13px] tabular opacity-80">{t("of {target} · {pct}%", { target: money(jar.target), pct })}</p>
                      <p className="mt-2 text-[13px] font-bold">
                        {pace.state === "funded"
                          ? t("Funded 🎉")
                          : pace.state === "no-data"
                            ? pace.needPerMonth ? t("Put in about {amount} a month to finish by {date}", { amount: money(pace.needPerMonth), date: fmtDate(jar.target_date!) }) : t("Put something in and Daybeat works out when it fills.")
                            : `${t("At this pace: {date}", { date: fmtDate(pace.eta) })}${pace.state === "behind" && pace.needPerMonth ? ` · ${t("needs about {amount} a month", { amount: money(pace.needPerMonth) })}` : ""}`}
                      </p>
                    </div>
                  </Block>
                </Link>
                {canWrite && isSelf ? <QuickAdd jarId={jar.id} currency={jar.currency} locale={locale} funded={pace.state === "funded"} /> : null}
              </div>
            );
          })}
          {live.length > 1 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {live.slice(1).map(({ jar, entries }, k) => {
                const pct = jarPct(balance(entries), jar.target);
                const tone = (["orange", "blue", "green", "lilac"] as const)[k % 4];
                return (
                  <Link key={jar.id} href={`/jars/${jar.id}`} className="pressable card-lift block">
                    <Block tone={tone} className="min-h-[112px]" style={{ animation: `rise-in .45s ${k * 60}ms cubic-bezier(.2,.8,.2,1) both` }}>
                      <p className="truncate text-[12px] font-bold">{jar.emoji ? `${jar.emoji} ` : ""}{jar.name}</p>
                      <p className="font-display mt-2 text-[32px] leading-none tabular-nums">{pct}%</p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/40" aria-hidden><div className="h-full rounded-full bg-current" style={{ width: `${pct}%` }} /></div>
                      <p className="mt-1.5 truncate text-[12px] tabular opacity-85">{formatMoney(balance(entries), jar.currency, locale)}</p>
                    </Block>
                  </Link>
                );
              })}
            </div>
          ) : null}
        </>
      )}

      {isSelf ? <AddJarForm canShare={session.members.length > 1} goals={goals.filter((g) => g.canWrite && g.goal.status !== "done").map((g) => ({ id: g.goal.id, title: g.goal.title }))} /> : null}

      {archived.length ? (
        <Card className="space-y-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Put away")}</h2>
          <ul className="divide-y divide-border">
            {archived.map(({ jar, entries }) => (
              <li key={jar.id}>
                <Link href={`/jars/${jar.id}`} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="truncate">{jar.emoji ? `${jar.emoji} ` : ""}{jar.name}</span>
                  <span className="shrink-0 text-fg-muted tabular">{formatMoney(balance(entries), jar.currency, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <p className="text-[12px] text-fg-muted">{t("Amounts are entered by you. Daybeat never connects to a bank.")}</p>
    </div>
  );
}
