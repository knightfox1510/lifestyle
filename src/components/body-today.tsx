import Link from "next/link";
import type { getT } from "@/lib/i18n/server";
import type { BodyToday } from "@/lib/body-today";
import type { ReadinessReason } from "@/modules/body/recomp";

type T = Awaited<ReturnType<typeof getT>>;

const hm = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);

/** One line on what moved readiness most ("Resting HR 5 above your usual"). */
export function reasonLine(r: ReadinessReason, t: T) {
  if (r.kind === "sleep") return r.diff >= 0 ? `${t("Sleep")} · ${t("7 h or more")}` : `${t("Sleep")} · ${t("{m} min short of 7 h", { m: -r.diff })}`;
  if (r.kind === "hrv") return `${t("HRV")} · ${r.effect === "neutral" ? t("about your usual") : r.diff > 0 ? t("{n}% above your usual", { n: r.diff }) : t("{n}% below your usual", { n: -r.diff })}`;
  return `${t("Resting HR")} · ${r.effect === "neutral" ? t("about your usual") : r.diff > 0 ? t("{n} above your usual", { n: r.diff }) : t("{n} below your usual", { n: -r.diff })}`;
}

export const readinessWord = (score: number, t: T) => (score >= 70 ? t("Your body is ready") : score >= 50 ? t("A steady day") : t("Your body needs rest"));

/** Today's one line about your body ("Readiness 58 · Sleep 6h 12m · 5,240 / 8,800 steps · 80.3 kg"), opening the Body tab. */
export function BodyLine({ b, t }: { b: BodyToday; t: T }) {
  const parts = [
    b.ready ? `${t("Readiness")} ${b.ready.score}` : null,
    b.sleep ? `${t("Sleep")} ${hm(b.sleep.minutes)}` : null,
    b.steps?.value != null ? `${b.steps.value.toLocaleString("en-IN")}${b.steps.target ? ` / ${b.steps.target.toLocaleString("en-IN")}` : ""} ${t("steps")}` : null,
    b.weight ? `${b.weight.kg} kg` : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  const tone = b.ready ? (b.ready.score >= 70 ? "var(--green)" : b.ready.score >= 50 ? "var(--yellow)" : "var(--orange)") : "var(--accent)";
  return (
    <Link href="/my-body" className="pressable flex items-center gap-2.5 rounded-[18px] bg-surface px-4 py-3 text-[13px] shadow-[0_0_0_1px_var(--border)]">
      <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: tone }} />
      <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{t("Body")}</b> · {parts.join(" · ")}</span>
      <span aria-hidden className="text-fg-muted">→</span>
    </Link>
  );
}

/**
 * "Your body today": readiness, sleep, steps, weight and the plan's session as small tiles, each opening its page.
 * On the Health tab and on Today, so none of it is three taps away.
 */
export function BodyTodayCard({ b, t, hide = [], title }: { b: BodyToday; t: T; /** Tiles shown elsewhere on the screen (Today's plan card has steps, the session and readiness). */ hide?: ("ready" | "steps" | "session")[]; title?: string }) {
  const showSession = !hide.includes("session");
  const tiles: { key: string; href: string; label: string; value: string; sub: string | null; tone?: string; bar?: number }[] = [];
  if (b.ready && !hide.includes("ready")) tiles.push({ key: "ready", href: "/wearables", label: t("Readiness"), value: String(b.ready.score), sub: b.ready.reason && b.ready.reason.effect === "bad" ? reasonLine(b.ready.reason, t) : readinessWord(b.ready.score, t), tone: b.ready.score >= 70 ? "var(--green)" : b.ready.score >= 50 ? "var(--yellow)" : "var(--orange)" });
  if (b.sleep) tiles.push({ key: "sleep", href: "/wearables", label: t("Sleep"), value: hm(b.sleep.minutes), sub: [b.sleep.deep ? t("deep {d}", { d: hm(b.sleep.deep) }) : null, b.sleep.minutes >= 420 ? t("7 h or more") : t("{m} min short of 7 h", { m: 420 - b.sleep.minutes })].filter(Boolean).join(" · ") });
  if (b.steps && !hide.includes("steps")) {
    const { value, target } = b.steps;
    tiles.push({ key: "steps", href: target ? "/wearables" : "/targets#steps", label: t("Steps"), value: value != null ? value.toLocaleString("en-IN") : "–", sub: target ? (value != null && value >= target ? t("Step target reached") : t("of {n}", { n: target.toLocaleString("en-IN") })) : t("Set a step target"), bar: target ? Math.min(100, Math.round(((value ?? 0) / target) * 100)) : undefined });
  }
  if (b.weight) tiles.push({ key: "weight", href: "/body", label: t("Weight"), value: `${b.weight.kg} kg`, sub: b.weight.change7 === null ? null : t("{d} kg this week", { d: `${b.weight.change7 > 0 ? "+" : b.weight.change7 < 0 ? "−" : "±"}${Math.abs(b.weight.change7)}` }) });
  if (showSession && b.session && b.plan) tiles.push({ key: "session", href: "/body/plan", label: t("Today's plan"), value: b.session.kind === "rest" ? t("Rest day") : t(b.session.title), sub: b.session.kind === "rest" ? null : t("{n} min", { n: b.session.minutes }) });
  if (!tiles.length) return null;
  return (
    <section aria-label={title ?? t("Your body today")} className="space-y-2">
      <h2 className="px-1 text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{title ?? t("Your body today")}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tiles.map((x) => (
          <Link key={x.key} href={x.href} className="pressable block min-w-0 rounded-[18px] bg-surface p-3 shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-fg-muted">
              {x.tone ? <span aria-hidden className="size-2 rounded-full" style={{ background: x.tone }} /> : null}
              {x.label}
            </p>
            <p className="font-display mt-0.5 truncate text-[22px] leading-tight tabular-nums">{x.value}</p>
            {x.bar !== undefined ? <div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-1.5 rounded-full bg-[var(--cat-food)]" style={{ width: `${x.bar}%` }} /></div> : null}
            {x.sub ? <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-fg-muted">{x.sub}</p> : null}
          </Link>
        ))}
      </div>
    </section>
  );
}
