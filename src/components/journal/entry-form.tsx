"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, Textarea, cx } from "@/components/ui";
import { useToast, haptic } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { saveEntry } from "@/app/(app)/journal/actions";
import { MOODS } from "@/modules/goals/review";
import { useSafeTransition } from "@/lib/use-safe";

/** One day's entry: how it felt (one tap) and a few words. Saved on the button, so nothing is lost by accident. */
export function EntryForm({ date, initialBody, initialMood, canWrite, dayIndex }: { date: string; initialBody: string; initialMood: number | null; canWrite: boolean; dayIndex: number }) {
  const t = useT();
  const { toast } = useToast();
  const [body, setBody] = useState(initialBody);
  const [mood, setMood] = useState<number | null>(initialMood);
  const [saved, setSaved] = useState({ body: initialBody, mood: initialMood });
  const [pending, start] = useSafeTransition();
  // Typing before the page has loaded its script would be mixed with the saved text when it does, so the box waits.
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const dirty = body.trim() !== saved.body.trim() || mood !== saved.mood;
  const prompts = [
    t("What went well today?"),
    t("What's one thing you're grateful for?"),
    t("What took more energy than it should have?"),
    t("What did you learn today?"),
    t("Who made your day better?"),
    t("What would make tomorrow a good day?"),
    t("What are you proud of this week?"),
  ];
  const moodLabel = (n: number) => t(MOODS[n - 1].label);

  function save() {
    start(async () => {
      const r = await saveEntry({ date, body, mood });
      if (r.error) return void toast(r.error, { tone: "error" });
      haptic(10);
      setSaved({ body: body.trim(), mood });
      toast(t("Saved."));
    });
  }

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label={t("How was the day?")} className="grid grid-cols-5 gap-2">
        {MOODS.map((m) => (
          <button
            key={m.n}
            role="radio"
            aria-checked={mood === m.n}
            disabled={!canWrite}
            onClick={() => setMood(mood === m.n ? null : m.n)}
            className={cx(
              "pressable flex flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 text-[12px]",
              mood === m.n ? "border-transparent bg-fg text-bg" : "border-border text-fg-muted hover:bg-surface-2",
            )}
          >
            <span className="text-[22px] leading-none" aria-hidden>{m.emoji}</span>
            {moodLabel(m.n)}
          </button>
        ))}
      </div>
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        readOnly={!canWrite || !hydrated}
        rows={5}
        maxLength={5000}
        aria-label={t("Your entry")}
        placeholder={prompts[dayIndex % prompts.length]}
      />
      {canWrite ? (
        <div className="flex items-center gap-3">
          <Button onClick={save} pending={pending} disabled={!dirty}>{t("Save entry")}</Button>
          <span className="text-[12px] text-fg-muted" aria-live="polite">{dirty ? t("Not saved yet") : body || mood ? t("Saved") : ""}</span>
        </div>
      ) : null}
    </div>
  );
}
