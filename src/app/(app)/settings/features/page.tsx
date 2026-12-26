import { getSession } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { ModuleIcon } from "@/components/icons";
import { MODULES } from "@/modules/registry";
import { getT } from "@/lib/i18n/server";
import { FeatureRow } from "./feature-row";
import { PackPicker } from "@/components/pack-picker";
import { currentPacks } from "@/modules/packs";

export const metadata = { title: "Features" };

const GROUPS = ["Plan", "Health", "Food & kitchen", "Home & family"] as const;

/**
 * Features, both choices in one place: each person's switch for their own menus and Today, and under each feature
 * turning it off (or on) for the whole household. Replaces the separate list on the Household page.
 */
export default async function MyFeaturesPage() {
  const session = await getSession();
  const t = await getT(session);
  const on = MODULES.filter((m) => m.href && session.isModuleEnabled(m.key));
  const all = MODULES.filter((m) => m.href && m.status === "available");
  return (
    <div className="space-y-4">
      <PageHeader title={t("Features")} subtitle={t("The switch is for your own menus and Today. Your partner keeps theirs, and nothing is deleted. Under each one, you can turn it off for everyone in the household.")} />
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">{t("Quick setup: what are you here for?")}</h2>
        <PackPicker initial={currentPacks(new Set(on.filter((m) => session.isHiddenFor(m.key, session.userId)).map((m) => m.key)), on.map((m) => m.key))} />
      </Card>
      <p className="px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Or one by one")}</p>
      {GROUPS.map((g) => {
        const list = all.filter((m) => m.group === g);
        if (!list.length) return null;
        return (
          <Card key={g} className="!p-0">
            <p className="px-4 pt-3 text-xs font-medium uppercase tracking-wide text-fg-muted">{t(g)}</p>
            <ul className="divide-y divide-border">
              {list.map((m) => (
                <FeatureRow key={m.key} moduleKey={m.key} icon={<ModuleIcon moduleKey={m.key} />} name={t(m.name)} description={t(m.description)} sensitive={Boolean(m.sensitive)} household={session.isModuleEnabled(m.key)} mine={!session.isHiddenFor(m.key, session.userId)} />
              ))}
            </ul>
          </Card>
        );
      })}
      <p className="text-xs text-fg-muted">{t("Turning a feature off for everyone hides it for the whole household; nothing is deleted, and turning it back on brings everything back.")}</p>
    </div>
  );
}
