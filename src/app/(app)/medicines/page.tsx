import Link from "next/link";
import { RefillList } from "./refill-list";
import { PillIcon } from "@/components/pill-icon";
import { getSession } from "@/lib/session";
import { addDays, localDate, localTime, shortDate, todayIn } from "@/lib/dates";
import { Badge, Card, EmptyState, Notice, buttonClass } from "@/components/ui";
import { DateJump } from "@/components/date-jump";
import type { Medicine, MedicineDose } from "@/lib/types";
import { stepOn } from "@/modules/medicines/cycle";
import { doseLabel, isCurrentOn, isUpcomingOn, refillInfo, slotsForDay } from "@/modules/medicines/logic";
import { DoseButtons, AsNeededButton } from "./dose-buttons";
import { SupplementTakeButton } from "@/app/(app)/supplements/take-button";
import { TIMING_LABEL, supplementRefill, supplementRepeat, timingTimes } from "@/modules/supplements/meta";
import type { Supplement } from "@/lib/types";
import { isDueOn } from "@/modules/schedule";
import { updateDose } from "./actions";
import { EditRecord } from "@/components/edit-record";
import { getT } from "@/lib/i18n/server";
import { medicineChecksFor } from "@/lib/medicine-checks";

export const metadata = { title: "Medicines" };

