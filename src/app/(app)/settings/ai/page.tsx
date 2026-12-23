import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card, buttonClass } from "@/components/ui";
import { ScreenHero } from "@/components/blocks";
import { AiSettings } from "../household/forms";
import { AiModelPicker } from "@/components/ai-model-picker";
import { saveTierModels } from "../actions";
import { monthSpendInr } from "@/lib/ai/budget";
import { PLUS_PRICE, aiAccessMode, isPlus } from "@/lib/plus";
import { cleanTierModels } from "@/lib/ai/tiers";

export const metadata = { title: "AI" };

/** How this household gets AI (Plus, or its own Gemini key), which models it uses, and its limits. */
export default async function AiSettingsPage() {
  const session = await getSession();
  const h = session.household as typeof session.household & { plus_until?: string | null; ai_models?: unknown };
  const ownKey = Boolean(h.has_custom_ai_key);
  const plus = isPlus(h);
  const mode = await aiAccessMode(session);
  const isOwner = session.me.role === "owner";
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const [{ count: usedToday }, spent] = await Promise.all([
    session.supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("household_id", h.id).gte("created_at", start.toISOString()),
    monthSpendInr(session),
  ]);
  const until = h.plus_until ? new Date(h.plus_until).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";
  const status = ownKey
    ? { tone: "green" as const, title: "AI runs on your own Gemini key", body: `Every AI feature, as much as you like: you pay Google directly for what you use (often nothing on Google’s free tier). About ₹${Math.round(spent)} so far this month, by Google’s list prices.` }
    : plus
      ? { tone: "green" as const, title: "Daybeat Plus is on", body: `AI runs on Daybeat’s key until ${until}. Nothing to set up.` }
      : mode === "everyone"
        ? { tone: "lilac" as const, title: "AI is free for everyone right now", body: "That will change: pick one of the two ways below to keep it." }
        : { tone: "orange" as const, title: "AI is off for your household", body: "Everything else works. Typed meals Daybeat already knows are still worked out without AI. To turn AI on, pick one of the two ways below." };

  return (
    <div className="space-y-4">
      <ScreenHero title="AI" subtitle="Meals from a photo or a sentence, the coach, plans, label and report reading." />
      <Card tone={status.tone} className="space-y-1">
        <p className="font-display text-[22px] leading-tight">{status.title}<span className="text-orange">.</span></p>
        <p className="text-[14px]">{status.body}</p>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Card className={`space-y-2 ${plus && !ownKey ? "ring-2 ring-accent" : ""}`}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-muted">Option 1</p>
          <h2 className="font-display text-[22px] leading-tight">Daybeat Plus</h2>
          <p className="text-[14px] text-fg-muted">{PLUS_PRICE}. We pay Google; you don’t set anything up. Daybeat picks sensible models to keep it fast and affordable.</p>
          <Link href="/settings/plus" className={buttonClass(plus ? "secondary" : "primary", "sm")}>{plus ? "Manage Plus" : "See Plus"}</Link>
        </Card>
        <Card className={`space-y-2 ${ownKey ? "ring-2 ring-accent" : ""}`}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-muted">Option 2</p>
          <h2 className="font-display text-[22px] leading-tight">Your own Gemini key</h2>
          <p className="text-[14px] text-fg-muted">Free in Daybeat. Every feature at your own pace, on your Google account, and you choose the models (Pro too).</p>
          <ol className="list-decimal space-y-0.5 pl-5 text-[13px]">
            <li>Open <a className="text-accent underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a> and sign in with Google.</li>
            <li>Tap <b>Create API key</b> and copy it.</li>
            <li>Paste it below{isOwner ? "" : " (your household’s owner does this)"}.</li>
          </ol>
          <p className="text-[12px] text-fg-muted">Google’s free tier covers light use; for heavier use or privacy (free-tier prompts may be used by Google), turn on billing in AI Studio and set a budget there.</p>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="font-semibold">Models</h2>
        {ownKey ? (
          isOwner ? <AiModelPicker value={cleanTierModels(h.ai_models)} save={saveTierModels} /> : <p className="text-[14px] text-fg-muted">The household owner picks the models.</p>
        ) : (
          <p className="text-[14px] text-fg-muted">On Plus, Daybeat picks the models: Flash for meals and plans, Flash-Lite for labels and receipts. With your own key you can choose per kind of task, Pro included.</p>
        )}
      </Card>

      <Card>
        <AiSettings isOwner={isOwner} hasCustomKey={ownKey} limit={h.ai_daily_limit} usedToday={usedToday ?? 0} budget={h.ai_monthly_budget_inr ?? null} searchLimit={h.ai_search_daily_limit ?? null} spentInr={spent} />
      </Card>
    </div>
  );
}
