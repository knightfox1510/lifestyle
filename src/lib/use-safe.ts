"use client";

import { useActionState, useCallback, useTransition } from "react";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { safely, saveError } from "@/lib/offline-safe";

/**
 * `useTransition` for saves. A call that throws (no signal) shows a message and leaves the screen as it was;
 * React's own would replace the whole page with the error screen.
 */
export function useSafeTransition() {
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const t = useT();
  const safeStart = useCallback(
    (run: () => unknown) =>
      start(async () => {
        try {
          await run();
        } catch (e) {
          toast(t(saveError(e)), { tone: "error" });
        }
      }),
    [toast, t],
  );
  return [pending, safeStart] as const;
}

/** `useActionState` for forms: the same, with the message returned as the form's error. */
export function useSafeActionState<S, P>(action: (state: Awaited<S>, payload: P) => S | Promise<S>, initial: Awaited<S>) {
  return useActionState<S, P>(async (state, payload) => (await safely(async () => action(state, payload))) as Awaited<S>, initial);
}
