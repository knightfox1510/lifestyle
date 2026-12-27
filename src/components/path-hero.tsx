"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ScreenHero } from "@/components/blocks";

export type HeroSpec = { path: string; title: string; subtitle?: string; kicker?: string; scene?: "hills" | "peaks"; compact?: boolean };

/** Shows a screen top only on the matching path (a feature's main screen); its sub-pages keep their own titles. */
export function PathHero({ heroes, fallback = null }: { heroes: HeroSpec[]; /** Shown on the feature's other screens (the plain title). */ fallback?: ReactNode }) {
  const path = usePathname();
  const h = heroes.find((x) => x.path === path);
  return h ? <ScreenHero title={h.title} subtitle={h.subtitle} kicker={h.kicker} scene={h.scene} compact={h.compact} /> : <>{fallback}</>;
}
