/**
 * Goals the app can measure for you. Someone who types "Lose 6 kg" into Plan gets a goal they tick by hand,
 * which never sees their weigh-ins; these patterns spot such goals so the form can offer the measured kind.
 * English, Hindi and Marathi (and common Hinglish).
 */
export type Measured =
  | { kind: "weight"; direction: "lose" | "gain" | null; kg: number | null; absolute: boolean }
  | { kind: "workouts"; perWeek: number | null }
  | { kind: "protein"; grams: number | null }
  | { kind: "water"; litres: number | null }
  | { kind: "sleep"; hours: number | null };

const num = (s: string | undefined) => (s ? Number(s.replace(",", ".")) : null);
const KG = String.raw`(\d+(?:[.,]\d+)?)\s*(?:kg|kgs|kilos?|kilograms?|किलो|kilo)`;
const LB = String.raw`(\d+(?:[.,]\d+)?)\s*(?:lb|lbs|pounds?)`;

export function detectMeasured(raw: string): Measured | null {
  const s = ` ${raw.toLowerCase().replace(/\s+/g, " ").trim()} `;
  if (s.trim().length < 3) return null;

  // Weight: a number in kg/lb, or weight / fat words with a direction.
  const kgM = s.match(new RegExp(KG)) ?? null;
  const lbM = kgM ? null : s.match(new RegExp(LB));
  const kg = kgM ? num(kgM[1]) : lbM ? Math.round(num(lbM[1])! * 0.4536 * 10) / 10 : null;
  const lose = /\b(lose|losing|drop|shed|cut|burn|reduce|slim|trim|get rid of)\b|कम कर|घटा|कमी कर|उतार/.test(s);
  const gain = /\b(gain|put on|bulk|bulking|build up to|add)\b|बढ़ा|बढा|वाढव/.test(s);
  const weightWord = /\b(weight|weigh|fat|belly|tummy|pounds|kilos?|bmi|slim down|lean)\b|वज़न|वजन|चर्बी|पेट/.test(s);
  const reach = /\b(reach|get (?:down |up )?to|hit|be at|weigh|under|below)\b|तक|पर्यंत/.test(s);
  // "Run 5 km" is distance, not weight; "a 10 kg kettlebell" is gear.
  const notWeight = /\b(km|kms|kilomet|run|walk|lift|deadlift|squat|bench|press|kettlebell|dumbbell|bag|luggage|rice|atta|flour|sugar)\b/.test(s);
  if (!notWeight && (kg !== null || weightWord) && (lose || gain || reach || kg !== null)) {
    if (kg !== null || weightWord) {
      const direction = lose ? "lose" : gain ? "gain" : null;
      const absolute = kg !== null && !lose && !gain;
      if (kg !== null || lose || gain) return { kind: "weight", direction, kg, absolute };
    }
  }

  // Workouts a week: "gym 3 times a week", "work out 4x/week", "yoga every day".
  const active = /\b(gym|work ?out|workouts|train|training|exercise|lift|lifting|yoga|pilates|swim|cycle|cycling|run|running|walk|walking|cardio|strength)\b|व्यायाम|कसरत|जिम|योग/.test(s);
  const perWeek = s.match(/(\d+)\s*(?:x|×|times|days|bar|baar|वेळा|बार|दिन)\s*(?:a|per|\/|in a|each|every|हफ़्ते|आठवड)?\s*(?:week|wk|हफ़्ते|हफ्ते|आठवड)/);
  const daily = /\b(every ?day|daily|each day)\b|रोज़|रोज|दररोज/.test(s);
  if (active && (perWeek || daily) && !/\b(km|marathon|10k|5k|race)\b/.test(s)) {
    return { kind: "workouts", perWeek: perWeek ? Math.min(7, Number(perWeek[1])) : 7 };
  }

  // Protein grams.
  if (/\bprotein\b|प्रोटीन/.test(s)) {
    const g = s.match(/(\d+)\s*(?:g|grams?|gm)\b/);
    return { kind: "protein", grams: g ? Number(g[1]) : null };
  }

  // Water.
  if (/\b(water|hydrat)/.test(s) || /पानी|पाणी/.test(s)) {
    const l = s.match(/(\d+(?:[.,]\d+)?)\s*(?:l|litres?|liters?|लीटर|लिटर)\b/);
    const glasses = s.match(/(\d+)\s*(?:glasses|glass|गिलास|ग्लास)/);
    return { kind: "water", litres: l ? num(l[1]) : glasses ? Number(glasses[1]) * 0.25 : null };
  }

  // Sleep hours.
  if (/\bsleep\b|नींद|झोप/.test(s)) {
    const h = s.match(/(\d+(?:[.,]\d+)?)\s*(?:h|hrs?|hours?|घंटे|तास)\b/);
    return { kind: "sleep", hours: h ? num(h[1]) : null };
  }
  return null;
}

/** The target weight a goal points at, from the latest weight: "lose 6 kg" at 82 → 76; "reach 70 kg" → 70. */
export function targetWeight(m: Extract<Measured, { kind: "weight" }>, current: number | null): number | null {
  if (m.kg === null) return null;
  if (m.absolute || current === null) return m.absolute ? m.kg : null;
  const t = m.direction === "gain" ? current + m.kg : current - m.kg;
  return Math.round(t * 10) / 10;
}
