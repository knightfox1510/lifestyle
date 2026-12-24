/**
 * How drinking affects the rest of your day and week, from what you logged and what else Daybeat knows (weight,
 * medicines, training, bladder diary). Plain guidance, not medical advice. Pure.
 */
export type EffectNote = { key: string; tone: "danger" | "warn" | "info"; text: string; vars?: Record<string, string | number> };

/**
 * Medicines that don't mix with alcohol, by ingredient (lower case), and why. Matched against your active
 * medicines' names and ingredients.
 */
const INTERACTIONS: [string[], string][] = [
  [["metronidazole", "tinidazole", "disulfiram", "flagyl", "secnidazole"], "a severe reaction (flushing, vomiting, racing heart)"],
  [["paracetamol", "acetaminophen", "dolo", "crocin", "calpol"], "extra strain on the liver"],
  [["metformin"], "a rare but serious build-up of lactic acid"],
  [["insulin", "glimepiride", "gliclazide", "glipizide", "glibenclamide"], "dangerously low blood sugar"],
  [["warfarin", "acenocoumarol"], "bleeding risk changing"],
  [["alprazolam", "clonazepam", "lorazepam", "diazepam", "zolpidem", "etizolam"], "heavy drowsiness and slowed breathing"],
  [["tramadol", "codeine", "morphine", "oxycodone", "tapentadol"], "heavy drowsiness and slowed breathing"],
  [["gabapentin", "pregabalin"], "extra drowsiness and dizziness"],
  [["cetirizine", "levocetirizine", "hydroxyzine", "chlorpheniramine", "promethazine", "diphenhydramine"], "extra drowsiness"],
  [["amitriptyline", "nortriptyline", "sertraline", "fluoxetine", "escitalopram", "paroxetine", "mirtazapine", "duloxetine"], "worse mood, drowsiness and less effect from the medicine"],
  [["isoniazid", "rifampicin", "ketoconazole", "methotrexate"], "liver damage"],
  [["ibuprofen", "diclofenac", "aspirin", "naproxen", "aceclofenac"], "stomach bleeding"],
  [["nitroglycerin", "isosorbide"], "a sudden drop in blood pressure"],
];

export function interactingMedicines(meds: { name: string; ingredients?: string | null }[]): { name: string; why: string }[] {
  const out: { name: string; why: string }[] = [];
  for (const m of meds) {
    const hay = `${m.name} ${m.ingredients ?? ""}`.toLowerCase();
    const hit = INTERACTIONS.find(([words]) => words.some((w) => hay.includes(w)));
    if (hit && !out.some((o) => o.name === m.name)) out.push({ name: m.name, why: hit[1] });
  }
  return out;
}

/** Hours until today's alcohol has cleared: the liver handles about 0.1 g per kg of body weight an hour. */
export function hoursToClear(alcoholG: number, weightKg: number | null): number {
  const rate = 0.1 * (weightKg && weightKg > 30 ? weightKg : 70);
  return Math.ceil((alcoholG / rate) * 2) / 2;
}

/**
 * The week against low-risk drinking guidance: at most 10 standard drinks (100 g) a week and 4 (40 g) on any day.
 * No amount is safe for health; less is better.
 */
export function weekBand(weekG: number, heaviestDayG: number): "none" | "low" | "over_day" | "over_week" {
  if (weekG <= 0) return "none";
  if (weekG > 100) return "over_week";
  if (heaviestDayG > 40) return "over_day";
  return "low";
}

export function alcoholEffects(o: {
  todayG: number;
  todayKcal: number;
  weightKg: number | null;
  medicines: { name: string; ingredients?: string | null }[];
  trainedRecently: boolean;
  bladderOn: boolean;
  sleepTracked: boolean;
}): EffectNote[] {
  if (o.todayG <= 0) return [];
  const notes: EffectNote[] = [];
  const hours = hoursToClear(o.todayG, o.weightKg);
  notes.push({ key: "drive", tone: "danger", text: "Don't drive for at least {h} hours. India's limit (30 mg per 100 ml of blood) can be crossed with a single drink.", vars: { h: hours } });
  for (const m of interactingMedicines(o.medicines)) notes.push({ key: `med_${m.name}`, tone: "danger", text: "{med} and alcohol: risk of {why}. Ask your doctor before drinking.", vars: { med: m.name, why: m.why } });
  notes.push({ key: "food", tone: "info", text: "{kcal} kcal of empty energy today: in Food as one line, with no nutrients.", vars: { kcal: o.todayKcal } });
  notes.push({ key: "water", tone: "info", text: "Alcohol makes you lose water: have a glass of water with each drink." });
  notes.push({ key: "sleep", tone: "warn", text: o.sleepTracked ? "Expect lighter, shorter deep sleep tonight and a lower readiness tomorrow." : "Expect lighter sleep tonight, even if you fall asleep faster." });
  if (o.trainedRecently) notes.push({ key: "recovery", tone: "warn", text: "Drinking within a day of training slows muscle repair. Keep protein up and drink water." });
  if (o.bladderOn) notes.push({ key: "bladder", tone: "warn", text: "Alcohol irritates the bladder: expect more urgency and night-time trips." });
  return notes;
}
