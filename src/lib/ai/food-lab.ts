import "server-only";

import { GoogleGenAI } from "@google/genai";
import { mealCalcSchema } from "@/lib/ai/phase2-schemas";
import { clampToSchema, toGeminiSchema } from "@/lib/ai/schemas";
import { mealCalcSystemPrompt } from "@/lib/nutrition/meal-prompt";
import { STAPLE_BY_KEY, searchStaples } from "@/modules/nutrition/staples";
import { DISH_BY_KEY, dishNutrition } from "@/modules/nutrition/dishes";
import { computeItem, type CalcItem } from "@/modules/nutrition/compute";
import { plausibleKcal } from "@/modules/nutrition/usda-rank";
import { EVAL_MEALS } from "@/modules/nutrition/eval-meals";
import { localMeal } from "@/modules/nutrition/local-meal";
import { MODELS, cleanGeminiKey } from "@/lib/ai/retry";
import { withThinkingFallback } from "@/lib/ai/gemini";
import { estimateUsd } from "@/lib/ai/profile";
import { USD_INR } from "@/lib/ai/budget";

export type LabConfig = { model: "lite" | "flash" | "pro"; thinking: "minimal" | "low" };
export type LabRow = {
  config: LabConfig;
  meals: number;
  inRange: number;
  /** Average distance outside the reference range, as % of its middle (0 when inside). */
  avgMissPct: number;
  inrPerMeal: number;
  avgTokens: { input: number; output: number; thinking: number };
  avgMs: number;
  failed: number;
  misses: string[];
  /** With Daybeat's free local parser first: share in range and cost per meal across all 25. */
  withLocal: { inRange: number; inrPerMeal: number };
};

const strongStaple = (name: string) =>
  searchStaples(name, 3).find((s) => name.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !["pink", "fresh", "raw", "ripe"].includes(w)).every((w) => `${s.name} ${s.aliases}`.toLowerCase().includes(w)));

const miss = (kcal: number, min: number, max: number) => (kcal >= min && kcal <= max ? 0 : Math.abs(kcal < min ? min - kcal : kcal - max) / ((min + max) / 2));

/** The everyday meals through one model, the way the app logs them (same prompt, same food data). */
async function runConfig(ai: GoogleGenAI, config: LabConfig): Promise<LabRow> {
  const model = MODELS[config.model === "lite" ? "lite" : config.model === "pro" ? "best" : "standard"];
  const system = mealCalcSystemPrompt({ foods: [], recipes: [] });
  const rows = await Promise.all(EVAL_MEALS.map(async ([text, min, max]) => {
    const t0 = Date.now();
    try {
      const r = await withThinkingFallback(model, config.thinking, (thinking) => ai.models.generateContent({
        model,
        contents: `Local time: 13:00.\nWhat I ate: ${text}`,
        config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: toGeminiSchema(mealCalcSchema), temperature: 0.1, ...thinking, abortSignal: AbortSignal.timeout(90_000) },
      }));
      const parsed = mealCalcSchema.parse(clampToSchema(JSON.parse(r.text!), mealCalcSchema));
      let kcal = 0;
      for (const it of parsed.items) {
        const dish = it.dish_key ? DISH_BY_KEY[it.dish_key] : undefined;
        const calc: CalcItem = {
          description: it.description, quantity: it.quantity, irritants: [], estimate: it.estimate,
          recipe: dish ? { id: dish.key, title: dish.name, servings: it.dish_servings ?? 1, perServing: dishNutrition(dish), servingG: dish.servingG, kind: "dish" } : null,
          components: dish ? [] : it.components.map((c) => {
            const byKey = c.staple_key ? STAPLE_BY_KEY[c.staple_key] : undefined;
            const s = byKey && plausibleKcal(byKey.per100.calories, c.kcal_per_100g, 3) ? byKey : strongStaple(c.name);
            const ok = s && plausibleKcal(s.per100.calories, c.kcal_per_100g);
            return { name: c.name, grams: c.grams, per100: ok ? s!.per100 : null };
          }),
        };
        kcal += computeItem(calc).nutrients.calories ?? 0;
      }
      const u = r.usageMetadata ?? {};
      const usage = { input: u.promptTokenCount ?? 0, output: u.candidatesTokenCount ?? 0, thinking: u.thoughtsTokenCount ?? 0 };
      const inr = estimateUsd({ model, input_tokens: usage.input, output_tokens: usage.output, thinking_tokens: usage.thinking }) * USD_INR;
      return { text, min, max, kcal: Math.round(kcal), usage, inr, ms: Date.now() - t0, ok: true };
    } catch {
      return { text, min, max, kcal: 0, usage: { input: 0, output: 0, thinking: 0 }, inr: 0, ms: Date.now() - t0, ok: false };
    }
  }));
  const ok = rows.filter((r) => r.ok);
  const avg = (f: (r: (typeof rows)[number]) => number) => (ok.length ? ok.reduce((a, r) => a + f(r), 0) / ok.length : 0);
  const pass = (r: (typeof rows)[number]) => r.ok && r.kcal >= r.min && r.kcal <= r.max;
  // Local parser first: meals it handles are free and (tested) in range; the rest use this model.
  const local = rows.map((r) => { const l = localMeal(r.text); return l ? l.reduce((a, i) => a + i.estimate.calories, 0) : null; });
  const withLocalPass = rows.filter((r, i) => (local[i] !== null ? local[i]! >= r.min && local[i]! <= r.max : pass(r))).length;
  const withLocalCost = rows.reduce((a, r, i) => a + (local[i] !== null ? 0 : r.inr), 0) / rows.length;
  return {
    config,
    meals: rows.length,
    inRange: rows.filter(pass).length,
    avgMissPct: Math.round(avg((r) => miss(r.kcal, r.min, r.max)) * 1000) / 10,
    inrPerMeal: Math.round(avg((r) => r.inr) * 1000) / 1000,
    avgTokens: { input: Math.round(avg((r) => r.usage.input)), output: Math.round(avg((r) => r.usage.output)), thinking: Math.round(avg((r) => r.usage.thinking)) },
    avgMs: Math.round(avg((r) => r.ms)),
    failed: rows.length - ok.length,
    misses: rows.filter((r) => r.ok && !pass(r)).map((r) => `${r.text}: ${r.kcal} (${r.min}–${r.max})`),
    withLocal: { inRange: withLocalPass, inrPerMeal: Math.round(withLocalCost * 1000) / 1000 },
  };
}

/** Runs the lab on the app's Gemini key. */
export async function runFoodLab(configs: LabConfig[]): Promise<LabRow[]> {
  const key = cleanGeminiKey(process.env.GEMINI_API_KEY);
  if (!key) throw new Error("GEMINI_API_KEY isn't set.");
  const ai = new GoogleGenAI({ apiKey: key });
  return Promise.all(configs.map((c) => runConfig(ai, c)));
}

/** What the local parser alone does with the same meals (free, no key needed). */
export function localLab() {
  const rows = EVAL_MEALS.map(([text, min, max]) => { const l = localMeal(text); const kcal = l ? Math.round(l.reduce((a, i) => a + i.estimate.calories, 0)) : null; return { text, kcal, ok: kcal !== null && kcal >= min && kcal <= max }; });
  return { handled: rows.filter((r) => r.kcal !== null).length, inRange: rows.filter((r) => r.ok).length, meals: rows.length };
}
