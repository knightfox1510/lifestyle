"use client";

import { usePathname } from "next/navigation";
import { ScreenHero } from "@/components/blocks";

export type HeroSpec = { path: string; title: string; subtitle?: string; kicker?: string; scene?: "hills" | "peaks" };

/** Shows a screen top only on the matching path (a feature's main screen); its sub-pages keep their own titles. */
export function PathHero({ heroes }: { heroes: HeroSpec[] }) {
  const path = usePathname();
  const h = heroes.find((x) => x.path === path);
  return h ? <ScreenHero title={h.title} subtitle={h.subtitle} kicker={h.kicker} scene={h.scene} /> : null;
}
