import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { Card, EmptyState } from "@/components/ui";
import { Block, ScreenHero, StatChips } from "@/components/blocks";
import { PhotoCompare } from "@/components/body/photo-compare";
import { recapHeadline } from "@/modules/body/monthly";
import { loadMonthRecap, shiftMonth } from "@/lib/body-recap";
import { RecapNote } from "@/components/body/recap-note";
import { MonthStory } from "@/components/body/month-story";
import { storySlides } from "@/modules/body/story";
import { prEvents, type LiftRow } from "@/modules/body/records";
import { proteinTarget } from "@/modules/body/recomp";

export const metadata = { title: "Monthly body recap" };

const shift = shiftMonth;

export default async function RecapPage({ searchParams }: PageProps<"/body/recap">) {
  const session = await getSession();
  const t = await getT(session);
  const ownerId = session.subject.user_id;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const { month: mp } = await searchParams;
  const thisMonth = today.slice(0, 7);
  const month = typeof mp === "string" && /^\d{4}-\d{2}$/.test(mp) && mp <= thisMonth ? mp : thisMonth;
  const lang = `${session.profile.language ?? "en"}-IN`;
  const from = `${month}-01`, to = `${shift(month, 1)}-01`;
  const isSelf = ownerId === session.userId;
  const fitOn = session.isModuleEnabled("fitness") && session.accessTo("fitness", ownerId) !== "none";
  const foodOn = session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) !== "none";
  const [{ recap: r, sets, weights, proteinPerDay }, { data: ph }, { data: hist }, { data: ng }] = await Promise.all([
    loadMonthRecap(session, ownerId, month),
    isSelf ? session.supabase.from("progress_photos").select("taken_on, pose, path, weight_kg").eq("owner_id", ownerId).eq("pose", "front").gte("taken_on", from).lt("taken_on", to).order("taken_on") : Promise.resolve({ data: [] }),
    // Records need every weighted set up to the month's end (a record is against all of history).
    fitOn ? session.supabase.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", ownerId).not("weight_kg", "is", null).lt("performed_on", to).order("performed_on").limit(20000) : Promise.resolve({ data: [] }),
    foodOn ? session.supabase.from("nutrition_goals").select("protein_g").eq("owner_id", ownerId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const photos = (ph ?? []) as { taken_on: string; path: string; weight_kg: number | null }[];
  const pair = photos.length >= 2 ? [photos[0], photos.at(-1)!] : null;
  const urls = pair ? ((await session.supabase.storage.from("body-photos").createSignedUrls(pair.map((p) => p.path), 3600)).data ?? []) : [];
  const monthName = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`));
  const head = recapHeadline(r);
  const HEAD = {
    recomp: { tone: "green" as const, title: t("Fat down, muscle kept") },
    lost: { tone: "green" as const, title: t("Weight came down") },
    held: { tone: "yellow" as const, title: t("A month of holding steady") },
    gained: { tone: "orange" as const, title: t("Weight went up") },
    early: { tone: "lilac" as const, title: t("Not enough weigh-ins yet") },
  }[head];
  const pTarget = (ng as { protein_g: number | null } | null)?.protein_g ?? (r.weight ? proteinTarget(r.weight.end) : null);
  const slides = storySlides({
    recap: r,
    headline: head,
    weights,
    sets,
    records: prEvents(((hist ?? []) as LiftRow[]).map((x) => ({ ...x, weight_kg: x.weight_kg === null ? null : Number(x.weight_kg) }))),
    protein: proteinPerDay.length ? { perDay: proteinPerDay, target: pTarget } : null,
    photos: Boolean(pair),
  });
  const signed = (n: number | undefined) => (n === undefined ? "–" : `${n > 0 ? "+" : ""}${n}`);
  const fmt = (d: string) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link href={`/body/recap?month=${shift(month, -1)}`} className="pressable grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label={t("Previous month")}><ChevronLeft className="size-4" aria-hidden /></Link>
        <p className="text-[14px] font-semibold">{monthName}</p>
        {month < thisMonth ? <Link href={`/body/recap?month=${shift(month, 1)}`} className="pressable grid size-9 place-items-center rounded-full hover:bg-surface-2" aria-label={t("Next month")}><ChevronRight className="size-4" aria-hidden /></Link> : <span className="size-9" aria-hidden />}
      </div>
      <ScreenHero inline scene="peaks" kicker={t("How your body changed · {month}", { month: monthName })} title={HEAD.title} height={150} />
      {isSelf && slides.length > 2 ? <MonthStory slides={slides} monthName={monthName} headline={HEAD.title} photos={pair && urls.every((u) => u.signedUrl) ? { before: { url: urls[0].signedUrl!, label: fmt(pair[0].taken_on) }, after: { url: urls[1].signedUrl!, label: fmt(pair[1].taken_on) } } : null} /> : null}
      <StatChips
        items={[
          { tone: "blue", value: r.weight ? signed(r.weight.change) : "–", label: t("kg weight") },
          { tone: "green", value: r.lean ? signed(r.lean.change) : "–", label: t("kg lean") },
          { tone: "orange", value: r.waist ? signed(r.waist.change) : "–", label: t("cm waist") },
          { tone: "lilac", value: String(r.liftDays), label: t("lifting days") },
        ]}
      />
      {r.weight ? (
        <Block tone={HEAD.tone}>
          <p className="text-[14px]">{t("{start} kg on the first weigh-in, {end} kg on the last.", { start: r.weight.start, end: r.weight.end })}{r.bodyFat ? ` ${t("Body fat {start}% → {end}%.", { start: r.bodyFat.start, end: r.bodyFat.end })}` : ""}{r.lean ? ` ${t("Lean mass {start} → {end} kg.", { start: r.lean.start, end: r.lean.end })}` : ""}</p>
        </Block>
      ) : (
        <EmptyState title={t("Weigh in twice a month")}>{t("Two weigh-ins in a month, ideally with body fat or waist, and this page shows what changed.")}</EmptyState>
      )}
      {isSelf && (r.weight || r.sets) ? <RecapNote month={month} /> : null}
      {r.lifts.length ? (
        <Card className="space-y-1">
          <h2 className="text-[13px] font-semibold">{t("Lifts, early vs late in the month (estimated 1RM)")}</h2>
          <ul className="divide-y divide-border">
            {r.lifts.map((l) => (
              <li key={l.name} className="flex items-center justify-between gap-3 py-2 text-[14px]">
                <span>{l.name}</span>
                <span className="tabular-nums"><span className="text-fg-muted">{l.start} → </span><b>{l.end} kg</b> <span className={l.change >= 0 ? "text-accent" : "text-danger"}>{signed(l.change)}</span></span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {pair && urls.every((u) => u.signedUrl) ? (
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">{t("This month, front")}</h2>
          <PhotoCompare before={{ url: urls[0].signedUrl!, label: fmt(pair[0].taken_on) }} after={{ url: urls[1].signedUrl!, label: fmt(pair[1].taken_on) }} />
        </Card>
      ) : isSelf ? (
        <p className="text-[12px] text-fg-muted"><Link href="/body/photos" className="underline">{t("Add a front photo at the start and end of the month to see them side by side here.")}</Link></p>
      ) : null}
    </div>
  );
}
