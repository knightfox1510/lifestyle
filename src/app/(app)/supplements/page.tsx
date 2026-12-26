import { getSession } from "@/lib/session";
import { PillLookPicker } from "@/components/pill-look-picker";
import { lastNDays, addDays, localDate, localTime, shortDate, todayIn } from "@/lib/dates";
import { describeRepeat, isDueOn, nextDueOn } from "@/modules/schedule";
import { supplementRefill, supplementRepeat, timingTimes } from "@/modules/supplements/meta";
import { ItemMenu } from "@/components/item-menu";
import { SupplementScheduleEdit } from "./schedule-edit";
import { Badge, Card, EmptyState } from "@/components/ui";
import type { Supplement, SupplementLog } from "@/lib/types";
import { TIMING_LABEL } from "@/modules/supplements/meta";
import { SupplementChecklist } from "./checklist";
import { AddSupplementForm } from "./add-form";
import { deleteSupplement, setSupplementActive, setSupplementAi, setSupplementAlarm, updateSupplement } from "./actions";
import { SupplementDayCell } from "./day-cell";
import { EditRecord } from "@/components/edit-record";
import { SUPPLEMENT_TIMINGS } from "@/lib/types";
import { SupplementNutrientsEditor } from "./nutrients-editor";
import { NUTRIENT_META, formatNutrient, type NutrientKey } from "@/modules/nutrition/nutrients";
import { getT } from "@/lib/i18n/server";
import { FamilyAlert } from "@/components/family-alert/family-alert";
import { familyAlerts } from "@/components/family-alert/load";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Supplements" };

