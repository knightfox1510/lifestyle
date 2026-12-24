import { ANATOMY_CREDIT } from "@/components/body/anatomy-map";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { Card } from "@/components/ui";
import { ScreenHero } from "@/components/blocks";
import { BRAND } from "@/lib/brand";
import { FeedbackForm } from "./feedback-form";

export const metadata = { title: "Help" };

/** Short answers to what people ask most, and a way to tell us anything. */
export default async function HelpPage({ searchParams }: PageProps<"/help">) {
  const session = await getSession();
  const t = await getT(session);
  const from = (await searchParams).from;
  const faq: [string, React.ReactNode][] = [
    [t("How do I log quickly?"), <>{t("Tap Log (the + button), or say it: “two rotis and dal”, “walked 30 minutes”, “drank a glass of water”. Daybeat sorts it into the right place.")}</>],
    [t("Who can see my data?"), <>{t("Only you, until you share. Each feature has its own setting in")} <Link className="text-accent underline" href="/settings/sharing">{t("Settings → Sharing")}</Link>. {t("Private log, progress photos and occasions are never shared.")}</>],
    [t("Reminders aren't arriving"), <>{t("Turn on notifications for this phone in")} <Link className="text-accent underline" href="/settings/notifications">{t("Settings → Notifications")}</Link>. {t("On Android, also allow Daybeat in battery settings (Unrestricted), or the phone may hold them back.")}</>],
    [t("Too many features?"), <>{t("Hide what you don't use in")} <Link className="text-accent underline" href="/settings/features">{t("My features")}</Link>. {t("Nothing is deleted, and your partner keeps theirs.")}</>],
    [t("How does AI work, and what does it cost?"), <>{t("AI reads only what you send it (a meal photo, a question). It's part of Daybeat Plus, or free with your own Google Gemini key:")} <Link className="text-accent underline" href="/settings/plus">{t("Daybeat Plus")}</Link>.</>],
    [t("Using Daybeat on more than one phone"), <>{t("Sign in with the same email on each. Everything syncs; app lock and widgets are set per phone.")}</>],
    [t("Download or delete my data"), <>{t("Both are in")} <Link className="text-accent underline" href="/settings/privacy">{t("Privacy & data")}</Link>. {t("Spreadsheets or JSON; deletion is immediate and permanent.")}</>],
  ];
  return (
    <div className="space-y-4">
      <ScreenHero title={t("Help")} subtitle={t("Quick answers, and a direct line to the people who make Daybeat.")} />
      <Card className="!p-0">
        <ul className="divide-y divide-border">
          {faq.map(([q, a]) => (
            <li key={q}>
              <details className="group px-4 py-3">
                <summary className="cursor-pointer list-none text-[15px] font-semibold marker:hidden">{q}<span className="float-right text-fg-muted transition group-open:rotate-45" aria-hidden>+</span></summary>
                <p className="mt-2 text-[14px] text-fg-muted">{a}</p>
              </details>
            </li>
          ))}
        </ul>
      </Card>
      <Card id="feedback" className="space-y-3">
        <h2 className="font-semibold">{t("Send feedback")}</h2>
        <FeedbackForm from={typeof from === "string" ? from : undefined} />
      </Card>
      <Card className="space-y-1.5 text-[13px]">
        <h2 className="font-semibold">{t("Credits")}</h2>
        <p className="text-fg-muted">{t("The 3D muscle figure and the exercise pictures:")} {ANATOMY_CREDIT}</p>
      </Card>
      {BRAND.contact ? <p className="text-center text-[13px] text-fg-muted">{t("Or write to")} <a className="underline" href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a></p> : null}
    </div>
  );
}
