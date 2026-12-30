"use client";

import { useEffect } from "react";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";

/**
 * With no signal, a form that saves isn't sent at all: what you typed stays in it. (Once sent, React empties a
 * form whether or not it got through.) Only forms that save: searches and ones handled on the phone go on as usual.
 */
export function OfflineForms() {
  const { toast } = useToast();
  const t = useT();
  useEffect(() => {
    const guard = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null;
      if (navigator.onLine || !form) return;
      // How React marks a form whose action is a function, before and after the page has taken over.
      const saves = form.getAttribute("action")?.startsWith("javascript:") || form.getAttribute("method")?.toLowerCase() === "post";
      if (!saves) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      toast(t("You're offline. Nothing was saved. Try again when you're back online."), { tone: "error" });
    };
    window.addEventListener("submit", guard, true);
    return () => window.removeEventListener("submit", guard, true);
  }, [toast, t]);
  return null;
}
