import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadJars } from "@/lib/jars";
import { loadGoals } from "@/lib/goals";
import { Badge, Card, EmptyState } from "@/components/ui";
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
        <EmptyState title={t("Fill your first jar")}>{t("Pick something to save for, set a target, and put money in as you set it aside. Hearth works out when it will fill.")}</EmptyState>
      ) : (
        live.map(({ jar, entries, canWrite }) => {
          const saved = balance(entries);
          const pct = jarPct(saved, jar.target);
          const pace = jarPace({ entries, target: jar.target, targetDate: jar.target_date, today });
          const money = (n: number) => formatMoney(n, jar.currency, locale);
          return (
            <Card tone="yellow" key={jar.id} className="space-y-3">
              <div className="flex items-center gap-4">
                <JarSvg uid={jar.id} pct={pct} label={t("{name} is {pct}% full", { name: jar.name, pct })} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 text-[12px] font-medium uppercase tracking-[0.06em] text-fg-muted">
                    <span className="truncate">{jar.emoji ? `${jar.emoji} ` : ""}{jar.name}</span>
                    {jar.scope === "household" ? <Badge tone="accent">{t("Shared")}</Badge> : null}
                  </p>
                  <p className="text-[26px] font-display leading-tight tracking-[-0.02em] tabular">{money(saved)}</p>
                  <p className="text-[13px] text-fg-muted tabular">{t("of {target} · {pct}%", { target: money(jar.target), pct })}</p>
                  <p className="pt-1 text-[13px] font-medium">
                    {pace.state === "funded" ? (
                      <span className="text-accent">{t("Funded 🎉")}</span>
                    ) : pace.state === "no-data" ? (
                      <span className="text-fg-muted">{pace.needPerMonth ? t("Put in about {amount} a month to finish by {date}", { amount: money(pace.needPerMonth), date: fmtDate(jar.target_date!) }) : t("Put something in and Hearth works out when it fills.")}</span>
                    ) : (
                      <span className={pace.state === "behind" ? "text-danger" : "text-accent"}>
                        {t("At this pace: {date}", { date: fmtDate(pace.eta) })}
                        {pace.state === "behind" && pace.needPerMonth ? ` · ${t("needs about {amount} a month", { amount: money(pace.needPerMonth) })}` : ""}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              {canWrite && isSelf ? <QuickAdd jarId={jar.id} currency={jar.currency} locale={locale} funded={pace.state === "funded"} /> : null}
              <Link href={`/jars/${jar.id}`} className="inline-block text-[13px] text-fg-muted hover:text-fg">{t("History and settings")}</Link>
            </Card>
          );
        })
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
      <p className="text-[12px] text-fg-muted">{t("Amounts are entered by you. Hearth never connects to a bank.")}</p>
    </div>
  );
}
