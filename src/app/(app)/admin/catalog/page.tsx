import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUCKETS, buildKeysAvailable, defaultBuildKey, isBuildKey } from "@/lib/ai/catalog-build";
import { Card, cx } from "@/components/ui";
import { ScreenHero, StatChips } from "@/components/blocks";
import { AdminNav } from "../admin-nav";
import { BuildButton, LibraryImport, ReviewRow } from "./controls";
import { LIBRARY_SOURCES, type LibrarySource } from "@/modules/nutrition/library";

export const metadata = { title: "Food list" };
export const maxDuration = 300;

type Row = { id: string; key: string; name: string; category: string; brand: string | null; serving_label: string | null; serving_g: number | null; per100: { calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number } | null; status: string; checks: { reasons?: string[]; method?: string; direct?: { calories?: number }; second?: { calories?: number } | null; bucket?: string } | null };

/** Daybeat's own food list: build it once with AI, cross-checked; review what didn't pass. */
export default async function CatalogPage({ searchParams }: PageProps<"/admin/catalog">) {
  const session = await getSession();
  if (!isAdmin(session.email)) notFound();
  const sp = await searchParams;
  const view = typeof sp.view === "string" ? sp.view : "flagged";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const db = createAdminClient();
  const [keys, { data: keyRow }] = await Promise.all([buildKeysAvailable(session.userId), db.from("app_settings").select("value").eq("key", "catalog_key").maybeSingle()]);
  const savedKey = keyRow?.value as string | undefined;
  const [{ data: offRow }, ...library] = await Promise.all([
    db.from("app_settings").select("value").eq("key", "library_off_page").maybeSingle(),
    ...LIBRARY_SOURCES.map((s) => db.from("food_library").select("id", { count: "exact", head: true }).eq("source", s)),
  ]);
  const libraryCounts = Object.fromEntries(LIBRARY_SOURCES.map((s, i) => [s, library[i].count ?? 0])) as Record<LibrarySource, number>;
  const counts = Object.fromEntries(await Promise.all(["pending", "verified", "flagged", "approved", "rejected"].map(async (s) => [s, (await db.from("food_catalog").select("id", { count: "exact", head: true }).eq("status", s)).count ?? 0] as const)));
  const statusFilter = view === "live" ? ["verified", "approved"] : view === "rejected" ? ["rejected"] : ["flagged"];
  let query = db.from("food_catalog").select("id, key, name, category, brand, serving_label, serving_g, per100, status, checks").in("status", statusFilter).order("name").limit(100);
  if (q) query = query.ilike("name", `%${q.replace(/[%_]/g, "")}%`);
  const { data, error } = await query;
  if (error) return <Card tone="orange"><p className="text-sm">The food list needs the latest database update: run <code>supabase/setup/update-existing-database.sql</code> in the Supabase SQL Editor.</p></Card>;
  const rows = (data ?? []) as Row[];
  const total = BUCKETS.reduce((a, b) => a + b.count, 0);
  const anything = Object.values(counts).some((n) => n > 0);
  return (
    <div className="space-y-4">
      <ScreenHero title="Food list" subtitle="Indian dishes, snacks, fast food, packaged foods and drinks, built once with AI and cross-checked. Typed meals made of these log without AI." />
      <AdminNav at="catalog" />
      <StatChips items={[{ tone: "green", value: String(counts.verified + counts.approved), label: "live" }, { tone: "yellow", value: String(counts.flagged), label: "to review" }, { tone: "blue", value: String(counts.pending), label: "still to check" }, { tone: "lilac", value: String(counts.rejected), label: "rejected" }]} />
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">Build</h2>
        <p className="text-[13px] text-fg-muted">For each of {BUCKETS.length} groups, Gemini lists the foods people eat. Then each food gets its nutrition twice: packaged foods from real product labels on Open Food Facts (two agreeing labels need no AI at all), dishes from an ingredient breakdown checked against Daybeat’s food data, anything else from two separate estimates. It goes live only if the two agree, protein, carbs and fat add up to the calories, and the values are plausible for that kind of food. The rest wait for you below.</p>
        <BuildButton total={total} label={anything ? "Carry on building" : "Build the food list"} keys={keys} initialKey={isBuildKey(savedKey) && keys[savedKey] ? savedKey : defaultBuildKey(keys)} />
      </Card>
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">Food databases</h2>
        <p className="text-[13px] text-fg-muted">Indian recipes and raw foods, and packaged foods sold in India with their label values. They show up in food search, tagged with where they came from.</p>
        <LibraryImport counts={libraryCounts} offPage={Number(offRow?.value) || 1} />
      </Card>
      <nav className="flex gap-1.5">
        {[["flagged", `To review (${counts.flagged})`], ["live", `Live (${counts.verified + counts.approved})`], ["rejected", `Rejected (${counts.rejected})`]].map(([k, label]) => (
          <Link key={k} href={`/admin/catalog?view=${k}`} className={cx("pressable rounded-full px-4 py-2 text-[13px] font-semibold", view === k ? "bg-ink text-cream" : "bg-surface-2")}>{label}</Link>
        ))}
      </nav>
      <form className="flex gap-2"><input type="hidden" name="view" value={view} /><input name="q" defaultValue={q} placeholder="Search by name" className="h-10 flex-1 rounded-xl bg-surface-2 px-3 text-[14px]" /></form>
      <Card className="!p-0">
        {rows.length ? (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id} className="space-y-1 px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[14px]"><b>{r.name}</b> <span className="text-[12px] text-fg-muted">{r.category.replace(/_/g, " ")} · {r.serving_label} ({r.serving_g} g)</span></p>
                  <p className="text-[12px] tabular-nums text-fg-muted">per 100 g: {Math.round(r.per100?.calories ?? 0)} kcal · P {r.per100?.protein_g} · C {r.per100?.carbs_g} · F {r.per100?.fat_g}{r.checks?.method ? ` · ${r.checks.method}` : ""}</p>
                </div>
                {r.status === "flagged" && r.checks?.reasons?.length ? <p className="text-[12px] text-danger">{r.checks.reasons.join(" · ")}{r.checks.second?.calories !== undefined ? ` · estimates ${Math.round(r.checks.direct?.calories ?? 0)} / ${Math.round(r.checks.second.calories)} kcal` : ""}</p> : null}
                <ReviewRow id={r.id} per100={r.per100} status={r.status} />
              </li>
            ))}
          </ul>
        ) : <p className="p-4 text-[13px] text-fg-muted">{view === "flagged" ? "Nothing to review." : "Nothing here yet."}</p>}
      </Card>
    </div>
  );
}
