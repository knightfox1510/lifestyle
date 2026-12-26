import { getSession } from "@/lib/session";
import { PillLookPicker } from "@/components/pill-look-picker";
import { Badge, Card, buttonClass } from "@/components/ui";
import type { Medicine } from "@/lib/types";
import { doseLabel, refillInfo } from "@/modules/medicines/logic";
import { describeCycle } from "@/modules/medicines/cycle";
import { describeRepeat, nextDueOn } from "@/modules/schedule";
import { formatDate } from "@/modules/medical/meta";
import { MedicineForm } from "./medicine-form";
import { restockMedicine, setMedicineActive } from "../actions";
import { shortDate, todayIn } from "@/lib/dates";
import { DeleteMedicineButton } from "./delete-button";
import { ItemMenu } from "@/components/item-menu";
import { PillIcon } from "@/components/pill-icon";
import { getT } from "@/lib/i18n/server";
import { FamilyAlert } from "@/components/family-alert/family-alert";
import { familyAlerts } from "@/components/family-alert/load";

export const metadata = { title: "Manage medicines" };

export default async function ManageMedicinesPage({ searchParams }: PageProps<"/medicines/manage">) {
  const session = await getSession();
  const ownerId = session.subject.user_id;
  const canWrite = session.accessTo("medicines", ownerId) === "write";
  const isOwner = ownerId === session.userId;
  const { edit } = await searchParams;
  const today = todayIn(session.profile.timezone);

  const { data } = await session.supabase
    .from("medicines")
    .select("*")
    .eq("owner_id", ownerId)
    .order("active", { ascending: false })
    .order("name");
  const meds = (data ?? []) as Medicine[];
  const editing = typeof edit === "string" ? meds.find((m) => m.id === edit) : undefined;
  const current = meds.filter((m) => m.active);
  const stopped = meds.filter((m) => !m.active);
  const t = await getT(session);
  const fam = await familyAlerts(session, ownerId, "medicine");

  return (
    <div className="space-y-4">
      {canWrite ? (
        <MedicineForm
          key={editing?.id ?? "new"}
          ownerId={ownerId}
          medicine={editing}
          today={today}
          timelineAvailable={session.isModuleEnabled("medical_records")}
        />
      ) : null}

      <ul className="space-y-3">
        {current.map((m) => {
          const r = refillInfo(m);
          return (
            <li key={m.id}>
              <Card>
                <div className="flex items-start gap-2.5">
                  <PillLookPicker kind="medicine" id={m.id} ownerId={ownerId} shape={(m as { pill_shape?: string | null }).pill_shape ?? null} color={(m as { pill_color?: string | null }).pill_color ?? null} canEdit={canWrite} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {m.name} {m.strength ? <span className="font-normal text-fg-muted">{m.strength}</span> : null}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {m.dose_steps && m.dose_steps.length >= 2 ? describeCycle(m.dose_steps, m.dose_unit, m.dose_steps_repeat !== false) : doseLabel(m)} · {m.times.length ? m.times.join(", ") : "as needed"}{m.weekend_times?.length ? ` (weekends ${m.weekend_times.join(", ")})` : ""}
                      {m.times.length && (m.days_of_week || m.repeat_every_days) ? ` · ${describeRepeat({ days_of_week: m.days_of_week, repeat_every_days: m.repeat_every_days })}${m.repeat_every_days ? `, next ${shortDate(nextDueOn({ days_of_week: null, repeat_every_days: m.repeat_every_days, start: m.start_date }, today) ?? today)}` : ""}` : ""}
                      {m.end_date ? ` · until ${formatDate(m.end_date)}` : ""}
                    </p>
                    {m.ingredients ? <p className="text-xs text-fg-muted">Contains: {m.ingredients}</p> : null}
                    {m.reason || m.prescribed_by ? (
                      <p className="text-xs text-fg-muted">{[m.reason && `For ${m.reason}`, m.prescribed_by && `Dr: ${m.prescribed_by}`].filter(Boolean).join(" · ")}</p>
                    ) : null}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {m.start_date > today ? <Badge tone="accent">starts {shortDate(m.start_date)}</Badge> : m.end_date && m.end_date < today ? <Badge>ended</Badge> : null}
                      {r ? <Badge tone={r.low ? "danger" : "neutral"}>{r.stock} in stock{r.daysLeft !== null ? ` · ~${r.daysLeft}d` : ""}</Badge> : null}
                      {!m.include_in_ai ? <Badge>hidden from AI</Badge> : null}
                      {m.nutrients && Object.keys(m.nutrients).length ? <Badge tone="accent">counts in nutrients</Badge> : null}
                    </div>
                    <div className="mt-1"><FamilyAlert kind="medicine" itemId={m.id} itemName={m.name} people={fam.people} watches={fam.watches} /></div>
                  </div>
                  {canWrite ? (
                    <ItemMenu label={m.name}>
                      <a href={`/medicines/manage?edit=${m.id}`}>{t("Edit")}</a>
                      <form action={setMedicineActive.bind(null, m.id, ownerId, false)}>
                        <button>{t("Stop taking")}</button>
                      </form>
                      {isOwner || m.created_by === session.userId ? <div data-keep-open><DeleteMedicineButton id={m.id} ownerId={ownerId} name={m.name} /></div> : null}
                    </ItemMenu>
                  ) : null}
                </div>
                {canWrite && m.stock_count !== null ? (
                  <form action={restockMedicine.bind(null, m.id, ownerId)} className="mt-2 flex items-center gap-1 pl-[46px]">
                    <input name="amount" type="number" min={1} max={10000} placeholder="+qty" aria-label="Restock quantity" className="h-8 w-20 rounded-lg border border-border bg-surface px-2 text-sm" />
                    <button className={buttonClass("ghost", "sm")}>Restock</button>
                  </form>
                ) : null}
              </Card>
            </li>
          );
        })}
      </ul>

      {/* Stopped medicines: folded away, one short line each, so the list stays about what's taken now. */}
      {stopped.length ? (
        <details className="group rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--border)] [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold">
            <span className="flex-1">{t("Stopped ({n})", { n: stopped.length })}</span>
            <span aria-hidden className="text-fg-muted transition-transform group-open:rotate-90">›</span>
          </summary>
          <ul className="divide-y divide-border px-4 pb-2">
            {stopped.map((m) => (
              <li key={m.id} className="flex items-center gap-2.5 py-2">
                <span className="shrink-0 opacity-70"><PillIcon shape={(m as { pill_shape?: string | null }).pill_shape} color={(m as { pill_color?: string | null }).pill_color} size={24} /></span>
                <span className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-medium">{m.name}</span> {m.strength ? <span className="text-fg-muted">{m.strength}</span> : null}
                </span>
                {canWrite ? (
                  <>
                    <form action={setMedicineActive.bind(null, m.id, ownerId, true)}>
                      <button className={buttonClass("ghost", "sm")}>{t("Resume")}</button>
                    </form>
                    <ItemMenu label={m.name}>
                      <a href={`/medicines/manage?edit=${m.id}`}>{t("Edit")}</a>
                      {isOwner || m.created_by === session.userId ? <div data-keep-open><DeleteMedicineButton id={m.id} ownerId={ownerId} name={m.name} /></div> : null}
                    </ItemMenu>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
