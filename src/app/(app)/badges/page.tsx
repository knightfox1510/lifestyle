import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { ScreenHero, StatChips } from "@/components/blocks";
import { BadgesShelf, Medal } from "@/components/badges-shelf";
import { Card } from "@/components/ui";
import { loadBadges } from "@/lib/badges";
import { nextBadge } from "@/modules/engagement/badges";

export const metadata = { title: "Badges" };

export default async function BadgesPage() {
  const session = await getSession();
  const t = await getT(session);
  const list = await loadBadges(session, todayIn(session.profile.timezone));
  const earned = list.filter((b) => b.earned).length;
  const next = nextBadge(list);
  return (
    <div className="space-y-4">
      <ScreenHero title={t("Your badges")} subtitle={t("Earned from what you log. Nothing to buy, nothing to lose.")} />
      <StatChips
        items={[
          { tone: "yellow", value: `${earned}/${list.length}`, label: t("earned") },
          { tone: "green", value: String(Math.round((earned / Math.max(1, list.length)) * 100)) + "%", label: t("of the shelf") },
        ]}
      />
      {next ? (
        <Card tone="lilac" className="flex items-center gap-3">
          <Medal badge={next} size={52} />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Closest next")}</p>
            <p className="font-display text-[18px] leading-tight">{t(next.title)}</p>
            <p className="text-[12px] text-fg-muted">{t(next.detail)} · {t("{v} of {n}", { v: next.value, n: next.target })}</p>
          </div>
        </Card>
      ) : null}
      <BadgesShelf list={list} />
    </div>
  );
}
