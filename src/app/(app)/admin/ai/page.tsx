import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { adminAiUsage } from "@/lib/admin-ai";
import { todayIn } from "@/lib/dates";
import { Card, buttonClass } from "@/components/ui";
import { ScreenHero, StatChips } from "@/components/blocks";
import { AdminNav } from "../admin-nav";
import { FoodLab } from "./lab";
import { AiModelPicker } from "@/components/ai-model-picker";
import { setAppTierModels } from "../actions";
import { cleanTierModels } from "@/lib/ai/tiers";
import { localLab, type LabRow } from "@/lib/ai/food-lab";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

export const metadata = { title: "AI use & cost" };

const rs = (n: number) => (n >= 100 ? `₹${Math.round(n).toLocaleString("en-IN")}` : `₹${n.toFixed(n >= 1 ? 1 : 2)}`);
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const shift = (month: string, by: number) => { const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 1)); return d.toISOString().slice(0, 7); };

/** Who uses AI, for what, and what it costs (estimated from Google's prices), by month. */
export default async function AdminAiPage({ searchParams }: PageProps<"/admin/ai">) {
  const session = await getSession();
  if (!isAdmin(session.email)) notFound();
  const sp = await searchParams;
  const thisMonth = todayIn(session.profile.timezone).slice(0, 7);
  const month = typeof sp.m === "string" && /^\d{4}-\d{2}$/.test(sp.m) && sp.m <= thisMonth ? sp.m : thisMonth;
  const u = typeof sp.u === "string" ? sp.u : undefined;
  const [s, { data: labRow }, { data: modelsRow }] = await Promise.all([
    adminAiUsage(month, u),
    createAdminClient().from("app_settings").select("value").eq("key", "ai_lab").maybeSingle(),
    createAdminClient().from("app_settings").select("value").eq("key", "ai_models").maybeSingle(),
  ]);
  const monthName = new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const peak = Math.max(0.01, ...s.days.map((d) => d.inr));
  const q = (extra: Record<string, string | undefined>) => { const p = new URLSearchParams(); p.set("m", extra.m ?? month); if (extra.u) p.set("u", extra.u); return `/admin/ai?${p}`; };
  return (
    <div className="space-y-4">
      <ScreenHero title="AI use & cost" subtitle="Estimated from Google’s published prices: your Gemini bill is the final word. Answers reused from the cache cost nothing." />
      <AdminNav at="ai" />
      <div className="flex items-center justify-between gap-2">
        <Link href={q({ m: shift(month, -1) })} className={buttonClass("ghost", "sm")}>← {shift(month, -1)}</Link>
        <p className="font-semibold">{monthName}</p>
        {month < thisMonth ? <Link href={q({ m: shift(month, 1) })} className={buttonClass("ghost", "sm")}>{shift(month, 1)} →</Link> : <span className="w-20" />}
      </div>
      <StatChips items={[
        { tone: "orange", value: rs(s.total.inr), label: "on your key" },
        { tone: "blue", value: k(s.total.calls), label: "AI calls" },
        { tone: "green", value: String(s.activeUsers), label: "people using AI" },
        { tone: "lilac", value: s.total.calls ? `${Math.round((s.total.cached / s.total.calls) * 100)}%` : "–", label: "free from cache" },
      ]} />
      {s.total.ownInr > 0 ? <p className="text-[13px] text-fg-muted">Plus {rs(s.total.ownInr)} on households’ own Gemini keys (their bill, not yours).</p> : null}

      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">Cost by day</h2>
        <ol className="flex h-24 items-end gap-[3px]">
          {s.days.map((d) => (
            <li key={d.date} className="flex h-full flex-1 flex-col justify-end" title={`${d.date}: ${rs(d.inr)}, ${d.calls} calls`}>
              <span className="block rounded-t-[3px] bg-orange" style={{ height: `${d.inr ? Math.max(3, (d.inr / peak) * 88) : 1}px`, opacity: d.inr ? 1 : 0.25 }} />
            </li>
          ))}
        </ol>
        <div className="flex justify-between text-[11px] text-fg-muted"><span>1</span><span>{s.days.length}</span></div>
      </Card>

      {s.selected ? (
        <Card tone="lilac" className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold">{s.selected.name || s.selected.email || "Someone"}</h2>
              <p className="text-[13px] text-fg-muted">{s.selected.email} · {s.selected.household} · {s.selected.calls} calls · {rs(s.selected.inr + s.selected.ownInr)}{s.selected.ownInr ? " (own key)" : ""}</p>
            </div>
            <Link href={q({})} className="text-[13px] underline">Close</Link>
          </div>
          <table className="w-full text-left text-[13px]">
            <thead className="text-fg-muted"><tr><th className="py-1 font-medium">Feature</th><th className="font-medium text-right">Calls</th><th className="font-medium text-right">Tokens</th><th className="font-medium text-right">Cost</th></tr></thead>
            <tbody className="divide-y divide-border">
              {s.selected.features.map((f) => <tr key={f.key}><td className="py-1.5 pr-2">{f.label}</td><td className="text-right tabular-nums">{f.calls}</td><td className="text-right tabular-nums">{k(f.tokens)}</td><td className="text-right tabular-nums">{rs(f.inr)}</td></tr>)}
            </tbody>
          </table>
        </Card>
      ) : null}

      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">By person</h2>
        {s.users.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-fg-muted"><tr><th className="py-1 pr-3 font-medium">Person</th><th className="pr-3 font-medium">Mostly</th><th className="pr-3 text-right font-medium">Calls</th><th className="pr-3 text-right font-medium">Tokens</th><th className="text-right font-medium">Cost</th></tr></thead>
              <tbody className="divide-y divide-border">
                {s.users.map((x) => (
                  <tr key={x.id} className={x.id === u ? "bg-surface-2" : ""}>
                    <td className="py-1.5 pr-3"><Link href={q({ u: x.id })} className="font-medium underline-offset-2 hover:underline">{x.name || x.email || "Deleted account"}</Link><span className="block text-[11px] text-fg-muted">{x.email}{x.household ? ` · ${x.household}` : ""}</span></td>
                    <td className="pr-3 text-fg-muted">{x.features.slice(0, 2).map((f) => f.label.split(":")[0]).join(", ")}</td>
                    <td className="pr-3 text-right tabular-nums">{x.calls}</td>
                    <td className="pr-3 text-right tabular-nums">{k(x.tokens)}</td>
                    <td className="text-right tabular-nums">{rs(x.inr + x.ownInr)}{x.ownInr && !x.inr ? <span className="block text-[11px] text-fg-muted">own key</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-[13px] text-fg-muted">No AI use this month.</p>}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-[13px] font-semibold">Models for Plus and free households</h2>
        <p className="text-[13px] text-fg-muted">These run on your key. Households with their own key choose their own in Settings → AI.</p>
        <AiModelPicker value={cleanTierModels(modelsRow?.value)} save={setAppTierModels} />
      </Card>

      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">AI lab: meal logging accuracy and cost</h2>
        <FoodLab last={(labRow?.value as { at: string; rows: LabRow[] } | null) ?? null} local={localLab()} />
      </Card>

      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">By feature</h2>
        {s.features.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-fg-muted"><tr><th className="py-1 pr-3 font-medium">Feature</th><th className="pr-3 text-right font-medium">People</th><th className="pr-3 text-right font-medium">Calls</th><th className="pr-3 text-right font-medium">Per call</th><th className="text-right font-medium">Cost</th></tr></thead>
              <tbody className="divide-y divide-border">
                {s.features.map((f) => (
                  <tr key={f.key}><td className="py-1.5 pr-3">{f.label}</td><td className="pr-3 text-right tabular-nums">{f.users}</td><td className="pr-3 text-right tabular-nums">{f.calls}{f.cached ? <span className="text-fg-muted"> ({f.cached} cached)</span> : null}</td><td className="pr-3 text-right tabular-nums">{rs(f.perCall)}</td><td className="text-right tabular-nums">{rs(f.inr)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <p className="text-[12px] text-fg-muted">Counts and costs only: what anyone asked or logged is never shown here.</p>
      </Card>
    </div>
  );
}
