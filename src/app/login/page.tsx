import { Suspense } from "react";
import Link from "next/link";
import { LoginForm } from "./login-form";
import { LogoMark } from "@/components/logo";
import { I18nProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";
import { dictFor, makeT } from "@/lib/i18n/core";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const lang = await getLang();
  const t = makeT(lang);
  return (
    <I18nProvider lang={lang} dict={dictFor(lang)}>
      <main className="relative mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
        <Link href="/" className="absolute left-4 top-4 rounded-full px-3 py-2 text-[14px] font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">← {t("Back to home")}</Link>
        <div className="space-y-2 text-center">
          <LogoMark className="mx-auto size-16 drop-shadow" />
          <h1 className="text-[28px] font-display tracking-[-0.03em]">{t("Welcome to Daybeat")}</h1>
          <p className="text-sm text-fg-muted">{t("Health, food and household life, in one place, for you and your partner.")}</p>
        </div>
        <Suspense>
          <LoginForm />
        </Suspense>
      </main>
    </I18nProvider>
  );
}
