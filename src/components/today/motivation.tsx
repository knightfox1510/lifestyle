import Link from "next/link";
import type { AppSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { dayOfWeek } from "@/lib/dates";
import type { MotivationData } from "@/lib/motivation";
import { ComebackCard, ProofCard, PromiseCard, TreatBar } from "@/components/motivation/cards";
import { Card } from "@/components/ui";

/** Under the banner: a way back after a gap, this week's promise and treat, and proof on Sundays. */
export async function TodayMotivation({ session, data }: { session: AppSession; data: MotivationData }) {
  const t = await getT(session);
  const { facts, today, monday, prefs, promise, treat } = data;
  const slipped = (facts.quiet >= 2 || data.missedYesterday) && !facts.doneToday;
  const showProof = data.proof.length >= 2 && (dayOfWeek(today) === 0 || facts.quiet >= 2);
  return (
    <>
      {slipped ? <ComebackCard quiet={facts.quiet} comebacks={data.comebacks} why={prefs.why} ownerId={session.userId} today={today} plan={data.canSkip} /> : null}
      {promise ? <PromiseCard promise={promise} monday={monday} today={today} /> : dayOfWeek(today) === 1 || dayOfWeek(today) === 2 ? (
        <Link href="/motivation" className="block rounded-[20px] border border-dashed border-border px-4 py-3 text-[14px] text-fg-muted">{t("Make one promise for this week")}</Link>
      ) : null}
      {treat ? <Card><Link href="/motivation" className="block"><TreatBar treat={treat} /></Link></Card> : null}
      {showProof ? <ProofCard proof={data.proof} /> : null}
    </>
  );
}