export default async function SupplementsPage() {
  const session = await getSession();
  const t = await getT(session);
  const ownerId = session.subject.user_id;
  const canWrite = session.accessTo("supplements", ownerId) === "write";
  const isOwner = ownerId === session.userId;
  const today = todayIn(session.profile.timezone);
  const days = lastNDays(today, 14);

  const [{ data: supData }, { data: logData }] = await Promise.all([
    session.supabase.from("supplements").select("*").eq("owner_id", ownerId).order("sort"),
    session.supabase.from("supplement_logs").select("*").eq("owner_id", ownerId).gte("log_date", addDays(today, -29)),
  ]);
  const all = (supData ?? []) as (Supplement & { created_at: string })[];
  const tz = session.profile.timezone;
  const repeatOf = (x: Supplement & { created_at: string }) => supplementRepeat(x, (iso) => localDate(iso, tz));
  const dueOn = (x: Supplement & { created_at: string }, d: string) => isDueOn(repeatOf(x), d);
  const activeAll = all.filter((s) => s.active);
  // Today's checklist is only what's due today; the rest say when they're next due.
  const active = activeAll.filter((s) => dueOn(s, today));
  const notToday = activeAll.filter((s) => !dueOn(s, today));
  const logs = (logData ?? []) as SupplementLog[];
  const takenToday = logs.filter((l) => l.log_date === today).map((l) => l.supplement_id);
  const has = (id: string, d: string) => logs.some((l) => l.supplement_id === id && l.log_date === d);
  // Taken on how many of the days it was due (last 30 days, not counting today).
  const pct30 = (id: string) => {
    const x = all.find((s) => s.id === id)!;
    const due = lastNDays(addDays(today, -1), 30).filter((d) => dueOn(x, d));
    return due.length ? Math.round((due.filter((d) => has(id, d)).length / due.length) * 100) : 0;
  };

  const paused = all.filter((s) => !s.active);
  const fam = await familyAlerts(session, ownerId, "supplement");
  const stackCard = (s: Supplement & { created_at: string }) => {
    const n = Object.entries(s.nutrients ?? {}).filter(([, v]) => Number(v) > 0);
    const due = days.filter((d) => dueOn(s, d) && d < today);
    const takenDays = due.filter((d) => has(s.id, d)).length;
    const left = s.active && s.stock_count !== null ? supplementRefill(s.stock_count, Array.from({ length: 60 }, (_, i) => addDays(today, i)).filter((d) => dueOn(s, d)), today) : null;
    return (
      <li key={s.id}>
        <Card className={s.active ? "space-y-2.5" : "space-y-2.5 opacity-70"}>
          <div className="flex items-start gap-2.5">
            <PillLookPicker kind="supplement" id={s.id} ownerId={ownerId} shape={(s as { pill_shape?: string | null }).pill_shape ?? null} color={(s as { pill_color?: string | null }).pill_color ?? null} canEdit={canWrite} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{s.name} {s.dose ? <span className="font-normal text-fg-muted">{s.dose}</span> : null}</p>
              <p className="text-xs text-fg-muted">{[t(TIMING_LABEL[s.timing]), describeRepeat(repeatOf(s))].join(" · ")}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {left ? <Badge tone={left.low ? "danger" : "neutral"}>{s.stock_count} left{left.daysLeft !== null ? ` · ~${left.daysLeft}d` : ""}</Badge> : null}
                {!s.include_in_ai ? <Badge>hidden from AI</Badge> : null}
              </div>
              {s.active ? <div className="mt-1"><FamilyAlert kind="supplement" itemId={s.id} itemName={s.name} people={fam.people} watches={fam.watches} /></div> : null}
            </div>
            {canWrite ? (
              <span className="flex shrink-0 items-center">
                <SupplementScheduleEdit id={s.id} ownerId={ownerId} daysOfWeek={s.days_of_week ?? null} every={s.repeat_every_days ?? null} start={repeatOf(s).start} today={today} />
                <EditRecord
                  fields={[
                    { name: "name", label: "Name", type: "text", maxLength: 120 },
                    { name: "dose", label: "Dose", type: "text", maxLength: 60 },
                    { name: "timing", label: "When", type: "select", options: SUPPLEMENT_TIMINGS.map((x) => ({ value: x, label: TIMING_LABEL[x] })) },
                    { name: "stock_count", label: "In stock", type: "number", min: 0, step: 1 },
                  ]}
                  values={{ name: s.name, dose: s.dose, timing: s.timing, stock_count: s.stock_count }}
                  onSave={updateSupplement.bind(null, s.id, ownerId)}
                />
                <ItemMenu label={s.name}>
                  <ActionForm action={setSupplementActive.bind(null, s.id, ownerId, !s.active)}>
                    <button>{s.active ? t("Pause") : t("Resume")}</button>
                  </ActionForm>
                  <ActionForm action={setSupplementAlarm.bind(null, s.id, ownerId, s.ring_alarm === false)}>
                    <button>{s.ring_alarm === false ? t("Ring as a phone alarm") : t("Don't ring as a phone alarm")}</button>
                  </ActionForm>
                  <ActionForm action={setSupplementAi.bind(null, s.id, ownerId, !s.include_in_ai)}>
                    <button>{s.include_in_ai ? t("Hide from AI") : t("Use in AI")}</button>
                  </ActionForm>
                  {isOwner ? (
                    <ActionForm action={deleteSupplement.bind(null, s.id)}>
                      <button className="text-danger" aria-label={`Delete ${s.name}`}>{t("Delete")}</button>
                    </ActionForm>
                  ) : null}
                </ItemMenu>
              </span>
            ) : null}
          </div>
          {/* The last 14 days as a full-width strip: a box for each day it was due, a dot when it wasn't. */}
          <div>
            <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-0.5">
              {days.map((d) => (
                <div key={d} className="grid place-items-center" title={`${shortDate(d)}: ${has(s.id, d) ? "taken" : dueOn(s, d) ? "not taken" : "not due"}`}>
                  {!has(s.id, d) && !dueOn(s, d) ? (
                    <span className="inline-block size-5 text-center text-xs leading-5 text-fg-muted">·</span>
                  ) : canWrite ? (
                    <SupplementDayCell supplementId={s.id} ownerId={ownerId} date={d} taken={has(s.id, d)} label={`${s.name}, ${shortDate(d)}`} />
                  ) : (
                    <span className={`inline-block size-4 rounded ${has(s.id, d) ? "bg-accent" : "bg-surface-2 ring-1 ring-border"}`} />
                  )}
                </div>
              ))}
            </div>
            <p className="mt-1 flex justify-between text-[11px] text-fg-muted">
              <span>{shortDate(days[0])}</span>
              <span>{[due.length ? t("{n} of {total} days", { n: takenDays, total: due.length }) : null, `${t("30 days")} ${pct30(s.id)}%`].filter(Boolean).join(" · ")}</span>
              <span>{t("Today")}</span>
            </p>
          </div>
          {/* What's in each dose: counted in your vitamins & minerals on days you tick it. Out of the way until wanted. */}
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-xs text-fg-muted [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1 truncate">
                {n.length
                  ? n.map(([k, v]) => `${t(NUTRIENT_META[k as NutrientKey]?.label ?? k)} ${formatNutrient(k as NutrientKey, Number(v))}`).join(" · ")
                  : canWrite ? t("What's in it? (optional, for your nutrients)") : null}
              </span>
              {n.length || canWrite ? <span aria-hidden className="transition-transform group-open:rotate-90">›</span> : null}
            </summary>
            {canWrite ? (
              <div className="mt-3">
                <SupplementNutrientsEditor id={s.id} ownerId={ownerId} name={s.name} initial={s.nutrients} initialServing={s.serving_label} />
              </div>
            ) : null}
          </details>
        </Card>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      {activeAll.length === 0 ? (
        <EmptyState title="Your stack is empty">Add supplements like Whey, Creatine, Magnesium Glycinate, D3+K2 or Melatonin.</EmptyState>
      ) : (
        <Card tone="green">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Today</h2>
            <span className="text-sm text-fg-muted">
              {takenToday.filter((id) => active.some((s) => s.id === id)).length}/{active.length}
            </span>
          </div>
          {active.length ? (
            <SupplementChecklist supplements={active} takenIds={takenToday} ownerId={ownerId} date={today} canWrite={canWrite} times={timingTimes(session.profile.supplement_times)} now={localTime(new Date(), tz)} />
          ) : (
            <p className="text-sm text-fg-muted">Nothing due today.</p>
          )}
          {notToday.length ? (
            <p className="mt-3 text-xs text-fg-muted">
              Not today: {notToday.map((x) => `${x.name} (next ${shortDate(nextDueOn(repeatOf(x), today) ?? today)})`).join(", ")}
            </p>
          ) : null}
        </Card>
      )}

      {canWrite ? <AddSupplementForm ownerId={ownerId} today={today} startOpen={all.length === 0} /> : null}

      {activeAll.length ? (
        <section className="space-y-2" aria-label="Your stack">
          <h2 className="px-1 font-semibold">{t("Your stack")} <span className="text-[13px] font-normal text-fg-muted">· {t("last 14 days")}</span></h2>
          <ul className="space-y-3">{activeAll.map((s) => stackCard(s))}</ul>
        </section>
      ) : null}
      {paused.length ? (
        <details className="group rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--border)] [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold">
            <span className="flex-1">{t("Paused ({n})", { n: paused.length })}</span>
            <span aria-hidden className="text-fg-muted transition-transform group-open:rotate-90">›</span>
          </summary>
          <ul className="space-y-3 px-3 pb-3">{paused.map((s) => stackCard(s))}</ul>
        </details>
      ) : null}
    </div>
  );
}
