/** Foods to leave out of suggested meals: the person's "Avoid / dislike" and their recorded allergies. Pure. */

/** A word someone might write, and what it covers in meal names. */
const GROUPS: Record<string, string[]> = {
  dairy: ["milk", "paneer", "curd", "buttermilk", "chaas", "raita", "lassi", "cheese", "whey", "ghee", "yogurt", "yoghurt"],
  lactose: ["milk", "paneer", "curd", "buttermilk", "chaas", "raita", "lassi", "cheese", "whey"],
  gluten: ["roti", "bread", "toast", "sandwich", "wheat", "thalipeeth", "upma", "chapati"],
  wheat: ["roti", "bread", "toast", "sandwich", "wheat", "thalipeeth", "chapati"],
  nuts: ["nut", "almond", "cashew", "walnut", "peanut"],
  peanut: ["peanut"],
  egg: ["egg", "omelette"],
  seafood: ["fish", "prawn"],
  shellfish: ["prawn"],
  soy: ["soy", "soya", "tofu"],
  soya: ["soy", "soya", "tofu"],
};
const stem = (w: string) => w.replace(/(ies)$/, "y").replace(/(?<!s)s$/, "");

/** The words to look for, from free text such as "mushrooms, very spicy food" or an allergy's title ("Peanut allergy"). */
export function avoidTerms(texts: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const phrase of texts.flatMap((t) => (t ?? "").toLowerCase().split(/[,;\n/]|\band\b/))) {
    const p = phrase.replace(/\b(allergy|allergic|intolerance|intolerant|to|no|very|food|products?)\b/g, " ").replace(/\s+/g, " ").trim();
    if (p.length < 3) continue;
    const s = stem(p);
    for (const w of GROUPS[p] ?? GROUPS[s] ?? [s]) out.add(w);
  }
  return [...out];
}

/** Whether a food's name or portion mentions anything to avoid (whole words, singular or plural). */
export function hasAvoided(text: string, terms: string[]): boolean {
  if (!terms.length) return false;
  const t = text.toLowerCase();
  return terms.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?\\b`).test(t));
}
