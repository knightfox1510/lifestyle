import { getSession } from "@/lib/session";
import { addDays, shortDate, shortDay, todayIn } from "@/lib/dates";
import { Card, EmptyState, cx } from "@/components/ui";
import { ColumnChart } from "@/components/charts";
import { PRIVATE_META, alcoholGramsOf, detailLabel, drinksFromFood, drinksOf, drinksPerWeek, entryIcon, summarise, type PrivateLog } from "@/modules/private-log/meta";
import { alcoholEffects, weekBand } from "@/modules/alcohol/effects";
import { localDate } from "@/lib/dates";
import { weekStartOf } from "@/modules/fitness/goals";
import { AlcoholAiToggle, DeleteEntry, QuickLog } from "./quick-log";
import { Badge } from "@/components/ui";
import { loadPatternDays } from "@/lib/patterns-data";
import { findPatterns } from "@/modules/patterns";
import { SettingsText } from "@/components/settings-text";

export const metadata = { title: "Private log" };

function Totals({ title, s }: { title: string; s: ReturnType<typeof summarise> }) {
  const alcohol = s.by.find((b) => b.kind === "alcohol");
  return (
    <Card className="space-y-2 !p-4">
      <p className="text-sm font-semibold">{title}</p>
      {s.by.length ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {s.by.map((b) => (
            <li key={b.kind} className="rounded-xl bg-surface-2/60 px-3 py-2">
              <p className="text-xs text-fg-muted">{PRIVATE_META[b.kind].icon} {PRIVATE_META[b.kind].label}</p>
              <p className="text-lg font-semibold tabular-nums">
                {b.kind === "alcohol" ? `${b.amount} drinks` : b.kind === "smoking" ? `${b.amount}` : `${b.entries}×`}
              </p>
              {b.kind === "alcohol" || b.entries !== b.days ? <p className="text-xs text-fg-muted">on {b.days} day{b.days === 1 ? "" : "s"}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">Nothing logged.</p>
      )}
      {alcohol || s.span >= 7 ? <p className="text-xs text-fg-muted">{s.alcoholFreeDays} of {s.span} days alcohol-free</p> : null}
    </Card>
  );
}

export default async function PrivatePage() {
  const session = await getSession();
  const ownerId = session.subject.user_id;
  const isSelf = ownerId === session.userId;
  const today = todayIn(session.profile.timezone);
  const monday = weekStartOf(today);
  const { data, error } = await session.supabase
    .from("private_logs")
    .select("id, owner_id, kind, detail, amount, occurred_on, notes, created_at, volume_ml, abv, alcohol_g, kcal, mixer")
    .eq("owner_id", ownerId)
    .gte("occurred_on", addDays(monday, -77))
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    return <Card><p className="text-sm">The private log needs the latest database update: run <code>supabase/setup/update-existing-database.sql</code> in the Supabase SQL Editor.</p></Card>;
  }
  const tz = session.profile.timezone;
  const can = (m: string) => session.isModuleEnabled(m) && session.accessTo(m, ownerId) !== "none";
  const none = Promise.resolve({ data: null });
  const [food, weight, meds, lifts, workouts] = await Promise.all([
    // Drinks logged in Food count here too (marked "From Food"); only with access to that food diary.
    can("food_diary") ? session.supabase.from("food_entries").select("id, description, calories, eaten_at, created_at").eq("owner_id", ownerId).gte("eaten_at", `${addDays(monday, -78)}T00:00:00Z`).order("eaten_at", { ascending: false }).limit(3000) : none,
    isSelf && can("body_recomp") ? session.supabase.from("body_metrics").select("weight_kg").eq("owner_id", ownerId).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle() : none,
    isSelf && can("medicines") ? session.supabase.from("medicines").select("name").eq("owner_id", ownerId).eq("active", true) : none,
    isSelf && can("fitness") ? session.supabase.from("strength_sets").select("performed_on").eq("owner_id", ownerId).gte("performed_on", addDays(today, -1)).limit(1) : none,
    isSelf && can("fitness") ? session.supabase.from("workout_logs").select("performed_on").eq("owner_id", ownerId).gte("performed_on", addDays(today, -1)).limit(1) : none,
  ]);
  const fromFood = drinksFromFood(((food.data ?? []) as { id: string; description: string; calories: number | null; eaten_at: string; created_at: string }[]).map((f) => ({ ...f, day: localDate(f.eaten_at, tz) })).filter((f) => f.day >= addDays(monday, -77)), ownerId);
  const logs = [...((data ?? []) as PrivateLog[]), ...fromFood].sort((a, b) => (a.occurred_on === b.occurred_on ? b.created_at.localeCompare(a.created_at) : b.occurred_on.localeCompare(a.occurred_on)));
  // Today's drinks and what they mean for the rest of the day; the week against low-risk guidance.
  const drinksOn = (d: string) => logs.filter((l) => l.kind === "alcohol" && l.occurred_on === d);
  const todayG = Math.round(drinksOn(today).reduce((a, l) => a + alcoholGramsOf(l), 0));
  const todayKcal = drinksOn(today).filter((l) => !l.fromFood).reduce((a, l) => a + Number(l.kcal ?? 0), 0);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d <= today);
  const dayG = weekDays.map((d) => drinksOn(d).reduce((a, l) => a + alcoholGramsOf(l), 0));
  const weekG = Math.round(dayG.reduce((a, g) => a + g, 0));
  const band = weekBand(weekG, Math.max(0, ...dayG));
  const weekKcal = logs.filter((l) => l.kind === "alcohol" && l.occurred_on >= monday).reduce((a, l) => a + Number(l.kcal ?? 0), 0);
  const effects = isSelf ? alcoholEffects({
    todayG,
    todayKcal,
    weightKg: (weight.data as { weight_kg: number } | null)?.weight_kg ?? null,
    medicines: ((meds.data ?? []) as { name: string }[]),
    trainedRecently: Boolean((lifts.data as unknown[] | null)?.length || (workouts.data as unknown[] | null)?.length),
    bladderOn: session.isModuleEnabled("bladder_diary"),
    sleepTracked: session.isModuleEnabled("wearables"),
  }).filter((n) => n.key !== "food" || todayKcal > 0) : [];
  const fill = (text: string, vars?: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? ""));
  const recentDrinks = ((data ?? []) as PrivateLog[]).filter((l) => l.kind === "alcohol" && l.detail && l.volume_ml).map((l) => ({ detail: l.detail!, ml: Number(l.volume_ml) })).filter((r, i, a) => a.findIndex((x) => x.detail === r.detail) === i).slice(0, 4);
  const week = summarise(logs, monday, today);
  const month = summarise(logs, addDays(today, -29), today);
  const drinks = drinksPerWeek(logs, monday, 12);
  const recent = logs.filter((l) => l.occurred_on >= addDays(today, -29));
  const byDay = [...new Set(recent.map((l) => l.occurred_on))];
  // What drinking and intimacy seem to go with: your own data only, never on the shared Patterns page.
  const patterns = isSelf && logs.length ? findPatterns(await loadPatternDays(session, ownerId, 90, true), 5, "private") : null;
  const aiOn = Boolean((session.profile as { ai_include_alcohol?: boolean }).ai_include_alcohol);

  return (
    <div className="space-y-4">
      {isSelf ? (
        <Card>
          <QuickLog today={today} recentDrinks={recentDrinks} />
        </Card>
      ) : null}

      {effects.length ? (
        <Card className="space-y-2 !p-4" aria-label="What today's drinks mean">
          <p className="text-sm font-semibold">Today: {todayG} g alcohol, about {Math.round(todayG) / 10} standard drinks</p>
          <ul className="space-y-1.5">
            {effects.map((n) => (
              <li key={n.key} className={cx("rounded-xl px-3 py-2 text-sm", n.tone === "danger" ? "bg-danger/10 text-danger" : n.tone === "warn" ? "bg-warn/10" : "bg-surface-2/60")}>{fill(n.text, n.vars)}</li>
            ))}
          </ul>
        </Card>
      ) : null}
      {weekG > 0 ? (
        <Card className="space-y-1 !p-4">
          <p className="text-sm font-semibold">This week: {weekG} g alcohol{weekKcal ? ` · ${weekKcal.toLocaleString("en-IN")} empty kcal` : ""}</p>
          <p className="text-xs text-fg-muted">
            {band === "over_week" ? "Over 10 standard drinks (100 g) this week: above the low-risk limit. " : band === "over_day" ? "One day went over 4 standard drinks (40 g): heavy drinking days do the most harm. " : "Within low-risk limits (up to 10 standard drinks a week, no more than 4 on any day). "}
            No amount is risk-free; more alcohol-free days help sleep, weight and blood pressure.
          </p>
        </Card>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Totals title="This week" s={week} />
        <Totals title="Last 30 days" s={month} />
      </div>

      {drinks.some((w) => w.drinks > 0) ? (
        <Card>
          <ColumnChart
            title="Standard drinks per week"
            data={drinks.map((w) => ({ key: w.week, label: shortDate(w.week), value: w.drinks, tooltip: `Week of ${shortDate(w.week)}: ${w.drinks} drinks` }))}
            unit=""
            height={110}
          />
          <p className="mt-2 text-xs text-fg-muted">1 standard drink ≈ 10 g alcohol: a 30 ml peg, or about ⅔ of a 330 ml beer. Fewer drinks and more alcohol-free days help sleep, recovery and fat loss.</p>
        </Card>
      ) : null}

      {patterns ? (
        <Card className="space-y-2 !p-4">
          <p className="text-sm font-semibold">What it seems to go with</p>
          {patterns.found.length ? (
            <ul className="space-y-2">
              {patterns.found.map((p) => (
                <li key={p.id} className="text-sm">
                  {p.text}{" "}
                  <span className="text-xs text-fg-muted"><Badge tone={p.strength === "clear" ? "accent" : "neutral"}>{p.strength === "clear" ? "Clear" : "Possible"}</Badge> {p.a.n} vs {p.b.n} days</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">Nothing clear yet. With a few weeks of logs (and sleep, check-ins, weigh-ins or food), this shows how drinking and intimacy line up with your sleep, mood, energy, appetite, the scale and bladder.</p>
          )}
          <p className="text-xs text-fg-muted">From the last 90 days. Only you see this; it shows what tends to go together, not what causes what.</p>
        </Card>
      ) : null}

      {byDay.length ? (
        <Card className="space-y-3">
          <p className="text-sm font-semibold">Last 30 days</p>
          {byDay.map((d) => (
            <div key={d}>
              <p className="mb-1 text-xs text-fg-muted">{d === today ? "Today" : `${shortDay(d)} ${shortDate(d)}`}</p>
              <ul className="space-y-1">
                {recent.filter((l) => l.occurred_on === d).map((l) => (
                  <li key={l.id} className="flex items-center gap-2 text-sm">
                    <span aria-hidden>{entryIcon(l)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {l.kind === "other" ? l.detail : PRIVATE_META[l.kind].label}
                      {l.kind !== "other" && l.detail ? <span className="text-fg-muted"> · {detailLabel(l.kind, l.detail)}</span> : null}
                      {l.kind === "alcohol" ? <span className="text-fg-muted"> · {l.volume_ml ? `${Number(l.volume_ml)} ml · ` : ""}{drinksOf(l)} drinks{l.kcal ? ` · ${l.kcal} kcal` : ""}</span> : l.amount ? <span className="text-fg-muted"> · {Number(l.amount)}</span> : null}
                      {l.fromFood ? <Badge tone="neutral">From Food</Badge> : null}
                      {l.notes ? <span className="block truncate text-xs text-fg-muted">{l.notes}</span> : null}
                    </span>
                    {isSelf && !l.fromFood ? <DeleteEntry id={l.id} /> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Card>
      ) : !isSelf ? (
        <EmptyState title="Nothing logged in the last 30 days" />
      ) : null}

      {isSelf ? (
        <Card id="ai" className="space-y-2 !p-4">
          <p className="text-sm font-semibold">Privacy</p>
          <p className="text-xs text-fg-muted"><SettingsText text={"This log is yours alone. Your partner sees it only if you share “Private log” in Settings → Sharing, and even then can't add or change anything. It never shows on Today, in reminders or in the weekly summary; the Drinks tile in Log saves straight here, and Food and Today show only the drinks' calories, as “Empty calories”. To hide it from your menus entirely, switch it off in Settings → Features. To ask for your fingerprint or a PIN before this screen opens on this device, use Settings → Privacy & data → App lock → Only private screens."} /></p>
          <AlcoholAiToggle on={aiOn} />
        </Card>
      ) : null}
    </div>
  );
}
