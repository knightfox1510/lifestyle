"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { Button, Checkbox, Field, Input, Notice, Select } from "@/components/ui";

import type { NotificationPrefs } from "@/lib/types";
import { removePushSubscription, saveNotificationPrefs, savePushSubscription, sendTestNotification } from "./actions";
import { useSafeTransition, useSafeActionState } from "@/lib/use-safe";
import { safely } from "@/lib/offline-safe";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "checking" | "unsupported" | "ios-install" | "denied" | "off" | "on";

export function PushToggle({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<{ tone: "accent" | "danger"; text: string } | null>(null);
  const [pending, start] = useSafeTransition();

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
    const res = await safely(() => savePushSubscription(sub.toJSON(), navigator.userAgent));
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

type Row = { key: string; label: string; hint: string; module?: string | string[] };

/** The reminder kinds, grouped by what they're about; a row only shows when its feature is on. */
const SECTIONS: { id: string; title: string; rows: Row[] }[] = [
  {
    id: "health",
    title: "Medicines & health",
    rows: [
      { key: "medicines", label: "Medicine doses", hint: "At each scheduled dose time", module: "medicines" },
      { key: "body_habits", label: "Body habits", hint: "Weigh in on Mondays and Thursdays, a monthly progress photo, and protein still to go at 6:30 pm.", module: "body_recomp" },
      { key: "body_day", label: "Your planned day", hint: "A nudge at each planned walk, 15 minutes before the gym and 30 minutes before bed.", module: "body_recomp" },
      { key: "fitness", label: "Classes & workouts", hint: "Before each scheduled class", module: "fitness" },
      { key: "child", label: "Child", hint: "Upcoming vaccinations", module: "child" },
    ],
  },
  {
    id: "home",
    title: "Home & family",
    rows: [
      { key: "expiries", label: "Food expiring", hint: "Daily, for pantry items expiring today or tomorrow", module: "pantry" },
      { key: "renewals", label: "Documents & subscriptions", hint: "Passports, insurance and IDs from 60 days before expiry; subscriptions 3 days before renewal", module: ["documents", "subscriptions"] },
      { key: "maintenance", label: "Home maintenance", hint: "When a task is coming due", module: "maintenance" },
      { key: "occasions", label: "Birthdays & anniversaries", hint: "A few days before, and on the day", module: "occasions" },
      { key: "travel", label: "Trips", hint: "A week and two days before, with what's left to pack", module: "travel" },
      { key: "partner_updates", label: "Partner updates", hint: "When your partner closes their day or cheers you on." },
    ],
  },
  {
    id: "day",
    title: "Your day",
    rows: [
      { key: "planner", label: "Plan and chores", hint: "Steps due or late, a day still to plan chores due and jar top-ups (morning), and a journal prompt in the evening.", module: ["goals", "chores", "jars", "journal"] },
      { key: "close_day", label: "Close your day", hint: "One evening nudge, only if something is left: missed doses, water, meals or the check-in." },
    ],
  },
  {
    id: "news",
    title: "Summaries & news",
    rows: [
      { key: "digest", label: "Weekly summary", hint: "Sunday evening: wins, things to watch and what's coming up" },
      { key: "news", label: "News from Daybeat", hint: "Now and then: new features and important changes. Never ads." },
      { key: "emails", label: "Emails from Daybeat", hint: "A welcome, a note after a few quiet days, and a monthly recap if you don't open the app much." },
    ],
  },
];

const DEFAULTS = { medicines: true, fitness: true, expiries: true, renewals: true, maintenance: true, child: true, digest: true, digest_ai: false, planner: true, body_habits: true, body_day: true, news: true, emails: true, close_day_smart: true, occasions: true, travel: true, water: false, water_target_ml: null, water_interval_min: 120, water_start: "08:00", water_end: "19:30", close_day: true, close_day_time: "21:00", partner_updates: true, daily_hour: 9, quiet_start: null, quiet_end: null, dose_alert_family: false, dose_alert_after: 60 };

function Section({ id, title, summary, open, children }: { id: string; title: string; summary: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details id={id} open={open} className="group rounded-2xl bg-surface-2/50 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="block truncate text-[13px] text-fg-muted">{summary}</span>
        </span>
        <span aria-hidden className="text-fg-muted transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="space-y-3 px-4 pb-4">{children}</div>
    </details>
  );
}

/**
 * What to be reminded about, in sections that open one at a time, each with a one-line summary. Saves as you go,
 * like the rest of Settings. Rows for features that are off aren't shown (their choice is kept).
 */
export function PrefsForm({ prefs, waterGoal, modules }: { prefs: NotificationPrefs | null; waterGoal: number | null; modules: string[] }) {
  const t = useT();
  const [state, action] = useSafeActionState(saveNotificationPrefs, null);
  const [, startSaving] = useSafeTransition();
  const p = { ...DEFAULTS, ...(prefs ?? {}) } as typeof DEFAULTS & Record<string, unknown>;
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === "boolean")) as Record<string, boolean>);
  const [vals, setVals] = useState({ daily_hour: String(p.daily_hour), quiet_start: (p.quiet_start as string | null)?.slice(0, 5) ?? "", quiet_end: (p.quiet_end as string | null)?.slice(0, 5) ?? "", water_interval_min: String(p.water_interval_min), water_start: String(p.water_start).slice(0, 5), water_end: String(p.water_end).slice(0, 5), close_day_time: String(p.close_day_time).slice(0, 5), dose_alert_after: String(p.dose_alert_after ?? 60) });
  const form = useRef<HTMLFormElement>(null);
  const shows = (r: Row) => !r.module || (Array.isArray(r.module) ? r.module : [r.module]).some((m) => modules.includes(m));
  const save = () => form.current?.requestSubmit();
  const box = (key: string, label: string, hint: string) => (
    <Checkbox key={key} name={key} checked={Boolean(on[key])} onChange={(e) => setOn({ ...on, [key]: e.target.checked })} label={t(label)} hint={t(hint)} />
  );
  const countOn = (rows: Row[]) => {
    const shown = rows.filter(shows);
    const n = shown.filter((r) => on[r.key]).length;
    return n === shown.length ? t("All on") : n === 0 ? t("All off") : t("{n} of {total} on", { n, total: shown.length });
  };
  const target = Number(p.water_target_ml) || waterGoal || 2000;
  const interval = Number(vals.water_interval_min);
  return (
    <form
      ref={form}
      // Sent by hand, not as a form action: a form action resets the form after saving, which would show the old
      // choices again while these switches are kept in state.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startSaving(() => action(data));
      }}
      className="space-y-3"
      onChange={(e) => { const el = e.target as unknown as HTMLInputElement; if (el.type === "checkbox" || el.tagName === "SELECT") setTimeout(save, 0); }}
      onBlur={(e) => { const el = e.target as unknown as HTMLInputElement; if (el.tagName === "INPUT" && el.type !== "checkbox" && el.checkValidity()) save(); }}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{t("What to remind me about")}</h2>
        <span className="text-[12px] text-fg-muted" aria-live="polite">{state?.error ? <span className="text-danger">{state.error}</span> : state?.ok ? t("Saved") : t("Changes save as you go.")}</span>
      </div>

      {/* Rows for features that are off: keep their choice. */}
      {SECTIONS.flatMap((s) => s.rows).filter((r) => !shows(r) && on[r.key]).map((r) => <input key={r.key} type="hidden" name={r.key} value="on" />)}
      {/* The water target is set in My targets; it's kept as it is here. */}
      <input type="hidden" name="water_target_ml" value={p.water_target_ml == null ? "" : String(p.water_target_ml)} />

      <Section id="when" title={t("When")} summary={`${t("Daily reminders at {time}", { time: `${vals.daily_hour.padStart(2, "0")}:00` })}${vals.quiet_start && vals.quiet_end ? ` · ${t("quiet {from}–{to}", { from: vals.quiet_start, to: vals.quiet_end })}` : ""}`}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("Daily reminders at")} hint={t("Refills, chores, tests and other once-a-day reminders")}>
            <Select name="daily_hour" value={vals.daily_hour} onChange={(e) => setVals({ ...vals, daily_hour: e.target.value })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
            </Select>
          </Field>
          <Field label={t("Quiet from")} hint={t("Medicines still come through")}>
            <Input type="time" name="quiet_start" value={vals.quiet_start} onChange={(e) => setVals({ ...vals, quiet_start: e.target.value })} />
          </Field>
          <Field label={t("Quiet until")}>
            <Input type="time" name="quiet_end" value={vals.quiet_end} onChange={(e) => setVals({ ...vals, quiet_end: e.target.value })} />
          </Field>
        </div>
      </Section>

      {SECTIONS.map((sec) => {
        const rows = sec.rows.filter(shows);
        if (!rows.length) return null;
        return (
          <Section key={sec.id} id={sec.id} title={t(sec.title)} summary={countOn(sec.rows)}>
            {rows.map((r) => (
              <div key={r.key} className="space-y-2">
                {box(r.key, r.label, r.hint)}
                {r.key === "medicines" ? (
                  <div className="space-y-2 pl-7">
                    {box("dose_alert_family", "Tell family if a dose is late", "Family you share Medicines with get one heads-up when a dose still isn't marked, never which medicine. Those who can edit your medicines can tap “took it” to log it for you.")}
                    {on.dose_alert_family ? (
                      <Field label={t("Tell them after")} className="max-w-40">
                        <Select name="dose_alert_after" value={vals.dose_alert_after} onChange={(e) => setVals({ ...vals, dose_alert_after: e.target.value })}>
                          {[30, 60, 90, 120].map((m) => <option key={m} value={m}>{m < 60 ? t("{n} minutes", { n: m }) : m === 60 ? t("1 hour") : t("{n} hours", { n: m / 60 })}</option>)}
                        </Select>
                      </Field>
                    ) : <input type="hidden" name="dose_alert_after" value={vals.dose_alert_after} />}
                    <a href="#handover" className="block text-[13px] font-medium text-accent">{t("Unwell? Hand your alarms to someone")} ↓</a>
                  </div>
                ) : null}
                {r.key === "close_day" && on.close_day ? (
                  <div className="space-y-2 pl-7">
                    <Field label={t("At")} className="max-w-40">
                      <Input type="time" name="close_day_time" value={vals.close_day_time} onChange={(e) => setVals({ ...vals, close_day_time: e.target.value })} required />
                    </Field>
                    {box("close_day_smart", "Learn my usual time", "After you've closed the day five times, the nudge comes about 20 minutes before your usual time instead.")}
                  </div>
                ) : null}
                {r.key === "digest" && on.digest ? <div className="pl-7">{box("digest_ai", "Write the weekly summary with AI", "Off: built from your week's numbers, free and instant. On: written by AI from the same numbers plus a short health summary, sent in Google's half-price batch mode, so it can arrive a little after 6 pm.")}</div> : null}
              </div>
            ))}
            {/* Medicines off for this household: its family-alert settings are kept as they are. */}
            {sec.id === "health" && !rows.some((r) => r.key === "medicines") ? <><input type="hidden" name="dose_alert_after" value={vals.dose_alert_after} />{on.dose_alert_family ? <input type="hidden" name="dose_alert_family" value="on" /> : null}</> : null}
          </Section>
        );
      })}
      {!on.close_day ? <><input type="hidden" name="close_day_time" value={vals.close_day_time} />{on.close_day_smart ? <input type="hidden" name="close_day_smart" value="on" /> : null}</> : null}
      {!on.digest && on.digest_ai ? <input type="hidden" name="digest_ai" value="on" /> : null}

      <Section id="water" title={t("Water")} summary={on.water ? t("Every {every}, {from}–{to} · target {ml} ml", { every: interval < 60 ? `${interval} min` : `${interval / 60} h`, from: vals.water_start, to: vals.water_end, ml: target.toLocaleString("en-IN") }) : t("Off")}>
        {box("water", "💧 Water reminders", "Only when you're behind for the time of day, and not if you drank in the last 45 minutes. Tap “+250 ml” on the notification to log it.")}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("Every")}>
            <Select name="water_interval_min" value={vals.water_interval_min} onChange={(e) => setVals({ ...vals, water_interval_min: e.target.value })}>
              {[45, 60, 90, 120, 150, 180].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`.replace(".5 h", "½ h")}</option>)}
            </Select>
          </Field>
          <Field label={t("From")}>
            <Input type="time" name="water_start" value={vals.water_start} onChange={(e) => setVals({ ...vals, water_start: e.target.value })} required />
          </Field>
          <Field label={t("Last reminder")} hint={t("Earlier evenings mean fewer night-time bathroom trips")}>
            <Input type="time" name="water_end" value={vals.water_end} onChange={(e) => setVals({ ...vals, water_end: e.target.value })} required />
          </Field>
        </div>
        <p className="text-[13px] text-fg-muted">{t("Daily target: {ml} ml.", { ml: target.toLocaleString("en-IN") })} <Link href="/targets" className="font-medium text-accent">{t("Change it in My targets")}</Link></p>
      </Section>
    </form>
  );
}
