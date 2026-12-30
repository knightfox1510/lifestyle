import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { Card, PageHeader } from "@/components/ui";
import { motivationData } from "@/lib/motivation";
import { ProofCard, PromiseCard, PromiseForm, TreatBar, TreatForm, VoicePicker, WhyForm } from "@/components/motivation/cards";

export const metadata = { title: "Motivation" };

export default async function MotivationPage() {
  const session = await getSession();
  const t = await getT(session);
  const m = await motivationData(session);
  const { prefs } = m;
  return (
    <>
      <PageHeader title={t("Motivation")} subtitle={t("What keeps you going, in your words and your voice.")} />
      <div className="space-y-4">
        {m.promise ? <PromiseCard promise={m.promise} monday={m.monday} today={m.today} editable /> : null}
        <Card className="space-y-3">
          <h2 className="font-semibold">{m.promise ? t("Change this week's promise") : t("One promise this week")}</h2>
          <p className="text-[13px] text-fg-muted">{t("Your household can see it and cheer you on.")}</p>
          <PromiseForm current={m.promise} key={m.promise?.title ?? ""} />
        </Card>
        <Card className="space-y-3">
          <h2 className="font-semibold">{t("How should Daybeat push you?")}</h2>
          <VoicePicker voice={prefs.voice} />
        </Card>
        <Card className="space-y-2">
          <h2 className="font-semibold">{t("Why you started")}</h2>
          <p className="text-[13px] text-fg-muted">{t("Only you see it. It comes back on the days you skip.")}</p>
          <WhyForm why={prefs.why} />
        </Card>
        <Card className="space-y-3">
          <h2 className="font-semibold">{t("A treat to earn")}</h2>
          {m.treat ? <TreatBar treat={m.treat} /> : null}
          <TreatForm treat={prefs.treat_name && prefs.treat_goal && prefs.treat_per ? { name: prefs.treat_name, goal: prefs.treat_goal, per: prefs.treat_per } : null} />
        </Card>
        {m.proof.length ? <ProofCard proof={m.proof} /> : <Card><p className="text-sm text-fg-muted">{t("Then vs now appears here after a few weeks of logging.")}</p></Card>}
      </div>
    </>
  );
}
