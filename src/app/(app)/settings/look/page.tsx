import { cookies } from "next/headers";
import { getSession } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { FestiveChoice, ThemeChoice } from "@/components/theme-switch";
import { LookPicker } from "@/components/look-picker";
import { LOOK_DEVICE_COOKIE, isLook } from "@/lib/looks";
import { FESTIVE_COOKIE } from "@/modules/today/festival";

export const metadata = { title: "Look & theme" };

export default async function LookPage() {
  const session = await getSession();
  const t = await getT(session);
  const jar = await cookies();
  return (
    <>
      <PageHeader title={t("Look & theme")} subtitle={t("The whole app in another mood. Light or dark still apply.")} />
      <div className="space-y-4">
        <Card className="space-y-3">
          <h2 className="font-semibold">{t("Light or dark")}</h2>
          <ThemeChoice />
          <FestiveChoice initial={jar.get(FESTIVE_COOKIE)?.value !== "off"} />
        </Card>
        <Card className="space-y-3">
          <h2 className="font-semibold">{t("Look")}</h2>
          <LookPicker account={isLook(session.profile.look) ? session.profile.look : "classic"} device={(() => { const d = jar.get(LOOK_DEVICE_COOKIE)?.value; return isLook(d) ? d : null; })()} />
        </Card>
      </div>
    </>
  );
}
