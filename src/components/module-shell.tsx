import { notFound } from "next/navigation";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { getSession, logPartnerView } from "@/lib/session";
import { MODULE_BY_KEY } from "@/modules/registry";
import { EmptyState, PageHeader } from "@/components/ui";
import { SubNav } from "@/components/sub-nav";
import { getT } from "@/lib/i18n/server";
import { AreaNav } from "@/components/area-nav";
import { FeatureOff } from "@/components/feature-off";
import { AREAS, type AreaKey } from "@/modules/areas";
import { SettingsText } from "@/components/settings-text";

/**
 * Shared wrapper for a module's screens: checks the module is on, handles the
 * Personal/Partner view (shows a notice if the partner hasn't shared), records
 * partner views in the audit log, and renders the header + tabs.
 */
export async function ModuleShell({
  moduleKey,
  subtitle,
  tabs,
  tabsHideOn,
  area,
  hero,
  children,
}: {
  moduleKey: string;
  subtitle?: string;
  tabs?: { href: string; label: string }[];
  /** Pages under this feature where the tab row is hidden (they belong to another part of the area). */
  tabsHideOn?: string[];
  /** Related features to show as a shortcut row above the title. */
  area?: AreaKey;
  /** A mockup-style screen top (sky, hills, big title) shown instead of the plain title on your own screens. */
  hero?: ReactNode;
  children: ReactNode;
}) {
  const session = await getSession();
  const def = MODULE_BY_KEY[moduleKey];
  if (!def || !session.isModuleEnabled(moduleKey)) notFound();
  const t = await getT(session);
  const name = t(def.name);
  if (subtitle) subtitle = t(subtitle);

  // A hero shows only on a feature's main screen; its other screens fall back to the plain title.
  if (isValidElement(hero)) hero = cloneElement(hero as ReactElement<{ fallback?: ReactNode }>, { fallback: <PageHeader title={name} subtitle={subtitle} /> });
  const header = <>{tabs ? <SubNav items={tabs.map((x) => ({ ...x, label: t(x.label) }))} hideOn={tabsHideOn} /> : null}</>;
  const areaItems = area ? AREAS[area].filter((i) => !i.module || session.isShown(i.module)).map((i) => ({ href: i.href, label: t(i.label) })) : [];
  const areaNav = areaItems.length > 1 ? <AreaNav items={areaItems} /> : null;

  // Switched off by the person being viewed (Settings → My features).
  if (session.isHiddenFor(moduleKey, session.subject.user_id)) {
    const isSelf = session.subject.user_id === session.userId;
    const p = session.partner;
    const partnerUses = Boolean(p && !session.isHiddenFor(moduleKey, p.user_id) && (def.scope === "household" || session.accessTo(moduleKey, p.user_id) !== "none"));
    return (
      <>
        {areaNav}
        <PageHeader title={name} />
        <FeatureOff name={name} moduleKey={moduleKey} isSelf={isSelf} personName={session.subject.display_name} partner={isSelf && partnerUses && p ? { name: p.display_name } : null} />
      </>
    );
  }

  if (def.scope === "household") {
    return (
      <>
        {hero ? <>{hero}{areaNav}</> : <>{areaNav}<PageHeader title={name} subtitle={subtitle} /></>}
        {header}
        {children}
      </>
    );
  }

  const subject = session.subject;
  const isSelf = subject.user_id === session.userId;
  const access = session.accessTo(moduleKey, subject.user_id);
  if (access === "none") {
    return (
      <>
        {areaNav}
        <PageHeader title={name} />
        <EmptyState title={t("{person} hasn't shared {module} with you", { person: subject.display_name, module: name })}>
          <SettingsText text={t("They can share it from Settings → Sharing. Switch back to Personal to see your own.")} />
        </EmptyState>
      </>
    );
  }
  await logPartnerView(session, moduleKey);

  return (
    <>
      {hero && isSelf ? <>{hero}{areaNav}</> : (
        <>
          {areaNav}
          <PageHeader
            title={isSelf ? name : `${subject.display_name} · ${name}`}
            subtitle={isSelf ? subtitle : access === "write" ? t("Shared with you: you can view and add entries.") : t("Shared with you: view only.")}
          />
        </>
      )}
      {header}
      {children}
    </>
  );
}
