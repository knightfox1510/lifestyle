import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, X } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { Badge, Card, buttonClass } from "@/components/ui";
import { EditRecord } from "@/components/edit-record";
import { JarSvg } from "@/components/jars/jar";
import { JarCelebrate } from "@/components/jars/jar-celebrate";
import { balance, formatMoney, jarPct } from "@/modules/jars/logic";
import type { Jar, JarEntry } from "@/lib/types";
import { deleteEntry, deleteJar, setJarArchived, updateJar } from "../actions";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Jar" };

export default async function JarPage({ params }: PageProps<"/jars/[id]">) {
  const { id } = await params;
  const session = await getSession();
  const t = await getT(session);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const { data: j } = await session.supabase.from("jars").select("*").eq("id", id).maybeSingle();
  if (!j) notFound();
  const jar = { ...(j as Jar), target: Number((j as Jar).target) };
  const { data: es } = await session.supabase.from("jar_entries").select("*").eq("jar_id", id).order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(200);
  const entries = ((es ?? []) as JarEntry[]).map((e) => ({ ...e, amount: Number(e.amount) }));
  const canWrite = jar.scope === "household" || session.accessTo("jars", jar.owner_id) === "write";
  const isOwner = jar.owner_id === session.userId;
  const saved = balance(entries);
  const pct = jarPct(saved, jar.target);
  const money = (n: number) => formatMoney(n, jar.currency, locale);
  const fmt = (d: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const who = (uid: string | null) => session.members.find((m) => m.user_id === uid)?.display_name;

  return (
    <div className="space-y-5">
      <Link href="/jars" className="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[13px] text-fg-muted hover:bg-surface-2"><ChevronLeft className="size-4" aria-hidden />{t("All jars")}</Link>
      <JarCelebrate id={jar.id} name={jar.name} full={pct >= 100} />
      <Card className="flex items-center gap-4">
        <JarSvg uid={jar.id} pct={pct} label={t("{name} is {pct}% full", { name: jar.name, pct })} />
        <div className="min-w-0 space-y-1">
          <h1 className="truncate text-[24px] font-display tracking-[-0.02em]">{jar.emoji ? `${jar.emoji} ` : ""}{jar.name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {jar.scope === "household" ? <Badge tone="accent">{t("Shared")}</Badge> : null}
            {jar.archived_at ? <Badge>{t("Put away")}</Badge> : null}
          </div>
          <p className="text-[26px] font-display tabular">{money(saved)}</p>
          <p className="text-[13px] text-fg-muted tabular">{t("of {target} · {pct}%", { target: money(jar.target), pct })}{jar.target_date ? ` · ${fmt(jar.target_date)}` : ""}</p>
        </div>
      </Card>

      {canWrite ? (
        <div className="flex flex-wrap items-center gap-2">
          <EditRecord
            iconOnly={false}
            label={t("Edit jar")}
            fields={[
              { name: "name", label: t("Name"), type: "text", maxLength: 80, required: true },
              { name: "emoji", label: t("Emoji"), type: "text", maxLength: 8 },
              { name: "target", label: t("Target amount"), type: "number", min: 1, step: "any" },
              { name: "target_date", label: t("Fill it by"), type: "date" },
              { name: "remind_day", label: t("Remind me on day of the month (1 to 28)"), type: "number", min: 1, step: 1 },
              { name: "remind_amount", label: t("Suggested top-up"), type: "number", min: 1, step: "any" },
            ]}
            values={{ name: jar.name, emoji: jar.emoji, target: jar.target, target_date: jar.target_date, remind_day: jar.remind_day, remind_amount: jar.remind_amount }}
            onSave={updateJar.bind(null, jar.id)}
          />
          <ActionForm action={setJarArchived.bind(null, jar.id, !jar.archived_at)}>
            <button className={buttonClass("secondary", "sm")}>{jar.archived_at ? t("Bring back") : t("Put away")}</button>
          </ActionForm>
          {isOwner ? (
            <form action={deleteJar.bind(null, jar.id)}>
              <button className={buttonClass("danger", "sm")}>{t("Delete jar")}</button>
            </form>
          ) : null}
        </div>
      ) : null}

      <Card className="space-y-2">
        <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("History")}</h2>
        {entries.length === 0 ? (
          <p className="text-[14px] text-fg-muted">{t("Nothing in this jar yet.")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5 text-[14px]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{e.note || (e.amount > 0 ? t("Put in") : t("Took out"))}</span>
                  <span className="block text-[12px] text-fg-muted">{fmt(e.entry_date)}{who(e.created_by) ? ` · ${who(e.created_by)}` : ""}</span>
                </span>
                <span className={`shrink-0 font-medium tabular ${e.amount < 0 ? "text-danger" : ""}`}>{e.amount > 0 ? "+" : "−"}{money(Math.abs(e.amount))}</span>
                {canWrite ? (
                  <ActionForm action={deleteEntry.bind(null, e.id)}>
                    <button aria-label={t("Remove this entry")} className="pressable grid size-8 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><X className="size-4" aria-hidden /></button>
                  </ActionForm>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
