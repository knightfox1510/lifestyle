/**
 * Which Gemini model each feature uses (pure; unit-tested). Features fall in three tiers:
 *  - everyday: logging and reading (meals, labels, scans, quick log): cheap, fast, high volume;
 *  - planning: ideas and plans (meal ideas, week plans, Ask AI): a little more thought;
 *  - health: reasoning over health data (coach, visit summary, medicine checks, reports).
 * Each tier is "auto" (Daybeat's own pick per feature) or one model for the whole tier.
 */
import { MODELS } from "@/lib/ai/retry";
import type { FeatureProfile } from "@/lib/ai/profile";

export const TIERS = ["everyday", "planning", "health"] as const;
export type Tier = (typeof TIERS)[number];
export const MODEL_CHOICES = ["auto", "lite", "flash", "pro"] as const;
export type ModelChoice = (typeof MODEL_CHOICES)[number];
export type TierModels = Partial<Record<Tier, ModelChoice>>;

const PLANNING = new Set(["meal_ideas", "what_to_order", "plan_recipe", "week_plan", "trip_plan", "nutrition_goals", "weekly_digest", "assistant", "watch_suggest"]);

export function tierFor(feature: string, profile: Pick<FeatureProfile, "deep">): Tier {
  if (profile.deep) return "health";
  return PLANNING.has(feature) ? "planning" : "everyday";
}

export const TIER_LABEL: Record<Tier, { name: string; what: string }> = {
  everyday: { name: "Everyday logging", what: "Meals by text or photo, quick log, labels, receipts and shelf scans, menus" },
  planning: { name: "Plans and ideas", what: "Meal ideas, week plans, recipes, trip packing, Ask AI, the Sunday summary" },
  health: { name: "Health reasoning", what: "AI coach, doctor-visit summary, medicine safety checks, nutrition report, reading medical documents" },
};

export const CHOICE_LABEL: Record<ModelChoice, string> = {
  auto: "Recommended",
  lite: "Flash-Lite (cheapest)",
  flash: "Flash (balanced)",
  pro: "Pro (most capable, ~4× Flash)",
};

/**
 * The models to try, in order, for one feature. `override` (GEMINI_MODEL) wins over everything;
 * "auto" keeps the per-feature pick (Flash-Lite for simple reading, Pro for health only if the
 * household chose "Best"); a chosen model always falls back to a lighter one if it's busy.
 */
export function chainFor(opts: { choice: ModelChoice | undefined; profile: Pick<FeatureProfile, "deep" | "lite">; legacyBest: boolean; override?: string | null }): string[] {
  const o = opts.override?.trim();
  if (o) return [...new Set([o, o === MODELS.standard ? MODELS.lite : MODELS.standard])];
  const c = opts.choice ?? "auto";
  if (c === "lite") return [MODELS.lite, MODELS.standard];
  if (c === "flash") return [MODELS.standard, MODELS.lite];
  if (c === "pro") return [MODELS.best, MODELS.standard];
  if (opts.profile.lite) return [MODELS.lite, MODELS.standard];
  if (opts.profile.deep && opts.legacyBest) return [MODELS.best, MODELS.standard];
  return [MODELS.standard, MODELS.lite];
}

/** Clean what's stored (unknown tiers or values are dropped). */
export function cleanTierModels(raw: unknown): TierModels {
  const out: TierModels = {};
  if (raw && typeof raw === "object") for (const t of TIERS) {
    const v = (raw as Record<string, unknown>)[t];
    if (typeof v === "string" && (MODEL_CHOICES as readonly string[]).includes(v)) out[t] = v as ModelChoice;
  }
  return out;
}

/** On the app's key (Plus or free), Pro is only used where the admin's default allows it. */
export function effectiveChoice(tier: Tier, opts: { ownKey: boolean; household: TierModels; app: TierModels }): ModelChoice {
  if (opts.ownKey) return opts.household[tier] ?? "auto";
  return opts.app[tier] ?? "auto";
}
