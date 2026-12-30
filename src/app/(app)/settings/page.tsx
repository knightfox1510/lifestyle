import { cookies } from "next/headers";
import { getSession } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { SignOutButton } from "@/components/sign-out-button";
import { InstallPrompt } from "@/components/install-prompt";
import { FeedbackSettings } from "@/components/feedback-settings";
import { HubList } from "@/components/hub";
import { getT } from "@/lib/i18n/server";
import { LANG_META, isLang } from "@/lib/i18n/meta";
import { LOOK_META, LOOK_DEVICE_COOKIE, isLook } from "@/lib/looks";
import { SETTINGS_INDEX } from "@/modules/settings-index";
import { Bell, CalendarDays, Clock, Flame, Home, Lock, Palette, Pill, SlidersHorizontal, Smartphone, Sparkles, Target, UserRound, Users, Utensils } from "lucide-react";
import { SettingsSearch } from "./settings-search";

export const metadata = { title: "Settings" };

/**
 * Settings home: short groups by what people come for, each a row that opens its own page, and "Find a setting"
 * on top. Nothing long is open here.
 */
export default async function SettingsPage() {
  const session = await getSession();
  const t = await getT(session);
  const jar = await cookies();
  const p = session.profile;
  const lang = isLang(p.language) ? LANG_META[p.language].native : "English";
  const lookKey = (() => { const d = jar.get(LOOK_DEVICE_COOKIE)?.value; return isLook(d) ? d : isLook(p.look) ? p.look : "classic"; })();
  const lookName = LOOK_META[lookKey].name;
  const meds = session.isModuleEnabled("medicines");
  const supps = session.isModuleEnabled("supplements");
  const entries = SETTINGS_INDEX.filter((e) => !e.module || session.isModuleEnabled(e.module));
  return (
    <>
      <PageHeader title={t("Settings")} subtitle={session.email ?? undefined} />
      <div className="space-y-5">
        <SettingsSearch entries={entries} />
        <HubList
          title={t("You")}
          items={[
            { href: "/settings/profile", name: t("Profile & language"), hint: [p.display_name, lang, p.timezone].filter(Boolean).join(" · "), icon: <UserRound />, tint: "var(--accent)" },
            { href: "/motivation", name: t("Motivation"), hint: t("Your voice, your why, a weekly promise"), icon: <Flame />, tint: "var(--orange)" },
            { href: "/settings/look", name: t("Look & theme"), hint: `${t(lookName)} · ${t("light or dark")}`, icon: <Palette />, tint: "var(--sun)" },
            ...(session.isModuleEnabled("food_diary") ? [{ href: "/food?options=1", name: t("Food diary options"), hint: t("Plan meals, protein ideas and water buttons"), icon: <Utensils />, tint: "var(--cat-food)" }] : []),
            { href: "/settings/features", name: t("Features"), hint: t("On or off for you, or for everyone in the household."), icon: <SlidersHorizontal />, tint: "var(--cat-check)" },
            { href: "/settings/calendar", name: t("Work calendar"), hint: t("Connect Outlook so Daybeat can plan your day around meetings."), icon: <CalendarDays />, tint: "var(--cat-water)" },
          ]}
        />
        <HubList
          title={t("Reminders & alarms")}
          items={[
            { href: "/settings/notifications", name: t("Notifications"), hint: t("What to remind you about, quiet hours, and push on this device."), icon: <Bell />, tint: "var(--sun)" },
            ...(meds ? [{ href: "/settings/widgets", name: t("Phone alarms & widgets"), hint: t("Medicine alarms that ring on silent, and home screen widgets (Android)."), icon: <Smartphone />, tint: "var(--cat-meds)" }] : [{ href: "/settings/widgets", name: t("Phone widgets"), hint: t("Pair your phone for home and lock screen widgets."), icon: <Smartphone />, tint: "var(--cat-meds)" }]),
          ]}
        />
        {/* Settings that live with what they set: linked here so they can be found from Settings too. */}
        <HubList
          title={t("Health targets & schedules")}
          items={[
            { href: "/targets", name: t("My targets"), hint: t("Weight, food, workouts and water targets in one place"), icon: <Target />, tint: "var(--accent)" },
            ...(session.isModuleEnabled("food_diary") ? [{ href: "/targets#food", name: t("Nutrition goals"), hint: t("Calories and macros, diet type, foods you avoid"), icon: <Utensils />, tint: "var(--cat-food)" }] : []),
            ...(meds ? [{ href: "/medicines/manage", name: t("Medicines and dose times"), hint: t("Times, weekend times, changing doses, stock"), icon: <Pill />, tint: "var(--cat-meds)" }] : []),
            ...(supps ? [{ href: "/settings/times", name: t("Supplement times"), hint: t("What morning, with a meal, bedtime… mean for you"), icon: <Clock />, tint: "var(--cat-meds)" }] : []),
            ...(session.isModuleEnabled("private_log") && !session.isHiddenFor("private_log", session.userId) ? [{ href: "/private#ai", name: t("Drinks and AI"), hint: t("Whether the AI coach may count your drinks"), icon: <Lock />, tint: "var(--fg-muted)" }] : []),
          ]}
        />
        <HubList
          title={t("Family & sharing")}
          items={[
            { href: "/settings/household", name: t("Household"), hint: t("Members, invites and which features your household uses."), icon: <Home />, tint: "var(--accent)" },
            { href: "/settings/sharing", name: t("Sharing"), hint: t("Choose what your partner can see or edit, and who viewed it."), icon: <Users />, tint: "var(--cat-water)" },
          ]}
        />
        <HubList
          title={t("AI & plan")}
          items={[
            { href: "/settings/ai", name: t("AI"), hint: t("Plus or your own Gemini key, models and limits"), icon: <Sparkles />, tint: "var(--yellow)" },
            { href: "/settings/plus", name: t("Daybeat Plus"), hint: t("Subscribe, or manage your plan"), icon: <Sparkles />, tint: "var(--yellow)" },
          ]}
        />
        <HubList
          title={t("Privacy & data")}
          items={[
            { href: "/settings/privacy", name: t("Privacy & data"), hint: t("App lock, download your data, delete your account."), icon: <Lock />, tint: "var(--fg-muted)" },
          ]}
        />
        <section id="device" className="space-y-2.5">
          <h2 className="px-1 text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("This device")}</h2>
          <FeedbackSettings />
          <InstallPrompt />
        </section>
        <SignOutButton />
        <p className="pt-2 text-center text-[12px] text-fg-muted">
          {t("Version")} {(process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7)}
        </p>
      </div>
    </>
  );
}
