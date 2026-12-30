"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BellRing } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import Link from "next/link";
import type { FamilyAlertData, WatchKind, WatchRow } from "@/modules/family-watch";
import { setFamilyAlert } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

type Choice = "off" | "ring_with" | "15" | "30" | "60";
const choiceOf = (w?: WatchRow): Choice => (!w ? "off" : w.mode === "ring_with" ? "ring_with" : (["15", "30", "60"].includes(String(w.after_min)) ? String(w.after_min) : "30") as Choice);

/**
 * "Alert family" on one of your items: a chip on its card saying who is alerted and when, opening a sheet to pick,
 * per person, Off / Ring with me / Only if not marked after 15, 30 or 60 minutes. A planned test only rings with you.
 */
export function FamilyAlert({ kind, itemId, itemName, fam }: { kind: WatchKind; itemId: string; itemName: string; fam: FamilyAlertData }) {
  const { people, watches, ownerId, mode } = fam;
  const me = mode === "me";
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useSafeTransition();
  if (mode === "none") return null;
  const mine = watches.filter((w) => w.item_kind === kind && w.item_id === itemId);
  const label = (w: WatchRow) => (w.mode === "ring_with" ? t("rings with you") : t("if late {n} min", { n: w.after_min }));
  const summary = me ? (mine[0] ? label(mine[0]) : "") : mine.map((w) => `${people.find((p) => p.id === w.watcher_id)?.name ?? "?"} · ${label(w)}`).join(", ");
  const pick = (watcherId: string, c: Choice) =>
    start(async () => {
      const r = await setFamilyAlert({ ownerId, kind, itemId, watcherId, mode: c === "off" || c === "ring_with" ? c : "if_late", after: c === "off" || c === "ring_with" ? 30 : Number(c) });
      toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
      router.refresh();
    });
  const choices: { v: Choice; label: string }[] = kind === "test"
    ? [{ v: "off", label: t("Off") }, { v: "ring_with", label: me ? t("Ring with them") : t("Ring with me") }]
    : [{ v: "off", label: t("Off") }, { v: "ring_with", label: me ? t("Ring with them") : t("Ring with me") }, { v: "15", label: t("If late 15 min") }, { v: "30", label: t("30 min") }, { v: "60", label: t("60 min") }];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cx("inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium", mine.length ? "bg-accent-soft text-fg" : "text-fg-muted hover:bg-surface-2")}
      >
        <BellRing className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{me ? (mine.length ? t("Alerts you · {when}", { when: summary }) : t("Alert me")) : mine.length ? t("Alerts {who}", { who: summary }) : t("Alert family")}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={me ? t("Alert me about {name}", { name: itemName }) : t("Alert family about {name}", { name: itemName })}>
        <div className="space-y-4">
          {!people.length ? (
            // Nobody to alert yet: say how, instead of hiding the option.
            <p className="text-sm">
              {t("Share this section with someone in your household first, then choose here who is alerted.")}{" "}
              <Link href="/settings/sharing" className="font-medium text-accent underline">{t("Open Sharing")}</Link>
            </p>
          ) : null}
          <p className="text-sm text-fg-muted">
            {me
              ? t("Your phone rings for this one too, like an alarm (Android), and you get a notification. Taken on your phone marks it for them.")
              : kind === "test"
              ? t("Their phone rings too, when to stop eating and when to leave.")
              : t("For the ones that must not be missed. Their phone rings like an alarm (Android) and gets a notification. If they can edit your medicines, they can mark it taken for you.")}
          </p>
          {people.map((p) => {
            const cur = choiceOf(mine.find((w) => w.watcher_id === p.id));
            return (
              <fieldset key={p.id} className="space-y-2">
                <legend className="text-sm font-semibold">{me ? t("You") : p.name}{!p.canLog && kind !== "test" ? <span className="ml-1 font-normal text-fg-muted">· {t("can see, not mark")}</span> : null}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {choices.map((c) => (
                    <button
                      key={c.v}
                      type="button"
                      disabled={pending}
                      aria-pressed={cur === c.v}
                      onClick={() => pick(p.id, c.v)}
                      className={cx("min-h-10 rounded-full border px-3 text-sm", cur === c.v ? "border-accent bg-accent-soft font-semibold" : "border-border bg-surface hover:bg-surface-2")}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            );
          })}
          <p className="text-xs text-fg-muted">{me ? t("They can see this and remove it. Your Daybeat app needs alarms turned on for it to ring.") : t("Only people you share this section with are listed. They need the Daybeat app's alarms turned on for it to ring.")}</p>
        </div>
      </Sheet>
    </>
  );
}
