"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Button, Checkbox, Field, Input, Notice, Select } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import type { NotificationPrefs } from "@/lib/types";
import { removePushSubscription, saveNotificationPrefs, savePushSubscription, sendTestNotification } from "./actions";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "checking" | "unsupported" | "ios-install" | "denied" | "off" | "on";

export function PushToggle({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<{ tone: "accent" | "danger"; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
      let next: State;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) next = ios && !standalone ? "ios-install" : "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        next = sub ? "on" : "off";
      }
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setMsg(null);
    if (!vapidKey) return setMsg({ tone: "danger", text: "Push isn't configured on the server yet (NEXT_PUBLIC_VAPID_PUBLIC_KEY)." });
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setState(permission === "denied" ? "denied" : "off");
      return;
    }
    const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey) });
    const res = await savePushSubscription(sub.toJSON(), navigator.userAgent);
    if (res.error) setMsg({ tone: "danger", text: res.error });
    else {
      setState("on");
      setMsg({ tone: "accent", text: res.message ?? "On." });
    }
  }

  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      // Stop the phone's subscription even if the server copy couldn't be removed: no more pushes either way.
      await removePushSubscription(sub.endpoint).catch(() => undefined);
      await sub.unsubscribe();
    }
    setState("off");
  }

  return (
    <div className="space-y-2">
      {state === "ios-install" ? (
        <Notice>On iPhone/iPad, notifications only work once Daybeat is installed: tap Share → Add to Home Screen, open it from the Home Screen, then come back here.</Notice>
      ) : state === "unsupported" ? (
        <Notice>This browser doesn&apos;t support web notifications.</Notice>
      ) : state === "denied" ? (
        <Notice tone="danger">Notifications are blocked for this site. Allow them in your browser or system settings, then reload.</Notice>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {state === "on" ? (
            <>
              <span className="text-sm">✓ Notifications are on for this device.</span>
              <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => {
                const r = await sendTestNotification();
                setMsg(r.error ? { tone: "danger", text: r.error } : { tone: "accent", text: r.message ?? "Sent." });
              })}>Send a test</Button>
              <Button size="sm" variant="ghost" onClick={() => start(disable)}>Turn off</Button>
            </>
          ) : (
            <Button onClick={() => start(enable)} disabled={pending || state === "checking"}>🔔 Turn on notifications</Button>
          )}
        </div>
      )}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </div>
  );
}

