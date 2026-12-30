"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { staleFeatures } from "@/modules/tidy";
import { setModuleHiddenForMe } from "@/app/(app)/settings/actions";
import { VISITS_KEY, VISITS_SINCE_KEY } from "@/components/visit-tracker";
import { useSafeTransition } from "@/lib/use-safe";

const NOT_NOW = "hearth:suggest:notnow";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} listeners.forEach((f) => f()); };
const json = <T,>(s: string, d: T): T => { try { return s ? (JSON.parse(s) as T) : d; } catch { return d; } };

/**
 * One gentle nudge at a time: a hidden feature worth turning on (from what you do), or one you
 * haven't opened in 30 days that could be hidden. "Not now" / "Keep it" are remembered.
 */
export function TidyCard({ features, suggestion }: { features: { key: string; name: string }[]; suggestion: { key: string; name: string; why: string } | null }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const visitsRaw = useSyncExternalStore(subscribe, () => read(VISITS_KEY), () => "");
  const since = useSyncExternalStore(subscribe, () => read(VISITS_SINCE_KEY), () => "");
  const notNowRaw = useSyncExternalStore(subscribe, () => read(NOT_NOW), () => "[]");
  const notNow = json<string[]>(notNowRaw, []);
  const visits = json<Record<string, string>>(visitsRaw, {});
  const today = new Date().toLocaleDateString("en-CA");
  const flip = (key: string, hidden: boolean) =>
    start(async () => {
      const r = await setModuleHiddenForMe(key, hidden);
      toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
      if (!r.error) router.refresh();
    });

  if (suggestion && !notNow.includes(suggestion.key)) {
    return (
      <section className="rounded-[22px] bg-lilac p-4 text-ink" aria-label={t("A feature you might like")}>
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-75">{t("Might help")}</p>
        <p className="font-display text-[20px] leading-tight">{t("Turn on {name}?", { name: t(suggestion.name) })}</p>
        <p className="mt-1 text-[13px] opacity-85">{t(suggestion.why)}</p>
        <div className="mt-3 flex gap-2">
          <Button size="sm" pending={pending} onClick={() => flip(suggestion.key, false)}>{t("Turn it on")}</Button>
          <Button size="sm" variant="ghost" onClick={() => write(NOT_NOW, JSON.stringify([...notNow, suggestion.key]))}>{t("Not now")}</Button>
        </div>
      </section>
    );
  }
  const stale = staleFeatures(features.map((f) => f.key), visits, since || null, today);
  const first = features.find((f) => f.key === stale[0]);
  if (!first) return null;
  return (
    <section className="rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]" aria-label={t("Tidy up")}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Tidy up")}</p>
      <p className="font-display text-[19px] leading-tight">{t("You haven't opened {name} in a month", { name: t(first.name) })}</p>
      <p className="mt-1 text-[13px] text-fg-muted">{t("Hide it to keep things simple? Nothing is deleted, and you can bring it back in Settings → Features.")}</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="secondary" pending={pending} onClick={() => flip(first.key, true)}>{t("Hide it")}</Button>
        <Button size="sm" variant="ghost" onClick={() => write(VISITS_KEY, JSON.stringify({ ...visits, [first.key]: today }))}>{t("Keep it")}</Button>
      </div>
    </section>
  );
}
