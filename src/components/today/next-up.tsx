"use client";

import Link from "next/link";
import { PillIcon } from "@/components/pill-icon";
import { CheckSquare, Droplet, Smile, Utensils } from "lucide-react";
import { TaskTick } from "@/components/today/task-tick";
import type { NextUpItem } from "@/modules/engagement/rings";
import { DoseButtons } from "@/app/(app)/medicines/dose-buttons";
import { SupplementTakeButton } from "@/app/(app)/supplements/take-button";
import { WaterButtons } from "@/components/water-buttons";
import { ModuleIcon } from "@/components/icons";
import { buttonClass, cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

/** "Next up": the few things worth doing now, each with its action right there. */
export function NextUp({ items, ownerId, date, past = false }: { items: NextUpItem[]; ownerId: string; date: string; /** An earlier day: everything missed, logged for that date. */ past?: boolean }) {
  const t = useT();
  if (!items.length) return null;
  const icon = (i: NextUpItem) => (
            <span className={cx("grid shrink-0 place-items-center", i === items[0] && !past ? "size-12 rounded-full bg-white/20 text-white" : "size-9 rounded-xl bg-surface-2 text-fg-muted")}>
              {(i.kind === "dose" || i.kind === "supplement") && (i.pillShape || i.pillColor) ? <PillIcon shape={i.pillShape} color={i.pillColor} size={28} /> : i.kind === "dose" ? <ModuleIcon moduleKey="medicines" className="size-[18px]" /> : i.kind === "supplement" ? <ModuleIcon moduleKey="supplements" className="size-[18px]" /> : i.kind === "water" ? <Droplet className="size-[18px]" aria-hidden /> : i.kind === "meal" ? <Utensils className="size-[18px]" aria-hidden /> : i.kind === "task" ? <CheckSquare className="size-[18px]" aria-hidden /> : <Smile className="size-[18px]" aria-hidden />}
            </span>
  );
  const text = (i: NextUpItem) => (
            <div className="min-w-0 flex-1">
              {i.kind === "dose" ? (
                <>
                  <p className="truncate text-[15px] font-medium">{i.name} <span className="font-normal text-fg-muted">{i.strength}</span></p>
                  <p className={cx("text-[13px]", i.overdue ? "text-danger" : "text-fg-muted")}>{i.overdue ? t("Due at {time}", { time: i.time }) : t("At {time}", { time: i.time })}</p>
                </>
              ) : i.kind === "supplement" ? (
                <>
                  <p className="truncate text-[15px] font-medium">{i.name} <span className="font-normal text-fg-muted">{i.dose}</span></p>
                  <p className={cx("text-[13px]", i.overdue ? "text-danger" : "text-fg-muted")}>{i.time ? t("Supplement · around {time}", { time: i.time }) : t("Supplement")}</p>
                </>
              ) : i.kind === "water" ? (
                <>
                  <p className="text-[15px] font-medium">{t("Glass of water")}</p>
                  <p className="text-[13px] text-fg-muted tabular">{t(past ? "{ml} of {target} ml" : "{ml} of {target} ml · a little behind", { ml: i.ml.toLocaleString("en-IN"), target: i.target.toLocaleString("en-IN") })}</p>
                </>
              ) : i.kind === "meal" ? (
                <>
                  <p className="text-[15px] font-medium">{t("Log {meal}", { meal: t(i.meal === "breakfast" ? "Breakfast" : i.meal === "lunch" ? "Lunch" : "Dinner").toLowerCase() })}</p>
                  <p className="text-[13px] text-fg-muted">{t("Say it or snap it")}</p>
                </>
              ) : i.kind === "task" ? (
                <>
                  <p className="truncate text-[15px] font-medium">{i.title}</p>
                  <p className={cx("truncate text-[13px]", i.overdue ? "text-danger" : "text-fg-muted")}>{[i.start ? t("At {time}", { time: i.start }) : t("Today's plan"), `${i.minutes} min`, i.goal].filter(Boolean).join(" · ")}</p>
                </>
              ) : (
                <>
                  <p className="text-[15px] font-medium">{past ? t("Check in for that day") : t("How was today?")}</p>
                  <p className="text-[13px] text-fg-muted">{t("Ten seconds: mood, energy, sleep")}</p>
                </>
              )}
            </div>
  );
  const action = (i: NextUpItem) => (
    <>
            {i.kind === "dose" ? (
              <DoseButtons medicineId={i.medicineId} ownerId={ownerId} date={date} time={i.time} doseId={null} />
            ) : i.kind === "supplement" ? (
              <SupplementTakeButton supplementId={i.supplementId} ownerId={ownerId} date={date} name={i.name} />
            ) : i.kind === "water" ? (
              <WaterButtons amounts={past ? [250, 500] : [250]} date={past ? date : undefined} />
            ) : i.kind === "meal" ? (
              <Link href={past ? `/food?date=${date}&meal=${i.meal}` : "/food"} className={buttonClass("soft", "sm")}>{t("Log")}</Link>
            ) : i.kind === "task" ? (
              <TaskTick taskId={i.taskId} title={i.title} />
            ) : (
              <Link href={past ? `/checkin?date=${date}` : "/close"} className={buttonClass("soft", "sm")}>{t("Check in")}</Link>
            )}
    </>
  );
  const [first, ...rest] = items;
  const firstTime = first.kind === "task" ? first.start : "time" in first ? first.time : null;
  const when = first.kind === "task" && !first.start ? t("Today's plan") : firstTime && "overdue" in first ? (first.overdue ? t("Due at {time}", { time: firstTime }) : t("At {time}", { time: firstTime })) : t("Now");
  return (
    <section className="space-y-2.5">
      {!past ? (
        <div className="relative overflow-hidden rounded-[22px] bg-green p-4 text-green-ink [animation:rise-in_.45s_cubic-bezier(.2,.8,.2,1)_both]">
          <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 size-40 rounded-full bg-white/10 [animation:glow_4s_ease-in-out_infinite]" />
          <div className="relative flex items-center gap-3">
            {icon(first)}
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-85">{t("Next up")} · {when}{items.length > 1 ? ` · ${t("{n} more", { n: items.length - 1 })}` : ""}</p>
              <div className="flex [&_p]:!text-green-ink [&_p:first-child]:font-display [&_p:first-child]:!whitespace-normal [&_p:first-child]:text-[22px] [&_p:first-child]:leading-[1.1] [&_p:first-child]:tracking-[-0.02em] [&_p:last-child]:opacity-85 [&_span]:!text-green-ink/80">{text(first)}</div>
            </div>
            <div className="relative shrink-0 [&_button]:!bg-yellow [&_button]:!text-yellow-ink [&_a]:!bg-yellow [&_a]:!text-yellow-ink">{action(first)}</div>
          </div>
        </div>
      ) : null}
      {(past ? items : rest).length ? (
        <>
          <h2 className="px-1 text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{past ? t("Missed that day") : t("After that")}</h2>
          <ul className="divide-y divide-border rounded-[22px] bg-surface px-4 shadow-[0_0_0_1px_var(--border)]">
            {(past ? items : rest).map((i, k) => (
              <li key={k} className="relative flex items-center gap-3 py-3.5 [animation:rise-in_.4s_cubic-bezier(.2,.8,.2,1)_both]" style={{ animationDelay: `${(k + 1) * 60}ms` }}>
                {"overdue" in i && i.overdue ? <span aria-hidden className="absolute -left-4 top-3 bottom-3 w-[3px] rounded-full bg-danger" /> : null}
                {icon(i)}
                {text(i)}
                {action(i)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
