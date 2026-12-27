/** "You're 40 g short": ideas to close the protein gap, from your own foods first. Pure. */

export type Diet = "any" | "vegetarian" | "eggetarian" | "vegan" | "jain" | "pescatarian" | "non_vegetarian";
export type Idea = { name: string; protein: number; calories: number; yours: boolean };

// Everyday Indian options, per usual serving. `kind` decides which diets they suit.
const STAPLES: (Omit<Idea, "yours"> & { kind: "veg" | "egg" | "fish" | "meat" | "vegan" })[] = [
  { name: "Paneer bhurji (100 g paneer)", protein: 18, calories: 300, kind: "veg" },
  { name: "Soya chunks curry (50 g dry)", protein: 26, calories: 220, kind: "vegan" },
  { name: "Greek yogurt or hung curd (200 g)", protein: 18, calories: 150, kind: "veg" },
  { name: "Moong dal chilla (2)", protein: 14, calories: 260, kind: "vegan" },
  { name: "Roasted chana (50 g)", protein: 10, calories: 180, kind: "vegan" },
  { name: "Whey protein shake (1 scoop)", protein: 24, calories: 120, kind: "veg" },
  { name: "Tofu stir-fry (150 g)", protein: 18, calories: 200, kind: "vegan" },
  { name: "2 boiled eggs", protein: 12, calories: 150, kind: "egg" },
  { name: "Egg bhurji (3 eggs)", protein: 18, calories: 280, kind: "egg" },
  { name: "Grilled fish (150 g)", protein: 30, calories: 200, kind: "fish" },
  { name: "Chicken tikka (150 g)", protein: 35, calories: 260, kind: "meat" },
];

const fits = (diet: Diet, kind: (typeof STAPLES)[number]["kind"]) => {
  if (diet === "vegan") return kind === "vegan";
  if (diet === "vegetarian" || diet === "jain") return kind === "vegan" || kind === "veg";
  if (diet === "eggetarian") return kind === "vegan" || kind === "veg" || kind === "egg";
  if (diet === "pescatarian") return kind !== "meat";
  return true;
};

/** What a logged food is, from its name: meat, fish, egg or (by default) vegetarian. For your own past foods. */
export function kindOfFood(name: string): "meat" | "fish" | "egg" | "veg" {
  const n = name.toLowerCase();
  if (/\b(chicken|mutton|lamb|goat|beef|pork|bacon|ham|keema|kheema|meat|sausage|salami|pepperoni|turkey|duck)\b/.test(n)) return "meat";
  if (/\b(fish|prawns?|shrimps?|tuna|salmon|crab|surmai|pomfret|bangda|rohu|seafood)\b/.test(n)) return "fish";
  if (/\b(eggs?|omelett?e|anda)\b/.test(n)) return "egg";
  return "veg";
}

/**
 * Up to three ideas for a protein gap: foods you've eaten at least twice with a good amount of
 * protein (most protein per calorie, closest to the gap), topped up with everyday staples that fit
 * your diet. Nothing for a gap under 10 g.
 */
export function proteinIdeas(history: { description: string; protein_g: number | null; calories: number | null }[], gap: number, diet: Diet = "any", n = 3): Idea[] {
  if (gap < 10) return [];
  const by = new Map<string, { name: string; count: number; p: number; k: number }>();
  for (const e of history) {
    if (!e.protein_g || e.protein_g < 8) continue;
    const key = e.description.trim().toLowerCase();
    const row = by.get(key) ?? { name: e.description.trim(), count: 0, p: 0, k: 0 };
    row.count += 1;
    row.p += Number(e.protein_g);
    row.k += Number(e.calories ?? 0);
    by.set(key, row);
  }
  const score = (p: number, k: number) => (p / Math.max(50, k)) * 100 - Math.abs(gap - p) / 10;
  const mine = [...by.values()]
    // Your own repeats, but only ones that suit the diet you set (someone else's chicken curry isn't an idea for you).
    .filter((r) => r.count >= 2 && fits(diet, kindOfFood(r.name)))
    .map((r) => ({ name: r.name, protein: Math.round(r.p / r.count), calories: Math.round(r.k / r.count), yours: true }))
    .sort((a, b) => score(b.protein, b.calories) - score(a.protein, a.calories))
    .slice(0, n);
  const staples = STAPLES.filter((s) => fits(diet, s.kind) && !mine.some((m) => m.name.toLowerCase() === s.name.toLowerCase()))
    .sort((a, b) => score(b.protein, b.calories) - score(a.protein, a.calories))
    .map((s) => ({ name: s.name, protein: s.protein, calories: s.calories, yours: false }));
  return [...mine, ...staples].slice(0, n);
}
