"use client";


import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { addWorkout, quietWalks } from "@/app/(app)/fitness/log-actions";
import { useSafeTransition } from "@/lib/use-safe";

/** "I walked" and "Skip" for the walk that's next up. */
export function WalkNext({ ownerId, date, minutes, at, now, session, canSkip }: { ownerId: string; date: string; minutes: number; /** When it was suggested, minutes from midnight. */ at: number; now: number; /** The planned walk's title, when this is that walk. */ session: string | null; canSkip: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const run = (walked: boolean) => start(async () => {
    try {
      const r = walked ? await addWorkout({ ownerId, date, kind: "walk", title: session ?? "Walk", minutes, stepWalk: !session }) : { ok: true as const };
      if ("error" in r && r.error) return void toast(t(r.error), { tone: "error" });
      // The next suggestion starts after this one.
      if (!session) await quietWalks(Math.min(1440, Math.max(now, at) + minutes));
      if (walked) toast(t("Done. Nice."));
      router.refresh();
    } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
  });
  return (
    <div className="mt-3 flex gap-2">
      <button type="button" disabled={pending} onClick={() => run(true)} className="rounded-full bg-ink px-4 py-2.5 text-[14px] font-semibold text-cream">✓ {t("I walked")}</button>
      {canSkip && !session ? <button type="button" disabled={pending} onClick={() => run(false)} className="rounded-full bg-yellow-ink/10 px-4 py-2.5 text-[14px] font-medium">{t("Skip")}</button> : null}
    </div>
  );
}
