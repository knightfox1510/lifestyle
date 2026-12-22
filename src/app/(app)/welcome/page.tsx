import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card } from "@/components/ui";
import { ModuleIcon } from "@/components/icons";
import { InstallPrompt } from "@/components/install-prompt";
import { MODULES, SHARE_ONLY } from "@/modules/registry";
import { getT } from "@/lib/i18n/server";
import { MyFeatureToggle } from "../settings/features/toggle";
import { ShareSelect } from "../settings/sharing/share-select";
import { WelcomeSteps } from "./steps";
import { FirstGoal } from "./first-goal";
import { PackPicker } from "@/components/pack-picker";
import { PACKS, currentPacks } from "@/modules/packs";
import { SoloButton } from "@/components/solo-toggle";

export const metadata = { title: "Welcome" };

/** Everyday things most couples share; sensitive ones are left for Settings → Sharing. */
const EVERYDAY = ["water", "food_diary", "checkin", "medicines", "supplements", "body_recomp", "fitness", "wearables"];

export default async function WelcomePage() {
  const session = await getSession();
  const t = await getT(session);
  const features = MODULES.filter((m) => m.href && session.isModuleEnabled(m.key));
  const partner = session.partner;
  const level = (key: string) => session.shares.find((s) => s.owner_id === session.userId && s.grantee_id === partner?.user_id && s.module_key === key)?.level ?? "none";
  // Packs already showing; a fresh account has everything on, which reads as "nothing picked yet".
  const packsNow = currentPacks(new Set(features.filter((m) => session.isHiddenFor(m.key, session.userId)).map((m) => m.key)), features.map((m) => m.key));
  const initialPacks = packsNow.length === PACKS.length ? [] : packsNow;
  const shareable = EVERYDAY.map((k) => MODULES.find((m) => m.key === k) ?? SHARE_ONLY.find((m) => m.key === k)).filter((m): m is NonNullable<typeof m> => Boolean(m) && (m!.key === "water" || session.isModuleEnabled(m!.key)));

  return (
    <div className="mx-auto max-w-lg">
      <WelcomeSteps
        // Packs come first: applying them can hide later steps (e.g. Goals), never earlier ones.
        steps={[
          {
            title: t("What are you here for?"),
            intro: t("Pick one or more. Daybeat shows just those features; the rest are hidden for you (not deleted, and not for your partner)."),
            body: (
              <div className="space-y-3">
              <PackPicker auto initial={initialPacks} />
              <details className="group">
                <summary className="cursor-pointer text-[13px] font-medium text-accent">{t("Fine-tune each feature")}</summary>
              <Card className="mt-2 !p-0">
                <ul className="max-h-[55vh] divide-y divide-border overflow-auto">
                  {features.map((m) => (
                    <li key={m.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2"><ModuleIcon moduleKey={m.key} /></span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{t(m.name)}</span>
                          <span className="block truncate text-xs text-fg-muted">{t(m.description)}</span>
                        </span>
                      </span>
                      <MyFeatureToggle moduleKey={m.key} on={!session.isHiddenFor(m.key, session.userId)} label={t(m.name)} />
                    </li>
                  ))}
                </ul>
              </Card>
              </details>
              </div>
            ),
          },
          ...(session.isShown("goals")
            ? [{ title: t("What do you want this year?"), intro: t("Start with one goal that matters. Give it a few steps and it shows up on Today and on your plan."), body: <FirstGoal /> }]
            : []),
          ...(partner || !session.household.solo ? [{
            title: partner ? t("Share with {name}", { name: partner.display_name }) : t("Share with your partner"),
            intro: partner
              ? t("Your health data is private until you share it. “Can view” shows it on their phone; “Can edit” also lets them log for you (a meal you shared, a medicine they gave you).")
              : t("Invite your partner from Settings → Household; then you can choose what they can see."),
            body: partner ? (
              <Card className="!p-0">
                <ul className="divide-y divide-border">
                  {shareable.map((m) => (
                    <li key={m.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-medium"><span aria-hidden>{m.icon}</span> {t(m.name)}</span>
                      <ShareSelect granteeId={partner.user_id} moduleKey={m.key} value={level(m.key)} />
                    </li>
                  ))}
                </ul>
                <p className="px-4 pb-3 pt-1 text-xs text-fg-muted">{t("Sensitive things (bladder diary, cycle, medical records) are in")} <Link href="/settings/sharing" className="text-accent underline">{t("Settings → Sharing")}</Link>.</p>
              </Card>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/settings/household" className="text-sm text-accent underline">{t("Invite your partner")}</Link>
                <SoloButton solo={false} variant="ghost" />
              </div>
            ),
          }] : []),
          {
            title: t("Put Daybeat on your home screen"),
            intro: t("Installed, it opens like an app and can remind you about medicines, water and the evening check-in."),
            body: (
              <div className="space-y-3">
                <InstallPrompt />
                <Link href="/settings/notifications" className="block rounded-2xl bg-surface px-4 py-3 text-sm shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
                  🔔 <strong>{t("Turn on reminders")}</strong> <span className="text-fg-muted">· {t("medicines, water, check-in, quiet hours")}</span>
                </Link>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
