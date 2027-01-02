import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import { Badge, Card, PageHeader, buttonClass } from "@/components/ui";
import { PairPhone } from "./client";
import { revokeWidgetToken, setWidgetPrivacy } from "./actions";
import { ActionForm } from "@/components/action-form";
import { latestRelease } from "@/lib/app-release";
import { releasedAt } from "@/lib/app-version";
import { AppVersion } from "./app-version";

export const metadata = { title: "Phone alarms & widgets" };

type Row = { id: string; label: string; platform: "ios" | "android" | "other"; privacy: "private" | "full"; created_at: string; last_used_at: string | null };
const PLATFORM = { ios: "iPhone", android: "Android", other: "Other" } as const;

export default async function WidgetsPage() {
  const session = await getSession();
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("host") ?? "your-app"}`;
  const ua = h.get("user-agent") ?? "";
  const suggested = /iPhone|iPad/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "other";
  const { data } = await session.supabase.from("widget_tokens").select("id, label, platform, privacy, created_at, last_used_at").eq("user_id", session.userId).order("created_at");
  const rows = (data ?? []) as Row[];
  const release = await latestRelease();

  return (
    <>
      <PageHeader title="Phone alarms & widgets" subtitle="Medicine alarms that ring even on silent, and water, doses and groceries on your home screen (Android app)." />
      <div className="space-y-4">
        {suggested === "ios" ? null : <AppVersion latest={release} released={release ? releasedAt(release.publishedAt, session.profile.timezone) : null} />}
        <Card className="space-y-3">
          <h2 className="font-semibold">Pair a phone</h2>
          <p className="text-sm text-fg-muted">
            Each phone gets its own key, so you can remove one without signing out of the others. Your partner pairs their own phone from their own account and only ever sees their own day.
          </p>
          <PairPhone origin={origin} suggested={suggested} />
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Alarms on Android</h2>
          <p className="text-sm text-fg-muted">
            Once paired, the Android app can ring medicine doses, dose changes and planned tests (when to stop eating, when to leave) like an alarm: full screen, even on silent, with Taken, Snooze and Skip. With &ldquo;hide names&rdquo; on, the lock screen shows &ldquo;Medicine&rdquo; instead of the name.
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Pair this phone above (once).</li>
            <li>Open <strong>Daybeat alarms</strong> from your phone&apos;s app list (or long-press the Daybeat icon → <strong>Alarms &amp; widgets</strong>).</li>
            <li>Turn on <strong>Alarms</strong>, tap <strong>Allow</strong> for each item, then <strong>Ring a test alarm</strong>.</li>
          </ol>
          <a href="hearth-widget://setup" className={buttonClass("secondary", "sm")}>Open alarm settings on this phone</a>
          <p className="text-xs text-fg-muted">The button works on the Android phone with the Daybeat app installed.</p>
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Steps, sleep &amp; heart from your band (Health Connect)</h2>
          <p className="text-sm text-fg-muted">
            The same Android app reads what Zepp (Amazfit) and other band apps write to Health Connect, every few hours, and sends daily totals to Steps &amp; sleep. No exports or scripts.
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>In <strong>Zepp</strong>: Profile → Add accounts → <strong>Health Connect</strong>, and allow everything.</li>
            <li>Open <strong>Daybeat alarms</strong> (or long-press the Daybeat icon → <strong>Alarms &amp; widgets</strong>) and scroll to <strong>Steps, sleep &amp; heart</strong>, below Alarms.</li>
            <li>Tap <strong>Connect Health Connect</strong> and allow access, including in the background if it asks.</li>
          </ol>
          <a href="hearth-widget://setup" className={buttonClass("secondary", "sm")}>Open it on this phone</a>
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Paired phones</h2>
          {rows.length ? (
            <ul className="divide-y divide-border text-sm">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <div className="font-medium">{r.label} <Badge>{PLATFORM[r.platform]}</Badge></div>
                    <div className="text-xs text-fg-muted">
                      {r.privacy === "full" ? "Shows medicine names" : "Medicine names hidden"} · {r.last_used_at ? `last used ${new Date(r.last_used_at).toLocaleString("en-IN", { timeZone: session.profile.timezone })}` : "never used"}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <ActionForm action={setWidgetPrivacy.bind(null, r.id, r.privacy === "full" ? "private" : "full")}>
                      <button className={buttonClass("ghost", "sm")}>{r.privacy === "full" ? "Hide names" : "Show names"}</button>
                    </ActionForm>
                    <ActionForm action={revokeWidgetToken.bind(null, r.id)}><button className={buttonClass("ghost", "sm")}>Remove</button></ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">No phones paired yet.</p>
          )}
          <p className="text-xs text-fg-muted">Changes and removals take effect within a minute.</p>
        </Card>
      </div>
    </>
  );
}
