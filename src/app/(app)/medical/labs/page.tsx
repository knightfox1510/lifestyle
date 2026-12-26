import Link from "next/link";
import { todayIn } from "@/lib/dates";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { Badge, Card, EmptyState, buttonClass, cx } from "@/components/ui";
import { LineChart } from "@/components/charts";
import { formatDate } from "@/modules/medical/meta";
import { byMarker, refLabel, valueLabel, retestsDue } from "@/modules/medical/labs";
import type { LabFlag, LabResult } from "@/lib/types";
import { AddLabForm } from "./add-lab-form";
import { setLabIncludeInAi } from "../actions";
import { LabRowActions } from "./lab-row-actions";
import { ActionForm } from "@/components/action-form";
import { BloodReport } from "@/components/medical/blood-report";
import { PlannedSection } from "./planned-section";
import { familyAlerts } from "@/components/family-alert/load";
import { PlanTestButton } from "./planned-tests";
import type { PlannedTest } from "@/modules/medical/planned";
import { addDays } from "@/lib/dates";

export const metadata = { title: "Blood work & lab results" };

const FLAG_TONE: Record<LabFlag, "danger" | "warn" | "accent" | "neutral"> = { low: "warn", high: "danger", abnormal: "danger", normal: "accent" };

export default async function LabsPage({ searchParams }: PageProps<"/medical/labs">) {
  const session = await getSession();
  const t = await getT(session);
  const ownerId = session.subject.user_id;
  const canWrite = session.accessTo("medical_records", ownerId) === "write";
  const isOwner = ownerId === session.userId;
  const { marker: markerParam } = await searchParams;
  const { data } = await session.supabase
    .from("lab_results")
    .select("*")
    .eq("owner_id", ownerId)
    .order("test_date", { ascending: false })
    .limit(2000);
  const results = (data ?? []) as LabResult[];
  // The figure in the blood report follows the person's sex from their medical profile (female when not set).
  const { data: mp } = await session.supabase.from("medical_profiles").select("sex").eq("owner_id", ownerId).maybeSingle();
  const figure = mp?.sex === "male" ? "male" : "female";
  const groups = byMarker(results);
  const selected = typeof markerParam === "string" ? groups.find((g) => g[0].marker.toLowerCase() === markerParam.toLowerCase()) : undefined;
  const outOfRange = groups.filter((g) => g[0].flag && g[0].flag !== "normal");
  const today = todayIn(session.profile.timezone);
  const retests = retestsDue(results, today);
  const { data: plannedRows } = await session.supabase.from("planned_tests").select("*").eq("owner_id", ownerId).order("due_on").limit(200);
  const planned = (plannedRows ?? []) as PlannedTest[];
  const panels = [...new Set(groups.map((g) => g[0].panel ?? "Other"))];

  if (selected) {
    const latest = selected[0];
    const numeric = selected.filter((r) => r.value !== null);
    return (
      <div className="space-y-4">
        <Link href="/medical/labs" className="text-sm text-fg-muted hover:text-fg">← {t("All results")}</Link>
        <Card>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">{latest.marker}</h2>
            <span className="text-sm text-fg-muted">{latest.panel}</span>
          </div>
          {numeric.length >= 1 ? (
            <LineChart
              title={`${latest.marker}${latest.unit ? ` (${latest.unit})` : ""}`}
              subtitle={numeric.length === 1 ? t("1 result") : t("{n} results", { n: numeric.length })}
              points={numeric.map((r) => ({ date: r.test_date, value: Number(r.value), label: formatDate(r.test_date), tooltip: `${formatDate(r.test_date)}: ${valueLabel(r)}${r.flag ? ` (${r.flag})` : ""}` }))}
              band={latest.ref_low !== null || latest.ref_high !== null ? { low: latest.ref_low, high: latest.ref_high } : undefined}
            />
          ) : null}
        </Card>
        <Card>
          <ul className="divide-y divide-border text-sm">
            {selected.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {formatDate(r.test_date)} · <strong>{valueLabel(r)}</strong>{" "}
                  {r.flag ? <Badge tone={FLAG_TONE[r.flag]}>{t(r.flag)}</Badge> : null}{" "}
                  {refLabel(r) ? <span className="text-xs text-fg-muted">{t("ref {range}", { range: refLabel(r) })}</span> : null}
                  {!r.include_in_ai ? <> <Badge>{t("hidden from AI")}</Badge></> : null}
                </span>
                <span className="flex flex-wrap items-center justify-end gap-1">
                  {r.document_id ? <Link href={`/medical/documents#${r.document_id}`} className={buttonClass("ghost", "sm")}>{t("Report")}</Link> : null}
                  {canWrite ? (
                    <LabRowActions result={r} ownerId={ownerId} canDelete={isOwner || r.created_by === session.userId}>
                      <ActionForm action={setLabIncludeInAi.bind(null, r.id, ownerId, !r.include_in_ai)}>
                        <button>{r.include_in_ai ? t("Hide from AI") : t("Use in AI")}</button>
                      </ActionForm>
                    </LabRowActions>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  return (
    <div data-wide className="space-y-4">
      <PlannedSection tests={planned} ownerId={ownerId} today={today} canWrite={canWrite} userId={session.userId} t={t} fam={await familyAlerts(session, ownerId, "test")} />
      <BloodReport results={results} retests={retests} figure={figure} t={t} />
      <p className="text-sm text-fg-muted">
        {t("Upload blood work or other reports under")} <Link href="/medical/documents" className="text-accent underline">{t("Papers & reports")}</Link>{" "}
        {t("and use “Read with AI” to pull every value in, or add results by hand.")}
      </p>
      {retests.length ? (
        <section className="space-y-2 rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
          <h2 className="font-semibold">🔁 {t("Re-checks to plan")}</h2>
          <ul className="divide-y divide-border text-sm">
            {retests.map((r) => (
              <li key={r.marker} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <Link href={`/medical/labs?marker=${encodeURIComponent(r.marker)}`} className="font-medium hover:underline">{r.marker}</Link>
                  <span className="block text-xs text-fg-muted">{t("{value} ({flag}) on {date} · usually re-checked after {interval}", { value: r.value, flag: t(r.flag), date: formatDate(r.lastDate), interval: t(r.interval) })}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Badge tone={r.status === "due" ? "danger" : r.status === "soon" ? "warn" : "neutral"}>{r.status === "due" ? t("Due since {date}", { date: formatDate(r.due) }) : t("Due {date}", { date: formatDate(r.due) })}</Badge>
                  {canWrite && !planned.some((p) => p.title.toLowerCase().includes(r.marker.toLowerCase())) ? <PlanTestButton ownerId={ownerId} today={today} small preset={{ title: r.marker, kind: "blood", due_on: r.due < today ? addDays(today, 7) : r.due }} /> : null}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-fg-muted">{t("General timing; follow your doctor's plan if it's different. It clears when a newer result is added.")}</p>
        </section>
      ) : null}

      {canWrite ? <AddLabForm ownerId={ownerId} /> : null}

      {groups.length === 0 ? (
        <EmptyState title={t("No lab results yet")}>{t("HbA1c, Vitamin D, B12, thyroid, lipids, iron… each marker gets its own trend.")}</EmptyState>
      ) : (
        <>
          {outOfRange.length ? (
            <Card className="border-danger/40">
              <h2 className="mb-2 text-sm font-semibold">{t("Outside the reference range (latest result)")}</h2>
              <ul className="flex flex-wrap gap-2">
                {outOfRange.map((g) => (
                  <li key={g[0].id}>
                    <Link href={`/medical/labs?marker=${encodeURIComponent(g[0].marker)}`} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm hover:bg-surface-2">
                      {g[0].flag === "low" ? "↓" : "↑"} {g[0].marker} <strong>{valueLabel(g[0])}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {panels.map((panel) => (
            <Card key={panel} className="overflow-x-auto">
              <h2 className="mb-2 text-sm font-semibold">{t(panel)}</h2>
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-xs text-fg-muted">
                  <tr>
                    <th className="text-left font-medium">{t("Test")}</th>
                    <th className="text-right font-medium">{t("Latest")}</th>
                    <th className="text-right font-medium">{t("Previous")}</th>
                    <th className="text-right font-medium">{t("Reference")}</th>
                  </tr>
                </thead>
                <tbody>
                  {groups
                    .filter((g) => (g[0].panel ?? "Other") === panel)
                    .map((g) => {
                      const [latest, prev] = g;
                      const delta = latest.value !== null && prev?.value != null ? Number(latest.value) - Number(prev.value) : null;
                      return (
                        <tr key={latest.id} className="border-t border-border">
                          <td className="py-2">
                            <Link href={`/medical/labs?marker=${encodeURIComponent(latest.marker)}`} className="hover:underline">{latest.marker}</Link>
                            <span className="block text-xs text-fg-muted">{formatDate(latest.test_date)} · {g.length === 1 ? t("1 result") : t("{n} results", { n: g.length })}</span>
                          </td>
                          <td className={cx("text-right tabular-nums", latest.flag && latest.flag !== "normal" && "font-semibold text-danger")}>
                            {valueLabel(latest)} {latest.flag && latest.flag !== "normal" ? <span className="text-xs">({t(latest.flag)})</span> : null}
                          </td>
                          <td className="text-right tabular-nums text-fg-muted">
                            {prev ? valueLabel(prev) : "–"}
                            {delta !== null && delta !== 0 ? <span className="ml-1 text-xs">{delta > 0 ? "▲" : "▼"}</span> : null}
                          </td>
                          <td className="text-right text-xs text-fg-muted">{refLabel(latest)}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
