import Link from "next/link";
import type { LabResult } from "@/lib/types";
import { cx } from "@/components/ui";
import type { T } from "@/lib/i18n/core";
import { formatDate } from "@/modules/medical/meta";
import { valueLabel, type Retest } from "@/modules/medical/labs";
import { bloodReport, type MarkerRow, type Tone } from "@/modules/medical/report";
import { BodyGlow, type Spot } from "@/components/medical/body-glow";

/*
 * The blood report at the top of Labs: a glowing figure with each part of the body the latest results speak for,
 * the score, what to bring up with the doctor, and a card per part with every marker on its range bar.
 */

const TONE_TEXT: Record<Tone, string> = { good: "Normal", low: "Low", high: "High" };
const TONE_CHIP: Record<Tone, string> = {
  good: "bg-[color-mix(in_srgb,#1f9e74_14%,transparent)] text-[var(--tone-good)]",
  low: "bg-[color-mix(in_srgb,#e8a317_18%,transparent)] text-[var(--tone-low)]",
  high: "bg-[color-mix(in_srgb,#e0473a_14%,transparent)] text-[var(--tone-high)]",
};
const TONE_DOT: Record<Tone, string> = { good: "#1f9e74", low: "#e8a317", high: "#e0473a" };
const href = (marker: string) => `/medical/labs?marker=${encodeURIComponent(marker)}`;

function Ring({ percent }: { percent: number }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 120 120" className="size-28 shrink-0" aria-hidden>
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--arc-track, rgba(128,128,128,.2))" strokeWidth="10" />
      <circle cx="60" cy="60" r={r} fill="none" stroke="#1f9e74" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(c * percent) / 100} ${c}`} transform="rotate(-90 60 60)" />
      <text x="60" y="66" textAnchor="middle" className="fill-fg" style={{ font: "800 26px var(--font-display, inherit)" }}>{percent}%</text>
    </svg>
  );
}

/** The reference range is the green middle of the bar; the dot is the latest value. */
function RangeBar({ row }: { row: MarkerRow }) {
  if (row.position === null) return null;
  const { ref_low: lo, ref_high: hi } = row.latest;
  const band = lo !== null && hi !== null ? [25, 75] : hi !== null ? [0, 66.7] : [33.3, 100];
  return (
    <div className="relative mt-1.5 h-1.5 rounded-full bg-surface-2" aria-hidden>
      <div className="absolute inset-y-0 rounded-full bg-[color-mix(in_srgb,#1f9e74_35%,transparent)]" style={{ left: `${band[0]}%`, width: `${band[1] - band[0]}%` }} />
      <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface" style={{ left: `${row.position * 100}%`, background: row.tone ? TONE_DOT[row.tone] : "var(--fg)" }} />
    </div>
  );
}

function Spark({ row }: { row: MarkerRow }) {
  const vals = row.history.map((h) => h.value).filter((v): v is number => v !== null).map(Number);
  if (vals.length < 2) return null;
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 56 + 2},${20 - ((v - min) / span) * 16}`).join(" ");
  const last = pts.split(" ").at(-1)!.split(",");
  return (
    <svg viewBox="0 0 60 24" className="h-6 w-14 shrink-0" aria-label={`Was ${vals.at(-2)}, now ${vals.at(-1)}`}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeOpacity=".5" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.4" fill={row.tone ? TONE_DOT[row.tone] : "currentColor"} />
    </svg>
  );
}

