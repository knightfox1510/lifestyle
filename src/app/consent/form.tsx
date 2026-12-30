"use client";

import Link from "next/link";

import { Button, Checkbox, Notice } from "@/components/ui";
import { acceptConsent } from "./actions";
import { useSafeActionState } from "@/lib/use-safe";

export function ConsentForm({ next }: { next: string }) {
  const [state, action, pending] = useSafeActionState(acceptConsent, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Checkbox name="agree" required label={<>I agree to the <Link href="/terms" target="_blank" className="text-accent underline">terms</Link> and the <Link href="/privacy" target="_blank" className="text-accent underline">privacy policy</Link>, and I consent to Daybeat storing and processing what I log, including health data, to run the app for me.</>} />
      <Checkbox name="adult" required label="I’m 18 or older." />
      {state?.error ? <Notice tone="danger">{state.error}</Notice> : null}
      <Button type="submit" pending={pending} className="w-full">Continue</Button>
    </form>
  );
}
