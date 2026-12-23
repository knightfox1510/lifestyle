import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { adminStats } from "@/lib/admin-stats";
import { addDays, todayIn, shortDate } from "@/lib/dates";
import { Card } from "@/components/ui";
import { ScreenHero, StatChips } from "@/components/blocks";
import { MODULE_BY_KEY } from "@/modules/registry";
import { createAdminClient } from "@/lib/supabase/admin";
import { AnnounceForm } from "./announce-form";
import { AdminNav } from "./admin-nav";
import { AiAccessSwitch, GrantPlus, TrialDays } from "./plus-controls";
import { aiAccessMode } from "@/lib/plus";

export const metadata = { title: "Admin" };

/** For the app's admins (ADMIN_EMAILS): who's using it and how, and announcements. Counts only. */
export default async function AdminPage() {
  const session = await getSession();
  if (!isAdmin(session.email)) notFound();
  const today = todayIn(session.profile.timezone);
  const db = createAdminClient();
  const [s, { data: past }, mode, { data: fb }, { data: errs }, { count: errWeek }, { data: trial }] = await Promise.all([
    adminStats(today),
    createAdminClient().from("announcements").select("id, title, pushed, created_at").order("created_at", { ascending: false }).limit(5),
    aiAccessMode({ supabase: createAdminClient() }),
    db.from("feedback").select("id, kind, message, path, app_version, created_at, user_id").order("created_at", { ascending: false }).limit(20),
    db.from("app_errors").select("id, created_at, source, path, message").order("created_at", { ascending: false }).limit(10),
    db.from("app_errors").select("id", { count: "exact", head: true }).gte("created_at", `${addDays(today, -6)}T00:00:00Z`),
    db.from("app_settings").select("value").eq("key", "trial_days").maybeSingle(),
  ]);
  const funnelTop = Math.max(1, s.funnel[0].n);
  const feedback = (fb ?? []) as { id: string; kind: string; message: string; path: string | null; app_version: string | null; created_at: string; user_id: string | null }[];
  const nameOf = new Map(s.recent.map((u) => [u.id, u.name || u.email || ""]));
  const errors = (errs ?? []) as { id: number; created_at: string; source: string; path: string | null; message: string }[];
  const peak = Math.max(1, ...s.signups.map((x) => x.n));
  return (
    <div className="space-y-4">
      <ScreenHero title="Admin" subtitle="People, usage and announcements. Counts and account details only: nobody's entries." />
      <AdminNav at="overview" />
      <StatChips items={[{ tone: "blue", value: String(s.users), label: "people" }, { tone: "green", value: String(s.active.week), label: "active this week" }, { tone: "yellow", value: String(s.households), label: "households" }, { tone: "lilac", value: String(s.couples), label: "couples" }]} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">Active</h2>
          <p className="text-[14px]">Today <b>{s.active.today}</b> · 7 days <b>{s.active.week}</b> · 30 days <b>{s.active.month}</b></p>
          <p className="text-[14px]">Notifications on: <b>{s.pushUsers}</b> · Phone widgets: <b>{s.widgetUsers}</b></p>
          <p className="text-[14px]">AI this month: <b>{s.ai.calls}</b> calls, <b>{s.ai.households}</b> households, <b>{(s.ai.tokens / 1000).toFixed(0)}k</b> tokens</p>
        </Card>
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">Sign-ups, last 8 weeks</h2>
          <ol className="flex h-20 items-end gap-1.5">
            {s.signups.map((w) => (
              <li key={w.week} className="flex h-full flex-1 flex-col justify-end text-center" title={`${shortDate(w.week)}: ${w.n}`}>
                <span className="block rounded-t-md bg-blue" style={{ height: `${Math.max(3, (w.n / peak) * 64)}px` }} />
                <span className="mt-1 text-[11px] text-fg-muted">{w.n}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">Features households have on</h2>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] sm:grid-cols-3">
          {s.modules.map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span className="truncate">{MODULE_BY_KEY[k]?.name ?? k}</span><b className="tabular-nums">{n}</b></li>)}
        </ul>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">From sign-up to paying</h2>
        <p className="text-[12px] text-fg-muted">People who signed up in the last 8 weeks (at least 8 days ago).</p>
        <ol className="space-y-1.5">
          {s.funnel.map((f) => (
            <li key={f.label} className="grid grid-cols-[150px_1fr_70px] items-center gap-2 text-[13px]">
              <span>{f.label}</span>
              <span className="h-3 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-accent" style={{ width: `${(f.n / funnelTop) * 100}%` }} /></span>
              <span className="text-right tabular-nums"><b>{f.n}</b> {s.funnel[0].n ? `${Math.round((f.n / s.funnel[0].n) * 100)}%` : ""}</span>
            </li>
          ))}
        </ol>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-[13px] font-semibold">Plus and AI · {s.plusHouseholds} Plus {s.plusHouseholds === 1 ? "household" : "households"}</h2>
        <p className="text-[13px] text-fg-muted">Who gets AI on your Gemini key. Households with their own key always can. Give your own household Plus before switching to Plus only.</p>
        <AiAccessSwitch mode={mode} />
        <p className="text-[13px] text-fg-muted">On Plus now: {s.plusBy.razorpay} paying · {s.plusBy.trial} on trial · {s.plusBy.referral} from referrals · {s.plusBy.admin} given. {s.referrals} households joined through a friend.</p>
        <TrialDays days={Number(trial?.value ?? 0)} />
        <GrantPlus households={s.householdList} />
      </Card>
      <Card className="space-y-3">
        <h2 className="text-[13px] font-semibold">Announce something</h2>
        <AnnounceForm />
        {past?.length ? (
          <ul className="space-y-1 border-t border-border pt-2 text-[13px] text-fg-muted">
            {(past as { id: string; title: string; pushed: boolean; created_at: string }[]).map((a) => <li key={a.id}>{shortDate(a.created_at.slice(0, 10))} · {a.title}{a.pushed ? " · sent" : ""}</li>)}
          </ul>
        ) : null}
      </Card>
      <Card id="feedback" className="space-y-2">
        <h2 className="text-[13px] font-semibold">Feedback</h2>
        {feedback.length ? (
          <ul className="divide-y divide-border text-[14px]">
            {feedback.map((f) => (
              <li key={f.id} className="py-2">
                <p className="text-[12px] text-fg-muted">{f.kind} · {shortDate(f.created_at.slice(0, 10))} · {(f.user_id && nameOf.get(f.user_id)) || "someone"} · {f.path ?? ""} · {f.app_version ?? ""}</p>
                <p className="whitespace-pre-wrap">{f.message}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-fg-muted">None yet. People send it from Family → You → Help & feedback.</p>}
      </Card>
      <Card id="errors" className="space-y-2">
        <h2 className="text-[13px] font-semibold">Problems the app ran into · {errWeek ?? 0} in 7 days</h2>
        {errors.length ? (
          <ul className="divide-y divide-border text-[13px]">
            {errors.map((e) => (
              <li key={e.id} className="py-1.5">
                <span className="text-fg-muted">{new Date(e.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {e.path ?? "?"} · {e.source}</span>
                <span className="block truncate font-mono text-[12px]">{e.message}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-fg-muted">✓ None.</p>}
        <p className="text-[12px] text-fg-muted">You get a notification when something breaks (at most one an hour), if notifications are on for your phone.</p>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">Newest people</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-fg-muted"><tr><th className="py-1 pr-3 font-medium">Name</th><th className="pr-3 font-medium">Email</th><th className="pr-3 font-medium">Household</th><th className="pr-3 font-medium">Joined</th><th className="font-medium">Last seen</th></tr></thead>
            <tbody className="divide-y divide-border">
              {s.recent.map((u) => (
                <tr key={u.id}><td className="py-1.5 pr-3">{u.name}</td><td className="pr-3">{u.email}</td><td className="pr-3">{u.household}</td><td className="pr-3 tabular-nums">{u.joined}</td><td className="tabular-nums">{u.lastSeen ?? "–"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
