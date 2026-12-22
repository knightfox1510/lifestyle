import { getSession } from "@/lib/session";
import { Badge, Card, PageHeader, buttonClass } from "@/components/ui";
import { loadMeetings } from "@/lib/calendar/feed";
import { todayIn } from "@/lib/dates";
import { ConnectForm } from "./client";
import { disconnectCalendar } from "./actions";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Work calendar" };

export default async function CalendarSettings() {
  const session = await getSession();
  const tz = session.profile.timezone;
  const r = await loadMeetings(session.supabase, session.userId, tz, todayIn(tz));
  const connected = r.connected;

  return (
    <>
      <PageHeader title="Work calendar" subtitle="Let Daybeat see your meetings so it can plan water, meals, doses and workouts around them." />
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Outlook</h2>
            {connected ? <Badge>{r.error ? "Problem" : `${r.meetings.length} today`}</Badge> : <Badge>Not connected</Badge>}
          </div>
          {connected && r.error ? <p role="alert" className="text-sm text-danger">{r.error}</p> : null}
          <ConnectForm connected={connected} />
          {connected ? (
            <ActionForm action={disconnectCalendar}><button className={buttonClass("ghost", "sm")}>Disconnect and forget the link</button></ActionForm>
          ) : null}
        </Card>

        <Card className="space-y-2 text-sm">
          <h2 className="font-semibold">How to get the link</h2>
          <ol className="list-decimal space-y-1 pl-5 text-fg-muted">
            <li>Open Outlook on the web (outlook.office.com) and sign in with your work account.</li>
            <li>Settings (gear) → Calendar → Shared calendars.</li>
            <li>Under &quot;Publish a calendar&quot; choose your calendar and set permissions to <b>Can view all details</b> (or &quot;titles and locations&quot;).</li>
            <li>Press Publish, then copy the <b>ICS</b> link (not the HTML one) and paste it above.</li>
          </ol>
          <p className="text-fg-muted">If &quot;Publish a calendar&quot; is missing, your organisation has turned it off. Ask IT, or tell me and I&apos;ll add a Microsoft sign-in route that works with their approval.</p>
        </Card>

        <Card className="space-y-1 text-sm text-fg-muted">
          <h2 className="font-semibold text-fg">What happens to your meetings</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>The link is encrypted before it is saved, and only Daybeat&apos;s server reads it.</li>
            <li>Meetings aren&apos;t stored. They&apos;re fetched when needed and held in memory for a few minutes.</li>
            <li>Only you see them. Your partner and household members never do.</li>
            <li>On phone widgets, meeting titles are hidden unless you chose to show names for that phone.</li>
            <li>Anyone holding the link can read your calendar, so don&apos;t share it. Unpublish it in Outlook to cut it off for good.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
