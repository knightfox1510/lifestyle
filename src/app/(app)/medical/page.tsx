import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { Badge, Card, EmptyState, cx } from "@/components/ui";
import { CATEGORY_META, formatDate, formatRange } from "@/modules/medical/meta";
import { MEDICAL_CATEGORIES, type MedicalCategory, type MedicalEvent } from "@/lib/types";
import { AddEventForm } from "./add-event-form";
import { endMedicalEvent, setEventIncludeInAi } from "./actions";
import { EventActions } from "./record-actions";
import { todayIn } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Medical timeline" };

export default async function MedicalTimelinePage({ searchParams }: PageProps<"/medical">) {
  const session = await getSession();
  const t = await getT(session);
  const ownerId = session.subject.user_id;
  const canWrite = session.accessTo("medical_records", ownerId) === "write";
  const isOwner = ownerId === session.userId;
  const { category } = await searchParams;
  const filter = MEDICAL_CATEGORIES.includes(category as MedicalCategory) ? (category as MedicalCategory) : null;

  const canMeds = session.isModuleEnabled("medicines") && session.accessTo("medicines", ownerId) !== "none";
  const canSupps = session.isModuleEnabled("supplements") && session.accessTo("supplements", ownerId) !== "none";
  const [{ data: medRows }, { data: suppRows }] = await Promise.all([
    canMeds ? session.supabase.from("medicines").select("name, strength, dose_amount, dose_unit, times, end_date, active").eq("owner_id", ownerId).eq("active", true) : Promise.resolve({ data: [] }),
    canSupps ? session.supabase.from("supplements").select("name, active").eq("owner_id", ownerId).eq("active", true) : Promise.resolve({ data: [] }),
  ]);
  const { data } = await session.supabase
    .from("medical_events")
    .select("*")
    .eq("owner_id", ownerId)
    .order("start_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  const all = (data ?? []) as MedicalEvent[];
  const events = filter ? all.filter((e) => e.category === filter) : all;
  const byId = new Map(all.map((e) => [e.id, e]));

  const today = todayIn(session.profile.timezone);
  const allergies = all.filter((e) => e.category === "allergy");
  const conditions = all.filter((e) => e.category === "condition" && (e.ongoing || !e.end_date));
  // What you take now: Medicines and Supplements (kept up to date there), then any course typed into this timeline.
  const fromMeds = ((medRows ?? []) as { name: string; strength: string | null; dose_amount: number; dose_unit: string; times: string[]; end_date: string | null }[])
    .filter((m) => !m.end_date || m.end_date >= today)
    .map((m) => [m.name, m.strength, `${m.dose_amount} ${m.dose_unit}`, m.times.length ? `${m.times.length}× ${t("a day")}` : null].filter(Boolean).join(" · "));
  const fromSupps = ((suppRows ?? []) as { name: string }[]).map((x) => `${x.name} · ${t("supplement")}`);
  const typed = all.filter((e) => e.category === "medication" && (e.ongoing || (e.end_date ?? "") >= today));
  const seen = new Set([...fromMeds, ...fromSupps].map((x) => x.split(" · ")[0].toLowerCase()));
  const currentMeds = [...fromMeds, ...fromSupps, ...typed.filter((e) => !seen.has(e.title.toLowerCase())).map((e) => [e.title, e.dosage, e.frequency].filter(Boolean).join(" · "))];
  const relatable = all.filter((e) => ["illness", "condition", "symptom", "injury", "surgery"].includes(e.category)).slice(0, 50);

  const relatableOptions = relatable.map((e) => ({ id: e.id, label: `${e.title} (${formatDate(e.start_date)})` }));

  const byYear = new Map<string, MedicalEvent[]>();
  for (const e of events) {
    const y = e.start_date.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) ?? []), e]);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0 [&_li]:break-words">
        <SummaryCard title={t("Allergies")} tone="danger" items={allergies.map((e) => e.title)} empty={t("None recorded")} more={(n) => t("+{n} more", { n })} />
        <SummaryCard title={t("Ongoing conditions")} items={conditions.map((e) => e.title)} empty={t("None recorded")} more={(n) => t("+{n} more", { n })} />
        <SummaryCard
          title={t("Current medicines")}
          items={currentMeds}
          empty={t("None recorded")}
          more={(n) => t("+{n} more", { n })}
        />
      </div>

      {canWrite ? (
        <AddEventForm
          ownerId={ownerId}
          relatable={relatableOptions}
        />
      ) : null}

      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        <FilterChip href="/medical" active={!filter} label={t("All")} />
        {MEDICAL_CATEGORIES.map((c) => (
          <FilterChip
            key={c}
            href={`/medical?category=${c}`}
            active={filter === c}
            label={`${CATEGORY_META[c].icon} ${t(CATEGORY_META[c].label)}`}
          />
        ))}
      </div>

      {events.length === 0 ? (
        <EmptyState title={filter ? t("Nothing in this category yet") : t("No entries yet")}>
          {t("Add past surgeries, a recent cold, medicines you took, or upload hospital papers and let AI fill the timeline.")}
        </EmptyState>
      ) : (
        [...byYear.entries()].map(([year, items]) => (
          <section key={year}>
            <h2 className="mb-2 text-sm font-semibold text-fg-muted">{year}</h2>
            <ol className="relative space-y-3 border-l border-border pl-5">
              {items.map((e) => (
                <li key={e.id} className="relative">
                  <span
                    aria-hidden
                    className="absolute -left-[31px] top-3 flex size-5 items-center justify-center rounded-full bg-surface text-xs ring-1 ring-border"
                  >
                    {CATEGORY_META[e.category].icon}
                  </span>
                  <Card className="!p-3.5">
                    {/* The item's actions sit in its top-right corner (a ⋯ menu), the rest of the card is its content. */}
                    <div className="flex items-start gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium">{e.title}</p>
                        <p className="text-xs text-fg-muted">
                          {t(CATEGORY_META[e.category].label)} · {formatRange(e.start_date, e.end_date, e.ongoing)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {e.severity ? <Badge tone={e.severity === "severe" ? "danger" : "warn"}>{t(e.severity)}</Badge> : null}
                        {e.ongoing ? <Badge tone="accent">{t("ongoing")}</Badge> : null}
                        {e.source === "ai_extracted" ? <Badge>{t("from papers")}</Badge> : null}
                        {!e.include_in_ai ? <Badge>{t("hidden from AI")}</Badge> : null}
                      </div>
                    </div>
                    <div className="-mr-1.5 -mt-1 shrink-0">
                    {canWrite ? (
                      <EventActions event={e} ownerId={ownerId} relatable={relatableOptions} canDelete={isOwner || e.created_by === session.userId}>
                        <ActionForm action={setEventIncludeInAi.bind(null, e.id, ownerId, !e.include_in_ai)}>
                          <button>{e.include_in_ai ? t("Hide from AI") : t("Use in AI")}</button>
                        </ActionForm>
                        {e.ongoing ? (
                          <ActionForm action={endMedicalEvent.bind(null, e.id, ownerId)}>
                            <button>{t("Mark ended today")}</button>
                          </ActionForm>
                        ) : null}
                      </EventActions>
                    ) : null}
                    </div>
                    </div>
                    {e.dosage || e.frequency ? (
                      <p className="mt-2 text-sm">💊 {[e.dosage, e.frequency].filter(Boolean).join(" · ")}</p>
                    ) : null}
                    {e.related_event_id && byId.get(e.related_event_id) ? (
                      <p className="mt-1 text-sm text-fg-muted">{t("For: {what}", { what: byId.get(e.related_event_id)!.title })}</p>
                    ) : null}
                    {e.details ? <p className="mt-2 whitespace-pre-line text-sm text-fg-muted">{e.details}</p> : null}
                    {e.document_id ? (
                      <Link href={`/medical/documents#${e.document_id}`} className="mt-2 inline-block text-xs text-accent underline">
                        {t("Source document")}
                      </Link>
                    ) : null}
                  </Card>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}

function SummaryCard({ title, items, empty, tone, more }: { title: string; items: string[]; empty: string; tone?: "danger"; more: (n: number) => string }) {
  return (
    <Card className={cx("!p-3.5", tone === "danger" && items.length > 0 && "border-danger/40")}>
      <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{title}</p>
      {items.length ? (
        <ul className="mt-1.5 space-y-0.5 text-sm">
          {items.slice(0, 6).map((t, i) => (
            <li key={i} className="truncate">{t}</li>
          ))}
          {items.length > 6 ? <li className="text-xs text-fg-muted">{more(items.length - 6)}</li> : null}
        </ul>
      ) : (
        <p className="mt-1.5 text-sm text-fg-muted">{empty}</p>
      )}
    </Card>
  );
}

function FilterChip({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={cx(
        "whitespace-nowrap rounded-full border px-3 py-1 text-xs",
        active ? "border-accent bg-accent-soft font-medium text-accent" : "border-border text-fg-muted hover:bg-surface-2",
      )}
    >
      {label}
    </Link>
  );
}
