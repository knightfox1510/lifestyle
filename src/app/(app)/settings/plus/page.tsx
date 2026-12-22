import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card } from "@/components/ui";
import { ScreenHero } from "@/components/blocks";
import { PLUS_PRICE, PLUS_PRICE_YEARLY, aiAccessMode, isPlus, razorpayReady, yearlyReady } from "@/lib/plus";
import { CancelButton, SubscribeButton } from "./checkout";
import { ShareLink } from "./share-link";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Daybeat Plus" };

const PERKS = [
  ["📸", "Snap or say a meal", "Calories and protein from a photo or a sentence, Indian dishes included."],
  ["🧠", "Coach and summaries", "Weekly notes on your body, food and sleep; a monthly body recap; doctor-visit summaries."],
  ["🍳", "Plans and ideas", "Week meal plans, recipes from what's in the pantry, what to order out, trip plans."],
  ["🔎", "Look things up", "Medicine and supplement checks, lab reports read for you, show details."],
] as const;

/** Daybeat Plus: AI on the app's key, by subscription (Razorpay). Or bring your own Gemini key, free. */
export default async function PlusPage() {
  const session = await getSession();
  const h = session.household as typeof session.household & { plus_until?: string | null; plus_source?: string | null; razorpay_status?: string | null; has_custom_ai_key?: boolean; referral_code?: string | null };
  const { count: referred } = await session.supabase.rpc("referral_count").then((r) => ({ count: typeof r.data === "number" ? r.data : 0 }), () => ({ count: 0 }));
  const on = isPlus(h);
  const mode = await aiAccessMode(session);
  const until = h.plus_until ? new Date(h.plus_until).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <div className="space-y-4">
      <ScreenHero title="Daybeat Plus" subtitle="The AI features, on us. Everything else in Daybeat stays free." />
      {on ? (
        <Card tone="green" className="space-y-2">
          <p className="font-display text-[22px]">Plus is on<span className="text-orange">.</span></p>
          <p className="text-[14px]">{h.razorpay_status === "cancelling" || h.razorpay_status === "cancelled" ? `Cancelled: it stays on until ${until}.` : h.plus_source === "admin" ? `Given to your household until ${until}.` : h.plus_source === "trial" ? `Free trial: on until ${until}. Subscribe any time to keep it after that.` : h.plus_source === "referral" ? `Free month from a friend: on until ${until}.` : `Renews on ${until}.`}</p>
          {h.plus_source === "razorpay" && h.razorpay_status !== "cancelling" && h.razorpay_status !== "cancelled" ? <CancelButton /> : null}
        </Card>
      ) : mode === "everyone" ? (
        <Card className="text-[14px]">AI is free for everyone right now. Plus will keep it on when that changes.</Card>
      ) : null}
      <ul className="grid gap-2 sm:grid-cols-2">
        {PERKS.map(([e, t, d]) => (
          <li key={t} className="rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
            <span className="text-[24px]" aria-hidden>{e}</span>
            <p className="mt-1 text-[15px] font-semibold">{t}</p>
            <p className="text-[13px] text-fg-muted">{d}</p>
          </li>
        ))}
      </ul>
      {on && (h.plus_source === "trial" || h.plus_source === "referral") && razorpayReady() ? (
        <div className="space-y-2"><SubscribeButton price={PLUS_PRICE} />{yearlyReady() ? <SubscribeButton price={PLUS_PRICE_YEARLY} period="year" variant="secondary" /> : null}</div>
      ) : null}
      {!on ? (
        razorpayReady() ? (
          <div className="space-y-2">
            <SubscribeButton price={PLUS_PRICE} />
            {yearlyReady() ? <SubscribeButton price={PLUS_PRICE_YEARLY} period="year" variant="secondary" /> : null}
            <p className="text-center text-[12px] text-fg-muted">UPI, cards or netbanking through Razorpay. Cancel any time; it stays on until the period ends. Razorpay emails a receipt for every payment. Payments show as {BRAND.company} on your statement. <Link href="/terms" className="underline">Terms</Link></p>
          </div>
        ) : (
          <p className="rounded-2xl bg-surface-2 p-4 text-[14px]">Subscriptions open soon.</p>
        )
      ) : null}
      <Card className="space-y-2">
        <h2 className="font-semibold">Invite friends, get Plus</h2>
        <p className="text-[14px] text-fg-muted">When a friend starts Daybeat from your link, you both get a month of Plus{referred ? ` (${referred} ${referred === 1 ? "friend" : "friends"} so far)` : ""}. Up to 12 months.</p>
        {h.referral_code ? <ShareLink url={`${BRAND.site}/r/${h.referral_code}`} /> : <p className="text-[13px] text-fg-muted">Your link appears after the next database update.</p>}
      </Card>
      <Card className="text-[14px]">
        <b>Prefer your own key?</b> Add a free Google Gemini key in <Link href="/settings/household" className="text-accent underline">Settings → Household</Link> and AI works without Plus, on your own Google account{h.has_custom_ai_key ? " (you have one set)" : ""}.
      </Card>
    </div>
  );
}
