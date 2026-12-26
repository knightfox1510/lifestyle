import { getSession } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { ProfileSettingsForm } from "../profile-settings-form";

export const metadata = { title: "Profile & language" };

export default async function ProfilePage() {
  const session = await getSession();
  const t = await getT(session);
  return (
    <>
      <PageHeader title={t("Profile & language")} subtitle={session.email ?? undefined} />
      <Card>
        <ProfileSettingsForm profile={session.profile} />
      </Card>
    </>
  );
}
