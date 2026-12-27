import Link from "next/link";
import { ErrorReporter } from "@/components/error-reporter";
import { OfflineSync } from "@/components/offline-sync";
import { Search } from "lucide-react";
import { getSession } from "@/lib/session";
import { MODULES } from "@/modules/registry";
import { TAB_MATCH } from "@/modules/areas";
import { PageTransition } from "@/components/page-transition";
import { LookSync } from "@/components/look-sync";
import { LookAmbient } from "@/components/look-ambient";
import { LOOK_DEVICE_COOKIE, isLook, type Look } from "@/lib/looks";
import { AppNav, type NavGroup, type NavItem } from "@/components/app-nav";
import { ToastProvider } from "@/components/toaster";
import { PartnerViewBanner, PersonMenu, ViewSwitch } from "@/components/view-switch";
import { AppLockGate } from "@/components/app-lock";
import { I18nProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";
import { dictFor, makeT } from "@/lib/i18n/core";
import { VisitTracker } from "@/components/visit-tracker";
import { AppUpdate } from "@/components/app-update";
import { AnnouncementBanner } from "@/components/announcement";
import { ThemeButton } from "@/components/theme-switch";
import { addDays, todayIn } from "@/lib/dates";
import { CONSENT_VERSION } from "@/lib/brand";
import { redirect } from "next/navigation";

// Pages by feature, for the device-only "last opened" note.
const FEATURE_HREFS = MODULES.filter((m) => m.href && m.status === "available").map((m) => ({ key: m.key, href: m.href! }));

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await getSession();
  // Consent first (only once the database has the column, so an older database doesn't lock everyone out).
  if ("consent_version" in session.profile && session.profile.consent_version !== CONSENT_VERSION) redirect("/consent");
  const today = todayIn(session.profile.timezone);
  // Two small things together: note today as "seen" (once a day, for active-user counts) and the
  // latest announcement from the last fortnight.
  const [, ann] = await Promise.all([
    session.profile.last_seen_on !== today ? session.supabase.from("profiles").update({ last_seen_on: today }).eq("id", session.userId).then(() => null, () => null) : null,
    session.supabase.from("announcements").select("id, title, body, url").gte("created_at", `${addDays(today, -14)}T00:00:00Z`).order("created_at", { ascending: false }).limit(1).maybeSingle().then((r) => r.data as { id: string; title: string; body: string | null; url: string | null } | null, () => null),
  ]);
  const lang = await getLang(session);
  const t = makeT(lang);
  const enabled = MODULES.filter((m) => m.href && session.isShown(m.key));
  // The same four groups as the phone tabs (Plan, Health, Food, Family), then You at the foot.
  // Body: the Body tab's own pages (its overview, progress, workouts, steps & sleep), split out of Health.
  const BODY_KEYS = ["body_recomp", "fitness", "wearables"];
  const bodyOn = ["body_recomp", "wearables", "fitness", "food_diary"].some((m) => session.isModuleEnabled(m) && session.isShown(m));
  const groupOrder = ["Plan", "Health", "Food & kitchen", "Home & family"] as const;
  const extra: Partial<Record<(typeof groupOrder)[number], { after: string; item: NavItem }>> = {
    // Routines sit with Habits: both are things you do every day.
    Health: { after: "/habits", item: { href: "/routines", label: t("Routines"), icon: "routines" } },
  };
  const groups: NavGroup[] = [
    { title: null, items: [{ href: "/", label: t("Today"), icon: "today" }, { href: "/assistant", label: t("Ask AI"), icon: "ai" }] },
    ...(bodyOn ? [{ title: t("Body"), items: [{ href: "/my-body", label: t("Your body today"), icon: "activity" }, ...enabled.filter((m) => BODY_KEYS.includes(m.key)).map((m) => ({ href: m.href!, label: t(m.key === "body_recomp" ? "Progress" : m.name), icon: m.key }))] }] : []),
    ...groupOrder
      .map((g) => {
        const items: NavItem[] = enabled.filter((m) => m.group === g && !BODY_KEYS.includes(m.key)).map((m) => ({ href: m.href!, label: t(m.name), icon: m.key }));
        const x = extra[g];
        if (x) { const i = items.findIndex((it) => it.href === x.after); items.splice(i < 0 ? items.length : i + 1, 0, x.item); }
        return { title: t(g), items };
      })
      .filter((g) => g.items.length),
    // You: your own numbers and settings, the same list as the avatar menu on phones.
    { title: t("You"), items: [
      { href: "/targets", label: t("My targets"), icon: "targets" },
      { href: "/badges", label: t("Badges"), icon: "badges" },
      { href: "/digest/wrap", label: t("Your week"), icon: "digest" },
      { href: "/settings", label: t("Settings"), icon: "settings" },
      { href: "/help", label: t("Help & feedback"), icon: "help" },
    ] },
  ];
  // Phones: Today · Plan · ＋ · Health · Food · Family. Everything else lives in the Health and Me hubs.
  const tabs: NavItem[] = [
    { href: "/", label: t("Today"), icon: "today" },
    ...(session.isShown("goals") ? [{ href: "/plan", label: t("Plan"), icon: "goals", match: TAB_MATCH.plan }] : []),
    // Body: your body's whole day on one screen (shown when any body feature is on).
    ...(bodyOn ? [{ href: "/my-body", label: t("Body"), icon: "activity", match: TAB_MATCH.body }] : []),
    { href: "/health", label: t("Health"), icon: "health", match: TAB_MATCH.health },
    { href: session.isModuleEnabled("food_diary") ? "/food" : "/groceries", label: t("Food"), icon: "food", match: TAB_MATCH.food },
    { href: "/me", label: t("Family"), icon: "me", match: TAB_MATCH.family },
  ];
  const quickLog = {
    ownerId: session.userId,
    medicines: session.isModuleEnabled("medicines") && !session.isHiddenFor("medicines", session.userId),
    supplements: session.isModuleEnabled("supplements") && !session.isHiddenFor("supplements", session.userId),
    bladder: session.isModuleEnabled("bladder_diary") && !session.isHiddenFor("bladder_diary", session.userId),
    body: session.isModuleEnabled("body_recomp") && !session.isHiddenFor("body_recomp", session.userId),
    checkin: session.isModuleEnabled("checkin") && !session.isHiddenFor("checkin", session.userId),
    food: session.isModuleEnabled("food_diary") && !session.isHiddenFor("food_diary", session.userId),
    fitness: session.isModuleEnabled("fitness") && !session.isHiddenFor("fitness", session.userId),
    // Drinks go to the private log: only when it's on for you.
    drinks: session.isModuleEnabled("private_log") && !session.isHiddenFor("private_log", session.userId),
    goals: session.isModuleEnabled("goals") && !session.isHiddenFor("goals", session.userId),
    groceries: session.isModuleEnabled("groceries") && !session.isHiddenFor("groceries", session.userId),
    habits: session.isModuleEnabled("habits") && !session.isHiddenFor("habits", session.userId),
    chores: session.isModuleEnabled("chores") && !session.isHiddenFor("chores", session.userId),
    jars: session.isModuleEnabled("jars") && !session.isHiddenFor("jars", session.userId),
  };

  const accountLook: Look = isLook((session.profile as { look?: string }).look) ? ((session.profile as { look?: string }).look as Look) : "classic";
  return (
    <I18nProvider lang={lang} dict={dictFor(lang)}>
    <ToastProvider>
    <script dangerouslySetInnerHTML={{ __html: `(function(){try{if(!/(?:^|; )${LOOK_DEVICE_COOKIE}=/.test(document.cookie))document.documentElement.dataset.look=${JSON.stringify(accountLook)}}catch(e){}})()` }} />
    <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr] print:block">
      <AppNav groups={groups} tabs={tabs} householdName={session.household.name} quickLog={quickLog} logLabel={t("Log")} />
      <VisitTracker hrefs={FEATURE_HREFS} />
      <AppUpdate />
      <div className="min-w-0 pb-28 md:pb-8 print:pb-0">
        <div className="sticky top-0 z-20 print:hidden">
        <header className="flex items-center justify-between gap-3 bg-bg/80 px-4 py-3 backdrop-blur-xl md:px-8">
          <div className="min-w-0 md:hidden">
            <p className="truncate text-sm font-semibold">{session.household.name}</p>
          </div>
          <div className="hidden text-sm text-fg-muted md:block">
            {t("Signed in as")} <span className="font-medium text-fg">{session.me.display_name}</span>
          </div>
          <div className="flex items-center gap-2">
          <span className="hidden sm:contents"><ThemeButton /></span>
          <Link href="/search" aria-label={t("Search")} className="pressable grid size-10 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-fg-muted hover:text-fg">
            <Search className="size-[18px]" aria-hidden />
          </Link>
          <span className="hidden md:contents">
            <ViewSwitch mode={session.viewMode} meName={session.me.display_name} partnerName={session.partner?.display_name ?? null} />
          </span>
          <span className="md:hidden">
            <PersonMenu mode={session.viewMode} meName={session.me.display_name} partnerName={session.partner?.display_name ?? null} />
          </span>
          </div>
        </header>
        {session.viewMode === "partner" && session.partner ? <PartnerViewBanner partnerName={session.partner.display_name} /> : null}
        </div>
        <main className="mx-auto w-full max-w-4xl px-4 py-6 md:px-8 xl:has-[[data-wide]]:max-w-6xl">{ann ? <AnnouncementBanner a={ann} /> : null}<PageTransition>{children}</PageTransition></main>
      </div>
      <AppLockGate />
      <LookSync account={accountLook} />
      <LookAmbient />
      <OfflineSync />
      <ErrorReporter />
    </div>
    </ToastProvider>
    </I18nProvider>
  );
}
