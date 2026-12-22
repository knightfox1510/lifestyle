import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { ScreenHero } from "@/components/blocks";
import { Card } from "@/components/ui";
import { QuietPicker } from "@/components/quiet-controls";
import { quietOn, quietPeriods } from "@/lib/quiet";

export const metadata = { title: "Quiet mode" };

/** Holiday or sick days: pause the streak, the weekly challenge and reminders (not medicines). */
export default async function QuietPage() {
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const active = quietOn(await quietPeriods(session.supabase, session.userId, today), today);
  return (
    <div className="space-y-4">
      <ScreenHero title={t("Quiet mode")} subtitle={t("Holiday, a cold, a hard week: take a break without losing anything.")} />
      <Card className="space-y-2 text-[14px]">
        <p>✓ {t("Your streak doesn't break: those days are skipped, not missed.")}</p>
        <p>✓ {t("The weekly challenge with your partner pauses.")}</p>
        <p>✓ {t("Reminders go quiet, except medicines.")}</p>
        <p className="text-fg-muted">{t("Your partner sees that you're taking a break, not why.")}</p>
      </Card>
      <QuietPicker active={active ? { until: new Date(`${active.until_date}T12:00:00Z`).toLocaleDateString(`${session.profile.language ?? "en"}-IN`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) } : null} />
    </div>
  );
}
