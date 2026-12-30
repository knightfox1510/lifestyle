"use client";

import { useState } from "react";
import { Button, Field, Textarea, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { sendFeedback } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

const KINDS = [["idea", "💡 Idea"], ["problem", "🐞 Something's wrong"], ["question", "❓ Question"], ["other", "💬 Other"]] as const;

/** Send feedback: what kind, a message; the page, app version and phone go along to help find problems. */
export function FeedbackForm({ from }: { from?: string }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("idea");
  const [message, setMessage] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const apk = (() => { try { return localStorage.getItem("hearth:apk-version"); } catch { return null; } })();
          const r = await sendFeedback({ kind, message, path: from ?? undefined, appVersion: apk ? `android ${apk}` : "web", userAgent: navigator.userAgent.slice(0, 300) });
          toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
          if (!r.error) setMessage("");
        });
      }}
    >
      <div role="radiogroup" aria-label={t("What kind?")} className="flex flex-wrap gap-1.5">
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cx("pressable rounded-full px-3.5 py-2 text-[13px] font-medium", kind === k ? "bg-ink text-cream" : "bg-surface-2")}>{t(label)}</button>
        ))}
      </div>
      <Field label={t("Message")}>
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={2000} required placeholder={t("What would make Daybeat better for you? If something broke, what were you doing?")} />
      </Field>
      <p className="text-[12px] text-fg-muted">{t("Sent with the app version and phone type, to help find problems. Never your entries.")}</p>
      <Button type="submit" pending={pending} disabled={message.trim().length < 3}>{t("Send")}</Button>
    </form>
  );
}
