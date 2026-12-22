import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { BRAND, CONSENT_VERSION } from "@/lib/brand";
import { LogoMark } from "@/components/logo";
import { ConsentForm } from "./form";
import { safeNext } from "./safe-next";

export const metadata = { title: "Before you start" };

/** Once per person (and again if the wording changes): what Daybeat does with your data, and your consent. */
export default async function ConsentPage({ searchParams }: PageProps<"/consent">) {
  const { profile } = await getUser();
  const next = safeNext((await searchParams).next);
  if ((profile as { consent_version?: string | null } | null)?.consent_version === CONSENT_VERSION) redirect(next);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-6">
      <p className="flex items-center gap-2 font-display text-[22px]"><LogoMark className="size-9" />{BRAND.name}</p>
      <div className="space-y-3 rounded-[22px] bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
        <h1 className="font-display text-[26px] leading-tight">Before you start<span className="text-orange">.</span></h1>
        <ul className="space-y-2 text-[14px] text-fg-muted">
          <li>🔒 What you log (food, medicines, weight, cycle, records…) is <b className="text-fg">private to you</b> until you choose to share a feature with your partner.</li>
          <li>✨ AI only sees what you send it, when you use an AI feature. Progress photos and your journal never go to AI.</li>
          <li>🗑️ Download or delete everything any time in Settings → Privacy &amp; data. Deleting your account withdraws this consent.</li>
          <li>📮 Questions or complaints: our <Link href="/contact" className="text-accent underline">grievance officer</Link>.</li>
        </ul>
        <ConsentForm next={next} />
      </div>
    </main>
  );
}
