"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, cx } from "@/components/ui";
import { PillIcon } from "@/components/pill-icon";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { runOrQueue } from "@/lib/offline-queue";
import { logDose } from "@/app/(app)/medicines/actions";
import { toggleSupplement } from "@/app/(app)/supplements/actions";
import { TIMING_LABEL } from "@/modules/supplements/meta";
import type { CardDose, DoseGroup, SuppGroup } from "@/modules/medicines/today-card";
import { useSafeTransition } from "@/lib/use-safe";
import { safely } from "@/lib/offline-safe";

/**
 * Today's medicines, near the top: late doses first, each with how much to take, one tap to take it (or a whole
 * time at once), finished times folded to one line. Supplements as a stack per time of day.
 */
export function MedsCard({ groups, suppGroups, done, total, ownerId, date }: { groups: DoseGroup[]; suppGroups: SuppGroup[]; done: number; total: number; ownerId: string; date: string }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  // What was tapped here, before the page refreshes: "dose:<id>:<time>" / "supp:<id>".
  const [marked, setMarked] = useState<Record<string, "taken" | "skipped">>({});
  const doseKey = (d: CardDose) => `dose:${d.medicineId}:${d.time}`;
  const statusOf = (d: CardDose) => marked[doseKey(d)] ?? d.status;
  const suppTaken = (id: string, taken: boolean) => (marked[`supp:${id}`] === "taken" ? true : taken);

  const logDoses = (list: CardDose[], status: "taken" | "skipped") => start(async () => {
    setMarked((m) => ({ ...m, ...Object.fromEntries(list.map((d) => [doseKey(d), status])) }));
    for (const d of list) {
      const r = await safely(() => runOrQueue({ kind: "dose", label: status === "taken" ? "Dose taken" : "Dose skipped", args: { medicineId: d.medicineId, ownerId, date, time: d.time, status } }, () => logDose(d.medicineId, ownerId, date, d.time, status)));
      if (!("queued" in r) && r.error) { toast(r.error, { tone: "error" }); setMarked((m) => { const n = { ...m }; delete n[doseKey(d)]; return n; }); return; }
    }
    toast(status === "skipped" ? t("Dose skipped") : list.length > 1 ? t("{n} doses taken", { n: list.length }) : t("{name} taken", { name: list[0].name }), { kind: "dose" });
    router.refresh();
  });
  const takeSupps = (ids: { id: string; name: string }[]) => start(async () => {
    setMarked((m) => ({ ...m, ...Object.fromEntries(ids.map((x) => [`supp:${x.id}`, "taken" as const])) }));
    for (const x of ids) {
      const r = await safely(() => runOrQueue({ kind: "supplement", label: `${x.name} taken`, args: { supplementId: x.id, ownerId, date } }, () => toggleSupplement(x.id, ownerId, date, true)));
      if (!("queued" in r) && r.error) { toast(r.error, { tone: "error" }); setMarked((m) => { const n = { ...m }; delete n[`supp:${x.id}`]; return n; }); return; }
    }
    toast(ids.length > 1 ? t("{n} supplements taken", { n: ids.length }) : t("{name} taken", { name: ids[0].name }), { kind: "dose" });
    router.refresh();
  });

  const open = groups.filter((g) => g.doses.some((d) => !statusOf(d)));
  const shownLater = open.filter((g) => g.state === "later").slice(0, 1);
  const visible = [...open.filter((g) => g.state !== "later"), ...shownLater];
  const laterHidden = open.filter((g) => g.state === "later" && !shownLater.includes(g));
  const finished = groups.filter((g) => !g.doses.some((d) => !statusOf(d)));
  const suppOpen = suppGroups.filter((g) => g.items.some((i) => !suppTaken(i.supplementId, i.taken)));
  const suppDone = suppGroups.filter((g) => !suppOpen.includes(g));
  const doneNow = done + Object.values(marked).length;
  const chip = (state: DoseGroup["state"], time: string | null) =>
    state === "late" ? <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[12px] font-semibold text-danger">{t("late")}</span>
    : state === "now" ? <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[12px] font-semibold text-accent">{t("now")}</span>
    : time ? <span className="text-[12px] text-fg-muted">{t("at {time}", { time })}</span> : null;

  return (
    // Tucked up into the sky like the first card under it; a shadow so it reads as a card over the hills.
    <section aria-label={t("Medicines today")} className="relative z-10 -mt-12 space-y-3 rounded-[22px] bg-surface p-4 shadow-[0_6px_20px_rgba(60,40,20,.10),0_0_0_1px_var(--border)]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{groups.length && suppGroups.length ? t("Medicines & supplements") : groups.length ? t("Medicines") : t("Supplements")} <span className="text-[13px] font-normal text-fg-muted">· {t("{n} of {total} done", { n: Math.min(doneNow, total), total })}</span></h2>
        <Link href="/medicines" className="text-[13px] font-medium text-accent">{t("All")} →</Link>
      </div>

      {visible.map((g) => {
        const left = g.doses.filter((d) => !statusOf(d));
        return (
          <div key={g.time} className={cx("space-y-1.5 rounded-2xl p-3", g.state === "late" ? "bg-danger-soft/50" : g.state === "now" ? "bg-accent-soft/60" : "bg-surface-2/50")}>
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[14px] font-semibold"><span className="font-mono">{g.time}</span> {chip(g.state, null)}</p>
              {left.length > 1 ? <Button size="sm" disabled={pending} onClick={() => logDoses(left, "taken")}>{t("Take all {n}", { n: left.length })}</Button> : null}
            </div>
            <ul className="space-y-1">
              {g.doses.map((d) => {
                const st = statusOf(d);
                return (
                  <li key={doseKey(d)} className={cx("flex items-center gap-3 py-1", st && "opacity-60")}>
                    <PillIcon shape={d.pillShape} color={d.pillColor} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{d.name}</p>
                      <p className="truncate text-[13px]"><strong className="font-semibold">{d.amount}</strong><span className="text-fg-muted">{[d.strength, d.note].filter(Boolean).map((x) => ` · ${x}`).join("")}</span></p>
                    </div>
                    {st ? (
                      <span className="flex items-center gap-1 text-[13px] font-medium text-accent"><Check className="size-4" aria-hidden />{st === "taken" ? t("Taken") : t("Skipped")}</span>
                    ) : (
                      <span className="flex shrink-0 gap-1">
                        <Button size="sm" variant={left.length > 1 ? "secondary" : "primary"} disabled={pending} onClick={() => logDoses([d], "taken")} aria-label={t("Take {name}", { name: d.name })}>{t("Take")}</Button>
                        <Button size="sm" variant="ghost" className="!px-2" disabled={pending} onClick={() => logDoses([d], "skipped")} aria-label={t("Skip {name}", { name: d.name })}>{t("Skip")}</Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {suppOpen.map((g) => {
        const left = g.items.filter((i) => !suppTaken(i.supplementId, i.taken));
        return (
          <div key={g.timing} className="flex items-center gap-3 rounded-2xl bg-surface-2/50 p-3">
            <span className="flex -space-x-2">{g.items.slice(0, 3).map((i) => <PillIcon key={i.supplementId} shape={i.pillShape} color={i.pillColor} size={26} />)}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[14px] font-semibold">{t("{when} stack", { when: t(TIMING_LABEL[g.timing as keyof typeof TIMING_LABEL] ?? g.timing) })} {chip(g.state, g.time)}</p>
              <p className="truncate text-[13px] text-fg-muted">{g.items.map((i) => (suppTaken(i.supplementId, i.taken) ? `✓ ${i.name}` : i.name)).join(", ")}</p>
            </div>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => takeSupps(left.map((i) => ({ id: i.supplementId, name: i.name })))}>{left.length > 1 ? t("Take all {n}", { n: left.length }) : t("Take")}</Button>
          </div>
        );
      })}

      {laterHidden.length || finished.length || suppDone.length ? (
        <p className="text-[13px] text-fg-muted">
          {[
            laterHidden.length ? t("Later at {times}", { times: laterHidden.map((g) => g.time).join(", ") }) : null,
            finished.length ? `✓ ${finished.map((g) => g.time).join(", ")}` : null,
            suppDone.length ? `✓ ${suppDone.map((g) => t("{when} stack", { when: t(TIMING_LABEL[g.timing as keyof typeof TIMING_LABEL] ?? g.timing) })).join(", ")}` : null,
          ].filter(Boolean).join(" · ")}
        </p>
      ) : null}
    </section>
  );
}