export default async function MedicinesTodayPage({ searchParams }: PageProps<"/medicines">) {
  const session = await getSession();
  const ownerId = session.subject.user_id;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const { date: dParam } = await searchParams;
  // Any earlier day can be filled in too (e.g. yesterday, when you've just started).
  const date = typeof dParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dParam) && dParam < today ? dParam : today;
  const isToday = date === today;
  const canWrite = session.accessTo("medicines", ownerId) === "write";
  const t = await getT(session);

  const suppsOn = session.isShown("supplements") && session.accessTo("supplements", ownerId) !== "none";
  const suppWrite = session.accessTo("supplements", ownerId) === "write";
  const [{ data: medData }, { data: doseData }, suppRes, suppLogRes] = await Promise.all([
    session.supabase.from("medicines").select("*").eq("owner_id", ownerId).eq("active", true).order("name"),
    session.supabase.from("medicine_doses").select("*").eq("owner_id", ownerId).eq("scheduled_date", date),
    suppsOn ? session.supabase.from("supplements").select("*").eq("owner_id", ownerId).eq("active", true).order("sort") : Promise.resolve({ data: [] }),
    suppsOn ? session.supabase.from("supplement_logs").select("supplement_id, taken_at").eq("owner_id", ownerId).eq("log_date", date) : Promise.resolve({ data: [] }),
  ]);
  // Supplements for this day, in schedule order (by their usual time; "any time" ones last).
  const sTimes = timingTimes(session.profile.supplement_times);
  const supps = ((suppRes.data ?? []) as (Supplement & { created_at: string })[])
    .filter((x) => isDueOn(supplementRepeat(x, (iso) => localDate(iso, tz)), date))
    .sort((a, b) => (sTimes[a.timing] ?? "99").localeCompare(sTimes[b.timing] ?? "99"));
  const suppTaken = new Map(((suppLogRes.data ?? []) as { supplement_id: string; taken_at: string }[]).map((l) => [l.supplement_id, l.taken_at]));
  const meds = (medData ?? []) as Medicine[];
  const doses = (doseData ?? []) as MedicineDose[];
  // On an earlier day, also show medicines whose start date was set later but has already come
  // (you may have been taking them before adding them). Future courses never show.
  const startedLater = new Set(isToday ? [] : meds.filter((m) => m.start_date > date && m.start_date <= today).map((m) => m.id));
  const slots = slotsForDay(isToday ? meds : meds.map((m) => (startedLater.has(m.id) ? { ...m, start_date: date } : m)), doses, date);
  // Only medicines current on this day; ones starting later are listed separately.
  const asNeeded = meds.filter((m) => m.times.length === 0 && (isCurrentOn(m, date) || startedLater.has(m.id)));
  const upcoming = isToday ? meds.filter((m) => isUpcomingOn(m, today)) : [];
  const lowStock = meds.filter((m) => isCurrentOn(m, today)).map((m) => ({ m, r: refillInfo(m) })).filter((x) => x.r?.low);
  // Anything with ten days or less left goes on the refill list (with an order-by date).
  const refills = meds
    .filter((m) => isCurrentOn(m, today))
    .map((m) => ({ m, r: refillInfo(m, today) }))
    .filter((x) => x.r && (x.r.low || (x.r.daysLeft !== null && x.r.daysLeft <= 10)))
    .sort((a, b) => (a.r!.daysLeft ?? 999) - (b.r!.daysLeft ?? 999))
    .map(({ m, r }) => ({ id: m.id, name: m.name, strength: m.strength, unit: m.dose_unit, stock: r!.stock, daysLeft: r!.daysLeft, orderBy: r!.orderBy, monthSupply: r!.monthSupply, pillShape: (m as { pill_shape?: string | null }).pill_shape ?? null, pillColor: (m as { pill_color?: string | null }).pill_color ?? null }));
  // Supplements with a stock count join the refill list (one per dose on the days they're due).
  for (const x of (suppRes.data ?? []) as (Supplement & { created_at: string })[]) {
    const due = Array.from({ length: 60 }, (_, i) => addDays(today, i)).filter((d) => isDueOn(supplementRepeat(x, (iso) => localDate(iso, tz)), d));
    const r = supplementRefill(x.stock_count, due, today);
    if (r && r.daysLeft !== null && r.daysLeft <= 10) refills.push({ id: x.id, name: x.name, strength: x.dose, unit: "dose", stock: r.stock, daysLeft: r.daysLeft, orderBy: r.orderBy, monthSupply: r.monthSupply, pillShape: (x as { pill_shape?: string | null }).pill_shape ?? null, pillColor: (x as { pill_color?: string | null }).pill_color ?? null });
  }
  refills.sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));
  const now = localTime(new Date(), tz);
  const done = slots.filter((s) => s.dose).length;
  const serious = meds.length ? (await medicineChecksFor(session, ownerId)).findings.filter((f) => f.severity === "high") : [];

  if (meds.length === 0 && supps.length === 0) {
    return (
      <EmptyState title={t("No medicines yet")}>
        <Link href="/medicines/manage" className="text-accent underline">{t("Add a prescription or course")}</Link> {t("to get a daily schedule.")}
      </EmptyState>
    );
  }

  const dayNav = (
    <div className="flex items-center justify-between gap-2">
      <Link href={`/medicines?date=${addDays(date, -1)}`} className={buttonClass("ghost", "sm")}>← {shortDate(addDays(date, -1))}</Link>
      <DateJump date={date} today={today} basePath="/medicines" label={isToday ? t("Today") : shortDate(date)} />
      {!isToday ? (
        <Link href={date === addDays(today, -1) ? "/medicines" : `/medicines?date=${addDays(date, 1)}`} className={buttonClass("ghost", "sm")}>{shortDate(addDays(date, 1))} →</Link>
      ) : (
        <span className="w-20" />
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {dayNav}
      {!isToday ? <Notice tone="accent">{t("Logging doses for {date}. They're saved at their scheduled time.", { date: shortDate(date) })}</Notice> : null}
      {serious.length ? (
        <Notice tone="danger">
          ⚠️ {t("{n} medicine safety check(s) to discuss with your doctor:", { n: serious.length })} {serious.map((f) => f.title).join("; ")}.{" "}
          <Link href="/medicines/checks" className="font-medium underline">{t("See checks")}</Link>
        </Notice>
      ) : null}
      <Card tone="green">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-semibold">{isToday ? t("Today's doses") : t("Doses on {date}", { date: shortDate(date) })}</h2>
          <span className="text-sm text-fg-muted">
            {t("{done}/{total} done", { done, total: slots.length })}
          </span>
        </div>
        {slots.length === 0 ? (
          <p className="text-sm text-fg-muted">{isToday ? t("Nothing scheduled today.") : t("Nothing scheduled that day.")}</p>
        ) : (
          <div className="space-y-3">
          {[...new Set(slots.map((x) => x.time))].map((time) => {
            const group = slots.filter((x) => x.time === time);
            const open = group.filter((x) => !x.dose);
            const late = isToday && open.length > 0 && time < now;
            return (
          <div key={time}>
            <p className="mb-1 flex items-center gap-2 text-[13px] font-semibold">
              <span className="font-mono">{time}</span>
              {late ? <Badge tone="danger">{t("late")}</Badge> : open.length === 0 ? <span className="font-normal text-fg-muted">✓ {t("done")}</span> : null}
            </p>
          <ul className="divide-y divide-border">
            {group.map((s) => {
              return (
                <li key={`${s.medicine.id}-${s.time}`} className="flex items-center gap-2.5 py-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="shrink-0"><PillIcon shape={(s.medicine as { pill_shape?: string | null }).pill_shape} color={(s.medicine as { pill_color?: string | null }).pill_color} size={30} /></span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{s.medicine.name} {s.medicine.strength ? <span className="font-normal text-fg-muted">{s.medicine.strength}</span> : null}</p>
                    <p className="text-xs text-fg-muted">
                      <strong className="font-semibold text-fg">{doseLabel(s.medicine, date)}</strong>
                      {(() => {
                        const st = stepOn(s.medicine, date);
                        const when = (d: string) => (d === addDays(date, 1) ? t("tomorrow") : shortDate(d));
                        return st ? ` · ${t("day {d} of {n}", { d: st.day, n: st.of })}${st.next ? ` · ${st.next.amount === 0 ? t("break from {date}", { date: when(st.next.date) }) : t("{dose} from {date}", { dose: doseLabel({ ...s.medicine, dose_steps: null, dose_amount: st.next.amount }), date: when(st.next.date) })}` : ""}` : "";
                      })()}
                      {s.medicine.instructions ? ` · ${s.medicine.instructions}` : ""}
                      {startedLater.has(s.medicine.id) ? ` · ${t("added later; logging moves its start date back")}` : ""}
                    </p>
                  </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-end gap-1.5">
                    {s.dose ? (
                      <Badge tone={s.dose.status === "taken" ? "accent" : "warn"}>
                        {s.dose.status === "taken" ? `✓ ${localTime(s.dose.taken_at, tz)}` : t("skipped")}
                      </Badge>
                    ) : null}
                    {canWrite && s.dose ? (
                      <EditRecord
                        label="Fix this dose"
                        fields={[
                          { name: "status", label: "Dose", type: "select", options: [{ value: "taken", label: "Taken" }, { value: "skipped", label: "Skipped" }] },
                          { name: "time", label: "Time taken", type: "time" },
                        ]}
                        values={{ status: s.dose.status, time: localTime(s.dose.taken_at, tz) }}
                        onSave={updateDose.bind(null, s.dose.id, ownerId)}
                      />
                    ) : null}
                    {canWrite ? (
                      <DoseButtons medicineId={s.medicine.id} ownerId={ownerId} date={date} time={s.time} doseId={s.dose?.id ?? null} />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          </div>
            );
          })}
          </div>
        )}
      </Card>

      {supps.length ? (
        <Card>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">{isToday ? t("Supplements today") : t("Supplements on {date}", { date: shortDate(date) })}</h2>
            <span className="text-sm text-fg-muted">{t("{done}/{total} done", { done: supps.filter((x) => suppTaken.has(x.id)).length, total: supps.length })}</span>
          </div>
          <ul className="divide-y divide-border">
            {supps.map((x) => {
              const time = sTimes[x.timing];
              const takenAt = suppTaken.get(x.id);
              const late = isToday && !takenAt && time !== null && time < now;
              return (
                <li key={x.id} className="flex items-center gap-2.5 py-2">
                  <span className="shrink-0"><PillIcon shape={(x as { pill_shape?: string | null }).pill_shape} color={(x as { pill_color?: string | null }).pill_color} size={28} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      <span className="mr-2 font-mono text-sm text-fg-muted">{time ?? "—"}</span>
                      {x.name} {x.dose ? <span className="font-normal text-fg-muted">{x.dose}</span> : null}
                    </p>
                    <p className="text-xs text-fg-muted">{t(TIMING_LABEL[x.timing])}{takenAt ? ` · ${t("taken")} ${localTime(takenAt, tz)}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {late ? <Badge tone="warn">{t("due")}</Badge> : null}
                    {suppWrite ? <SupplementTakeButton key={`${x.id}-${date}-${Boolean(takenAt)}`} supplementId={x.id} ownerId={ownerId} date={date} name={x.name} taken={Boolean(takenAt)} /> : takenAt ? <Badge tone="accent">✓</Badge> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-fg-muted">
            {t("Times come from each supplement's timing.")} <Link href="/settings/times" className="text-accent underline">{t("Change times")}</Link> · <Link href="/supplements" className="text-accent underline">{t("Manage supplements")}</Link>
          </p>
        </Card>
      ) : null}

      {asNeeded.length ? (
        <Card>
          <h2 className="mb-2 font-semibold">{t("As needed")}</h2>
          <ul className="divide-y divide-border">
            {asNeeded.map((m) => {
              const taken = doses.filter((d) => d.medicine_id === m.id && d.status === "taken");
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-fg-muted">
                      {doseLabel(m, date)}
                      {taken.length ? ` · ${isToday ? t("taken today at") : t("taken that day at")} ${taken.map((d) => localTime(d.taken_at, tz)).join(", ")}` : ""}
                    </p>
                  </div>
                  {canWrite ? <AsNeededButton medicineId={m.id} ownerId={ownerId} date={date} /> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {/* Refills: below today's doses, as one line that opens; open by itself when an order is due within 2 days. */}
      {refills.length || lowStock.length ? (
        <details open={refills.some((r) => r.orderBy !== null && r.orderBy <= addDays(today, 2))} className="group rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--border)] [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
            <span aria-hidden className="text-lg">💊</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t("Refills")}</span>
              <span className="block truncate text-[13px] text-fg-muted">
                {refills.length ? t("{n} to reorder · first by {date}", { n: refills.length, date: refills[0].orderBy ? shortDate(refills[0].orderBy) : "—" }) : t("{n} running low", { n: lowStock.length })}
              </span>
            </span>
            <span aria-hidden className="text-fg-muted transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="space-y-3 px-3 pb-3">
      {refills.length ? <RefillList items={refills} person={session.subject.display_name} /> : null}
      {lowStock.length && !refills.length ? (
        <Notice tone="danger">
          ⚠️ {t("Running low:")}{" "}
          {lowStock.map(({ m, r }, i) => (
            <span key={m.id}>
              {i ? ", " : ""}
              <strong>{m.name}</strong> ({r!.stock} left{r!.daysLeft !== null ? `, ~${r!.daysLeft} days` : ""})
            </span>
          ))}
          . {t("Restock from the Medicines tab.")}
        </Notice>
      ) : null}

          </div>
        </details>
      ) : null}

      {upcoming.length ? (
        <Card>
          <h2 className="mb-2 font-semibold">{t("Starting later")}</h2>
          <ul className="divide-y divide-border">
            {upcoming.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-medium">{m.name}</span> {m.strength ? <span className="text-fg-muted">{m.strength}</span> : null}
                </span>
                <Badge>{t("starts {date}", { date: shortDate(m.start_date) })}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
