import Link from "next/link";
import type { Metadata } from "next";
import { LogoMark } from "@/components/logo";
import { BRAND } from "@/lib/brand";
import { latestRelease } from "@/lib/app-release";

export const metadata: Metadata = { title: `Get the Android app · ${BRAND.name}` };

/** Download the Android app (APK) straight from here: no Play Store needed. */
export default async function Download() {
  const r = await latestRelease();
  const mb = r ? Math.round((r.size / 1048576) * 10) / 10 : null;
  const date = r ? new Date(r.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <main className="min-h-dvh bg-bg text-fg">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
        <Link href="/" className="flex items-center gap-2 font-display text-[20px]"><LogoMark className="size-8" />{BRAND.name}</Link>
        <Link href="/login" className="rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-cream">Sign in</Link>
      </header>
      <section className="mx-auto max-w-3xl space-y-5 px-5 pb-16">
        <h1 className="text-[40px] leading-tight tracking-[-0.03em]">{BRAND.name} for Android<span className="text-orange">.</span></h1>
        <p className="text-[16px] text-fg/80">The whole app full-screen, plus home-screen widgets: your day, water, next up, groceries, recomp and more. Updates to the app itself arrive on their own; the download is only for the widgets and the icon.</p>
        {r ? (
          <div className="rounded-[26px] bg-ink p-5 text-cream">
            <a href={r.url} className="pressable inline-flex items-center gap-2 rounded-full bg-yellow px-6 py-3.5 text-[17px] font-semibold text-ink" download>⬇ Download the app</a>
            <p className="mt-3 text-[13px] opacity-75">Version {r.versionName} ({r.versionCode}){mb ? ` · ${mb} MB` : ""}{date ? ` · ${date}` : ""}</p>
            {r.notes ? <p className="mt-1 text-[13px] opacity-75">What’s new: {r.notes}</p> : null}
          </div>
        ) : (
          <p className="rounded-2xl bg-surface-2 p-4 text-[15px]">The download will be here shortly. Meanwhile, open {BRAND.name} in Chrome and choose “Add to home screen”: it works the same.</p>
        )}
        <div className="space-y-2 rounded-[22px] bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
          <h2 className="font-display text-[22px]">Installing</h2>
          <ol className="ml-5 list-decimal space-y-1.5 text-[15px]">
            <li>Tap <b>Download the app</b> on your Android phone, then open the file.</li>
            <li>If Android asks, allow your browser to <b>install unknown apps</b> (it’s only for this install; you can switch it off after).</li>
            <li>Google Play Protect may say it doesn’t recognise the developer, because the app isn’t from the Play Store. Tap <b>More details → Install anyway</b>.</li>
            <li>Open {BRAND.name}, sign in, and long-press your home screen to add widgets.</li>
          </ol>
          <p className="text-[13px] text-fg-muted">Updating: when a new version is out, {BRAND.name} tells you inside the app. Download it the same way; it installs over the old one and keeps everything.</p>
        </div>
        <div id="iphone" className="space-y-3 rounded-[22px] bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
          <h2 className="font-display text-[22px]">On iPhone or iPad</h2>
          <p className="text-[14px] text-fg-muted">No App Store needed: {BRAND.name} installs straight from Safari and opens full screen like any app, with reminders.</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-[14px]">
            <li>Open <b>{BRAND.site.replace(/^https?:\/\//, "")}</b> in <b>Safari</b> (it has to be Safari).</li>
            <li>Tap the <b>Share</b> button (the square with an arrow), then <b>Add to Home Screen</b>, then <b>Add</b>.</li>
            <li>Open {BRAND.name} from the new icon and sign in.</li>
            <li>For reminders: Settings → Notifications → <b>Turn on for this device</b>, and allow notifications. (Needs iOS 16.4 or later.)</li>
          </ol>
          <p className="text-[13px] text-fg-muted">Updates arrive by themselves, every time you open it. Home-screen widgets are Android-only for now.</p>
        </div>
      </section>
    </main>
  );
}