export function BloodReport({ results, retests, figure, t }: { results: LabResult[]; retests: Retest[]; figure: "male" | "female"; t: T }) {
  const tone = (x: Tone) => t(TONE_TEXT[x]);
  const rep = bloodReport(results);
  if (!rep.systems.length) return null;
  const spots: Spot[] = rep.systems
    .filter((s) => s.tone)
    .map((s) => ({ key: s.key, tone: s.tone!, title: `${t(s.label)} · ${s.headline.latest.marker.replace(/\s*\(.*\)$/, "").replace(/ cholesterol$/i, "")}`, sub: `${valueLabel(s.headline.latest)}${s.headline.tone && s.headline.tone !== "good" ? ` · ${tone(s.headline.tone)}` : ""}` }));
  const reports = new Set(results.map((r) => r.test_date)).size;
  const talk = rep.systems.flatMap((s) => s.rows.filter((r) => r.tone && r.tone !== "good"));

  return (
    <section className="space-y-4" aria-label={t("Blood report")}>
      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="relative overflow-hidden rounded-[26px] shadow-[0_0_0_1px_var(--border)]" style={{ background: "var(--br-card)" }}>
          <div className="relative z-10 p-5">
            <p className="text-[12px] font-semibold uppercase tracking-[.14em] text-fg-muted">{t("Blood report")}</p>
            <h2 className="mt-1 text-[34px] leading-none tracking-[-0.03em]">{formatDate(rep.latestDate)}<span className="text-orange">.</span></h2>
            <p className="mt-1 text-[13px] text-fg-muted">{t("{n} markers", { n: rep.tested })} · {reports === 1 ? t("1 report") : t("{n} reports", { n: reports })}</p>
          </div>
          <div className="relative -mt-14 h-[560px] text-fg">
            <BodyGlow spots={spots} figure={figure} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-5 rounded-[26px] bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
            {rep.percent !== null ? <Ring percent={rep.percent} /> : null}
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[.14em] text-fg-muted">{t("In range")}</p>
              <p className="mt-1 text-[40px] font-semibold leading-none tracking-[-0.03em]">{rep.inRange}<span className="text-[20px] text-fg-muted">/{rep.inRange + rep.toWatch}</span></p>
              <p className="mt-2 flex flex-wrap gap-x-3 text-[13px]">
                <span><span className="mr-1 inline-block size-2 rounded-full bg-[#1f9e74]" />{t("{n} in range", { n: rep.inRange })}</span>
                <span><span className="mr-1 inline-block size-2 rounded-full bg-[#e0473a]" />{t("{n} to watch", { n: rep.toWatch })}</span>
              </p>
            </div>
          </div>

          {talk.length ? (
            <div className="rounded-[26px] bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
              <p className="text-[12px] font-semibold uppercase tracking-[.14em] text-fg-muted">{t("Talk to your doctor about")}</p>
              <ul className="mt-2 divide-y divide-border">
                {talk.map((r) => {
                  const re = retests.find((x) => x.marker === r.latest.marker);
                  return (
                    <li key={r.latest.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <Link href={href(r.latest.marker)} className="font-semibold hover:underline">{r.latest.marker}</Link>
                        <span className="block text-[12px] text-fg-muted">{valueLabel(r.latest)}{re ? ` · ${t("usually re-checked after {interval}", { interval: t(re.interval) })}` : ""}</span>
                      </span>
                      <span className={cx("shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold", TONE_CHIP[r.tone!])}>{tone(r.tone!)}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-[12px] text-fg-muted">{t("Ranges are typical adult ones unless your report printed its own. This isn't a diagnosis.")}</p>
            </div>
          ) : (
            <div className="rounded-[26px] bg-surface p-5 text-[15px] font-semibold shadow-[0_0_0_1px_var(--border)]">{t("Everything in range on your latest report.")} 🎉</div>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rep.systems.map((s) => (
          <div key={s.key} className="rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{t(s.label)}</h3>
                <p className="text-[12px] text-fg-muted">{t(s.about)}</p>
              </div>
              {s.tone ? <span className={cx("shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold", TONE_CHIP[s.tone])}>{s.tone === "good" ? t("All normal") : tone(s.tone)}</span> : null}
            </div>
            <ul className="mt-3 space-y-3">
              {s.rows.map((r) => (
                <li key={r.latest.id}>
                  <Link href={href(r.latest.marker)} className="group flex items-center justify-between gap-2">
                    <span className="min-w-0 text-[13px] group-hover:underline">{r.latest.marker}</span>
                    <span className="flex items-center gap-2">
                      <Spark row={r} />
                      <span className={cx("text-[13px] font-semibold tabular-nums", r.tone && r.tone !== "good" && "text-[var(--tone-high)]")}>{valueLabel(r.latest)}</span>
                    </span>
                  </Link>
                  <RangeBar row={r} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