export function PrefsForm({ prefs, waterGoal }: { prefs: NotificationPrefs | null; waterGoal: number | null }) {
  const [state, action] = useActionState(saveNotificationPrefs, null);
  const p = prefs ?? { medicines: true, fitness: true, expiries: true, renewals: true, maintenance: true, child: true, digest: true, digest_ai: false, planner: true, body_habits: true, news: true, emails: true, close_day_smart: true, occasions: true, travel: true, water: false, water_target_ml: null, water_interval_min: 120, water_start: "08:00", water_end: "19:30", close_day: true, close_day_time: "21:00", partner_updates: true, daily_hour: 9, quiet_start: null, quiet_end: null };
  const rows: [keyof typeof p, string, string][] = [
    ["medicines", "Medicine doses", "At each scheduled dose time"],
    ["fitness", "Classes & workouts", "Before each scheduled class"],
    ["expiries", "Food expiring", "Daily, for pantry items expiring today or tomorrow"],
    ["renewals", "Documents & subscriptions", "Passports, insurance and IDs from 60 days before expiry; subscriptions 3 days before renewal"],
    ["maintenance", "Home maintenance", "When a task is coming due"],
    ["child", "Child", "Upcoming vaccinations"],
    ["occasions", "Birthdays & anniversaries", "A few days before, and on the day"],
    ["travel", "Trips", "A week and two days before, with what's left to pack"],
    ["digest", "Weekly summary", "Sunday evening: wins, things to watch and what's coming up"],
  ];
  return (
    <form action={action} className="space-y-4">
      <h2 className="font-semibold">What to notify me about</h2>
      <div className="space-y-2.5">
        {rows.map(([k, label, hint]) => (
          <Checkbox key={k} name={k} defaultChecked={Boolean(p[k])} label={label} hint={hint} />
        ))}
        <div className="space-y-2 pl-6">
          <Checkbox name="dose_alert_family" defaultChecked={Boolean((p as { dose_alert_family?: boolean }).dose_alert_family)} label="Tell family if a dose is late" hint="Family you share Medicines with get one heads-up when a dose still isn't marked, never which medicine. Those who can edit your medicines can tap “took it” to log it for you." />
          <Field label="Tell them after" className="max-w-40">
            <Select name="dose_alert_after" defaultValue={String((p as { dose_alert_after?: number }).dose_alert_after ?? 60)}>
              {[30, 60, 90, 120].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : m === 60 ? "1 hour" : `${m / 60} hours`}</option>)}
            </Select>
          </Field>
        </div>
        <div className="pl-6">
          <Checkbox name="digest_ai" defaultChecked={Boolean(p.digest_ai)} label="Write the weekly summary with AI" hint="Off: built from your week's numbers, free and instant. On: written by AI from the same numbers plus a short health summary, sent in Google's half-price batch mode, so it can arrive a little after 6 pm." />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Daily reminders at">
          <Select name="daily_hour" defaultValue={String(p.daily_hour)}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>
            ))}
          </Select>
        </Field>
        <Field label="Quiet from" hint="No non-medicine notifications">
          <Input type="time" name="quiet_start" defaultValue={p.quiet_start?.slice(0, 5) ?? ""} />
        </Field>
        <Field label="Quiet until">
          <Input type="time" name="quiet_end" defaultValue={p.quiet_end?.slice(0, 5) ?? ""} />
        </Field>
      </div>
      <fieldset className="space-y-3 rounded-2xl bg-surface-2/60 p-4">
        <Checkbox name="body_habits" defaultChecked={p.body_habits !== false} label="Body habits" hint="Weigh in on Mondays and Thursdays, a monthly progress photo, and protein still to go at 6:30 pm." />
        <Checkbox name="news" defaultChecked={(p as { news?: boolean }).news !== false} label="News from Daybeat" hint="Now and then: new features and important changes. Never ads." />
        <Checkbox name="emails" defaultChecked={(p as { emails?: boolean }).emails !== false} label="Emails from Daybeat" hint="A welcome, a note after a few quiet days, and a monthly recap if you don't open the app much." />
        <Checkbox name="planner" defaultChecked={p.planner} label="Plan and chores" hint="Steps due or late, a day still to plan chores due and jar top-ups (morning), and a journal prompt in the evening." />
        <Checkbox name="close_day" defaultChecked={p.close_day} label="Close your day" hint="One evening nudge, only if something is left: missed doses, water, meals or the check-in." />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="At">
            <Input type="time" name="close_day_time" defaultValue={p.close_day_time.slice(0, 5)} required />
          </Field>
        </div>
        <Checkbox name="close_day_smart" defaultChecked={(p as { close_day_smart?: boolean }).close_day_smart !== false} label="Learn my usual time" hint="After you've closed the day five times, the nudge comes about 20 minutes before your usual time instead." />
        <Checkbox name="partner_updates" defaultChecked={p.partner_updates} label="Partner updates" hint="When your partner closes their day or cheers you on." />
      </fieldset>
      <fieldset className="space-y-3 rounded-2xl bg-surface-2/60 p-4">
        <Checkbox name="water" defaultChecked={p.water} label="💧 Water reminders" hint="Only when you're behind for the time of day, and not if you drank in the last 45 minutes. Tap “+250 ml” on the notification to log it." />
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Daily target (ml)" hint={waterGoal ? `Your food goal: ${waterGoal} ml` : "Blank = 2000 ml"}>
            <Input type="number" name="water_target_ml" min={500} max={6000} step={100} defaultValue={p.water_target_ml ?? ""} placeholder={String(waterGoal ?? 2000)} />
          </Field>
          <Field label="Every">
            <Select name="water_interval_min" defaultValue={String(p.water_interval_min)}>
              {[45, 60, 90, 120, 150, 180].map((m) => (
                <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`.replace(".5 h", "½ h")}</option>
              ))}
            </Select>
          </Field>
          <Field label="From">
            <Input type="time" name="water_start" defaultValue={p.water_start.slice(0, 5)} required />
          </Field>
          <Field label="Last reminder" hint="Earlier evenings mean fewer night-time bathroom trips">
            <Input type="time" name="water_end" defaultValue={p.water_end.slice(0, 5)} required />
          </Field>
        </div>
      </fieldset>
      <ActionMessage state={state} />
      <SubmitButton>Save</SubmitButton>
    </form>
  );
}
