"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { featureFor } from "@/modules/tidy";

export const VISITS_KEY = "hearth:visits";
export const VISITS_SINCE_KEY = "hearth:visits:since";

/** Notes, on this device only, the day you last opened each feature (for "haven't used it in a while?"). */
export function VisitTracker({ hrefs }: { hrefs: { key: string; href: string }[] }) {
  const path = usePathname();
  useEffect(() => {
    try {
      const today = new Date().toLocaleDateString("en-CA");
      if (!localStorage.getItem(VISITS_SINCE_KEY)) localStorage.setItem(VISITS_SINCE_KEY, today);
      const key = featureFor(path, hrefs);
      if (!key) return;
      const v = JSON.parse(localStorage.getItem(VISITS_KEY) ?? "{}") as Record<string, string>;
      if (v[key] !== today) localStorage.setItem(VISITS_KEY, JSON.stringify({ ...v, [key]: today }));
    } catch {}
  }, [path, hrefs]);
  return null;
}
