import Link from "next/link";
import { getSession } from "@/lib/session";
import { addDays, shortDate, shortDay } from "@/lib/dates";
import { Card, EmptyState, Notice, buttonClass } from "@/components/ui";
import { ColumnChart } from "@/components/charts";
import { MicroPanel } from "@/components/micro-panel";
import { weekNutrition } from "@/lib/nutrition/week";
import { supplementNutrientsByDay } from "@/lib/supplement-nutrients";
import { supplementTotals } from "@/modules/nutrition/supplements";
import { NUTRIENT_META, formatNutrient } from "@/modules/nutrition/nutrients";
import { ReportTips } from "./tips";

export const metadata = { title: "Weekly nutrition report" };

export default async function NutritionReportPage({ searchParams }: PageProps<"/food/report">) {
  const session = await getSession();
  const { week } = await searchParams;
  const r = await weekNutrition(session, session.subject.user_id, typeof week === "string" ? week : undefined);
  const suppByDay = await supplementNutrientsByDay(session, session.subject.user_id, r.days[0], r.days[r.days.length - 1]);
  const suppWeek = supplementTotals(Object.values(suppByDay).map((n) => ({ nutrients: n as Record<string, unknown> })));
  // Vitamins and minerals only mean something when enough of the food carried that detail.
  const microPct = r.coverage.total ? Math.round((r.coverage.withData / r.coverage.total) * 100) : 0;
  // A week far above the calorie goal is usually one mistyped entry (500 g for 50 g): point at the biggest ones.
  const kcalGoal = r.goals?.calories ?? null;
  const tooHigh = (r.avg.calories ?? 0) > (kcalGoal ? kcalGoal * 2 : 4500);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/food/report?week=${addDays(r.monday, -7)}`} className={buttonClass("ghost", "sm")}>← Previous</Link>
        <p className="font-semibold">Week of {shortDate(r.monday)}</p>
        <Link href={`/food/report?week=${addDays(r.monday, 7)}`} className={buttonClass("ghost", "sm")}>Next →</Link>
      </div>

      {!r.logged ? (
        <EmptyState title="No food logged this week" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(["calories", "protein_g", "carbs_g", "fat_g"] as const).map((k) => {
              const goal = r.goals?.[k];
              return (
                <Card key={k} className="!p-3.5">
                  <p className="text-xs text-fg-muted">{NUTRIENT_META[k].label} / {r.logged < 7 ? "logged day" : "day"}</p>
                  <p className="text-2xl font-display tabular-nums">{formatNutrient(k, r.avg[k])}</p>
                  {goal ? <p className="text-xs text-fg-muted">goal {goal} {NUTRIENT_META[k].unit}</p> : null}
                </Card>
              );
            })}
          </div>

          {r.logged < 7 ? <p className="-mt-2 px-1 text-[12px] text-fg-muted">Averages over the {r.logged} day{r.logged === 1 ? "" : "s"} you logged; days with nothing logged aren&apos;t counted as zero.</p> : null}
          {tooHigh ? (
            <Notice tone="danger">
              That&apos;s far above {kcalGoal ? `your ${kcalGoal.toLocaleString("en-IN")} kcal goal` : "what most people eat"}. Usually one entry has the wrong amount. Biggest this week: {r.top.calories.slice(0, 3).map((x) => `${x.name} (${Math.round(x.n.calories ?? 0).toLocaleString("en-IN")} kcal${x.times > 1 ? ` over ${x.times} times` : ""})`).join(", ")}. Tap one in the diary to fix it.
            </Notice>
          ) : null}
          <Card>
            <ColumnChart
              title="Calories by day"
              subtitle={`${r.logged} of 7 days logged`}
              data={r.byDay.map((d) => ({ key: d.date, label: shortDay(d.date), value: Math.round(d.n.calories ?? 0), tooltip: `${shortDate(d.date)}: ${Math.round(d.n.calories ?? 0)} kcal, ${Math.round(d.n.protein_g ?? 0)} g protein` }))}
              unit=" kcal"
              height={130}
            />
          </Card>

          <ReportTips week={r.monday} />
          {session.isShown("body_recomp") && session.accessTo("body_recomp", session.subject.user_id) !== "none" ? (
            <Link href="/body/coach" className="block rounded-2xl bg-accent-soft px-4 py-3 text-sm hover:opacity-90">
              ✨ <strong>AI coach:</strong> a fat-loss or weight plan that also looks at your weight trend, sleep, wearables, workouts, medicines and blood tests →
            </Link>
          ) : null}

          {microPct >= 20 ? (
            <Card>
              <h2 className="mb-2 text-sm font-semibold">Vitamins & minerals</h2>
              <MicroPanel totals={r.total} targets={r.targets} labLinks={r.labLinks} coverage={r.coverage} days={Math.max(1, r.logged)} supplements={suppWeek} />
            </Card>
          ) : (
            <details className="group rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
              <summary className="cursor-pointer list-none text-sm">
                <span className="font-semibold">Vitamins & minerals</span>{" "}
                <span className="text-fg-muted">· not enough detail yet ({microPct}% of this week&apos;s items). Log with the nutrient calculator, saved recipes or a scanned label to see them.</span>
              </summary>
              <div className="mt-3"><MicroPanel totals={r.total} targets={r.targets} labLinks={r.labLinks} coverage={r.coverage} days={Math.max(1, r.logged)} supplements={suppWeek} /></div>
            </details>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="mb-2 text-sm font-semibold">Biggest calorie sources</h2>
              <ol className="space-y-1 text-sm">
                {r.top.calories.map((x) => (
                  <li key={x.name} className="flex justify-between gap-2"><span className="truncate">{x.name} <span className="text-xs text-fg-muted">×{x.times}</span></span><span className="tabular-nums text-fg-muted">{Math.round(x.n.calories ?? 0)} kcal</span></li>
                ))}
              </ol>
            </Card>
            <Card>
              <h2 className="mb-2 text-sm font-semibold">Top protein sources</h2>
              <ol className="space-y-1 text-sm">
                {r.top.protein_g.map((x) => (
                  <li key={x.name} className="flex justify-between gap-2"><span className="truncate">{x.name}</span><span className="tabular-nums text-fg-muted">{Math.round(x.n.protein_g ?? 0)} g</span></li>
                ))}
              </ol>
              {r.top.sodium_mg.length ? <p className="mt-2 text-xs text-fg-muted">Most sodium: {r.top.sodium_mg.map((x) => x.name).join(", ")}</p> : null}
            </Card>
          </div>

          <Card className="text-sm">
            {r.irritantDays ? <p>🚽 {r.irritantDays} day{r.irritantDays === 1 ? "" : "s"} with 2+ bladder irritants (see Bladder → Trends for the link with leaks).</p> : <p>No days with several bladder irritants.</p>}
            {r.restaurantItems ? <p>🍔 {r.restaurantItems} restaurant item{r.restaurantItems === 1 ? "" : "s"} this week.</p> : null}
          </Card>
        </>
      )}
    </div>
  );
}
