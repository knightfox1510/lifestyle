/**
 * The plan's food: ordinary Indian home meals in everyday portions (rotis, katoris, pieces) with calories and protein,
 * tagged by diet and cuisine. A day is built to add up to the targets, each meal can be swapped for one with similar
 * calories and protein, and what's actually logged in Food rebalances the meals still to come. Pure; unit-tested.
 */
import { hasAvoided } from "./avoid";

export type Slot = "breakfast" | "lunch" | "snack" | "dinner";
export const SLOTS: Slot[] = ["breakfast", "lunch", "snack", "dinner"];
export const SLOT_SHARE: Record<Slot, number> = { breakfast: 0.25, lunch: 0.32, snack: 0.13, dinner: 0.3 };
/** vegan < veg < egg < nonveg: a diet allows its level and below. */
type Level = "vegan" | "veg" | "egg" | "nonveg";
export type Cuisine = "north" | "south" | "west" | "any";
export type Diet = "any" | "vegetarian" | "eggetarian" | "vegan" | "jain" | "pescatarian" | "non_vegetarian";

export type Meal = { id: string; name: string; portion: string; slots: Slot[]; kcal: number; protein: number; carbs: number; fat: number; level: Level; jain?: boolean; fish?: boolean; /** Fine on a fasting (vrat) day: no grains or pulses. */ fast?: boolean; cuisine: Cuisine };

const m = (id: string, name: string, portion: string, slots: string, kcal: number, protein: number, carbs: number, fat: number, level: Level, cuisine: Cuisine, flags = ""): Meal => ({
  id, name, portion, slots: slots.split(",") as Slot[], kcal, protein, carbs, fat, level, cuisine, jain: flags.includes("jain"), fish: flags.includes("fish"), fast: flags.includes("fast"),
});

export const MEALS: Meal[] = [
  // Breakfast
  m("besan_chilla_paneer", "Besan chilla with paneer filling", "2 chillas, mint chutney", "breakfast", 380, 24, 36, 15, "veg", "north", "jain"),
  m("moong_chilla_curd", "Moong dal chilla with curd", "2 chillas, 1 katori curd", "breakfast,dinner", 340, 20, 40, 10, "veg", "any", "jain"),
  m("poha_milk", "Poha with peanuts and a glass of milk", "1½ plates, 1 glass milk", "breakfast", 430, 15, 60, 14, "veg", "west"),
  m("upma_curd", "Vegetable upma with curd", "1 plate, 1 katori curd", "breakfast", 380, 12, 55, 12, "veg", "south"),
  m("idli_sambar", "Idli with sambar", "3 idlis, 1 katori sambar", "breakfast,dinner", 320, 12, 60, 3, "vegan", "south"),
  m("omelette_toast_milk", "Two-egg omelette, toast and milk", "2 eggs, 2 slices, 1 glass", "breakfast", 450, 30, 40, 18, "egg", "any"),
  m("paneer_bhurji_roti", "Paneer bhurji with rotis", "1 katori bhurji, 2 rotis", "breakfast,dinner", 480, 26, 42, 22, "veg", "north"),
  m("oats_milk_nuts", "Oats with milk, banana and nuts", "1 bowl", "breakfast", 420, 16, 60, 13, "veg", "any", "jain"),
  m("curd_bowl", "Hung curd bowl with fruit and seeds", "1 bowl", "breakfast,snack", 320, 20, 34, 11, "veg", "any", "jain,fast"),
  m("sprouts_chaas", "Sprouts chaat and buttermilk", "1 bowl, 1 glass", "breakfast,snack", 300, 16, 42, 6, "veg", "west"),
  m("dosa_sambar", "Dosa with sambar and chutney", "2 dosas, 1 katori sambar", "breakfast,dinner", 450, 12, 66, 14, "vegan", "south"),
  m("tofu_bhurji_toast", "Tofu bhurji with toast", "1 katori, 2 slices", "breakfast", 380, 24, 34, 15, "vegan", "any"),
  m("eggs_fruit", "Three boiled eggs and a fruit", "3 eggs, 1 fruit", "breakfast", 300, 19, 22, 15, "egg", "any"),
  m("chicken_sandwich", "Chicken sandwich on whole wheat", "1 sandwich", "breakfast,dinner", 400, 28, 40, 12, "nonveg", "any"),
  m("thalipeeth_curd", "Thalipeeth with curd", "2 thalipeeth, 1 katori curd", "breakfast", 420, 14, 56, 15, "veg", "west"),
  m("ragi_dosa_sambar", "Ragi dosa with sambar", "2 dosas, 1 katori sambar", "breakfast,dinner", 380, 13, 62, 8, "vegan", "south"),
  // Lunch
  m("roti_dal_sabzi_curd", "Rotis, dal, sabzi, salad and curd", "2 rotis, 1 katori each", "lunch", 550, 22, 72, 17, "veg", "north"),
  m("rice_dal_sabzi_curd", "Rice, dal, sabzi and curd", "1 plate rice, 1 katori each", "lunch", 560, 18, 88, 13, "veg", "any"),
  m("rajma_chawal", "Rajma chawal with salad", "1 katori rajma, 1 plate rice", "lunch", 560, 20, 92, 10, "vegan", "north"),
  m("chole_roti", "Chole with rotis and salad", "1 katori chole, 2 rotis", "lunch", 580, 21, 82, 17, "vegan", "north"),
  m("paneer_sabzi_roti", "Paneer sabzi, rotis and salad", "1 katori paneer, 2 rotis", "lunch,dinner", 600, 30, 52, 28, "veg", "north"),
  m("sambar_rice_poriyal", "Sambar rice, poriyal and curd", "1 plate, 1 katori each", "lunch", 560, 17, 90, 12, "veg", "south"),
  m("bhakri_pithla", "Bhakri with pithla and salad", "2 bhakris, 1 katori pithla", "lunch", 520, 20, 74, 15, "veg", "west"),
  m("egg_curry_rice", "Egg curry with rice and salad", "2 eggs, 1 plate rice", "lunch", 560, 24, 74, 18, "egg", "any"),
  m("chicken_curry_roti", "Chicken curry, rotis and salad", "1 katori curry, 2 rotis", "lunch,dinner", 600, 40, 48, 25, "nonveg", "north"),
  m("fish_curry_rice", "Fish curry with rice and salad", "2 pieces, 1 plate rice", "lunch", 560, 34, 70, 14, "nonveg", "west", "fish"),
  m("soya_curry_roti", "Soya chunk curry with rotis", "1 katori, 2 rotis", "lunch,dinner", 540, 34, 62, 14, "vegan", "north"),
  m("curd_rice_sprouts", "Curd rice with a katori of sprouts", "1 plate, 1 katori", "lunch", 480, 18, 76, 11, "veg", "south"),
  m("moong_khichdi_curd", "Moong dal khichdi with curd", "1½ katori, 1 katori curd", "lunch,dinner", 470, 19, 72, 11, "veg", "any", "jain"),
  m("chicken_quinoa_bowl", "Grilled chicken and quinoa bowl", "1 bowl", "lunch,dinner", 480, 42, 40, 15, "nonveg", "any"),
  m("jain_dal_lauki", "Jain dal, rotis, lauki sabzi and curd", "2 rotis, 1 katori each", "lunch", 520, 21, 70, 15, "veg", "any", "jain"),
  m("veg_pulao_raita_paneer", "Vegetable pulao with raita and paneer cubes", "1 plate, 1 katori raita", "lunch", 590, 24, 80, 18, "veg", "north"),
  // Snacks
  m("chana_chaas", "Roasted chana and buttermilk", "1 handful, 1 glass", "snack", 220, 12, 28, 5, "veg", "any", "jain"),
  m("boiled_eggs", "Two boiled eggs", "2 eggs", "snack", 140, 12, 1, 10, "egg", "any"),
  m("shake_milk", "Protein shake with milk", "1 scoop, 1 glass", "snack", 250, 30, 18, 6, "veg", "any", "jain"),
  m("shake_water", "Protein shake with water", "1 scoop", "snack", 130, 24, 4, 2, "veg", "any", "jain"),
  m("plant_shake", "Plant or yeast protein shake", "1 scoop", "snack", 130, 24, 5, 2, "vegan", "any", "jain"),
  m("fruit_nuts", "A fruit and a handful of nuts", "1 fruit, 10–12 nuts", "snack", 200, 6, 22, 11, "vegan", "any", "jain,fast"),
  m("paneer_tikka_snack", "Paneer tikka", "100 g", "snack", 260, 18, 6, 18, "veg", "north"),
  m("sprouts_salad", "Sprouts salad", "1 bowl", "snack", 180, 11, 26, 3, "vegan", "any"),
  m("hung_curd", "A katori of hung curd", "1 katori", "snack", 150, 12, 8, 7, "veg", "any", "jain,fast"),
  m("chicken_tikka_snack", "Chicken tikka", "100 g", "snack", 200, 28, 4, 8, "nonveg", "north"),
  m("makhana_tea", "Roasted makhana and tea", "1 bowl, 1 cup", "snack", 170, 6, 26, 5, "veg", "any", "jain,fast"),
  m("soymilk_banana", "Soy milk and a banana", "1 glass, 1 banana", "snack", 230, 9, 40, 5, "vegan", "any", "jain"),
  m("dhokla", "Dhokla with green chutney", "4 pieces", "snack", 200, 8, 30, 5, "vegan", "west"),
  // Dinner
  m("tofu_bhurji_roti", "Tofu bhurji, a roti and salad", "1 katori, 1 roti", "dinner", 420, 26, 34, 18, "vegan", "north"),
  m("dal_roti_sabzi", "Dal, a roti, sabzi and salad", "1 roti, 1 katori each", "dinner", 420, 16, 58, 12, "vegan", "any"),
  m("paneer_tikka_roti", "Paneer tikka, salad and a roti", "150 g, 1 roti", "dinner", 480, 30, 30, 26, "veg", "north"),
  m("grilled_chicken_veg", "Grilled chicken, sautéed vegetables and a roti", "150 g, 1 roti", "dinner", 450, 40, 30, 17, "nonveg", "any"),
  m("egg_bhurji_roti", "Egg bhurji, a roti and salad", "3 eggs, 1 roti", "dinner", 400, 24, 26, 21, "egg", "any"),
  m("soup_paneer_sandwich", "Vegetable soup and a paneer sandwich", "1 bowl, 1 sandwich", "dinner", 400, 20, 44, 15, "veg", "any"),
  m("fish_tikka_roti", "Fish tikka, salad and a roti", "150 g, 1 roti", "dinner", 420, 36, 26, 17, "nonveg", "west", "fish"),
  m("chana_salad_bowl", "Chana salad bowl with curd dressing", "1 big bowl", "dinner", 380, 18, 50, 11, "veg", "any"),
  m("soya_pulao_raita", "Soya chunk pulao with raita", "1 plate, 1 katori raita", "dinner", 480, 28, 64, 11, "veg", "north"),
  m("bhakri_usal", "Bhakri with usal and salad", "1 bhakri, 1 katori usal", "dinner", 420, 18, 62, 10, "vegan", "west"),
  m("jain_paneer_roti", "Jain paneer sabzi with a roti", "1 katori, 1 roti", "dinner", 450, 24, 30, 25, "veg", "any", "jain"),
  // Fasting (vrat) days: no grains or pulses.
  m("sabudana_khichdi_curd", "Sabudana khichdi with peanuts and curd", "1 plate, 1 katori curd", "breakfast,lunch", 450, 12, 66, 15, "veg", "west", "fast"),
  m("rajgira_roti_paneer", "Rajgira rotis with paneer and curd", "2 rotis, 100 g paneer, 1 katori curd", "lunch,dinner", 560, 30, 50, 26, "veg", "any", "fast"),
  m("samak_khichdi_curd", "Samak rice khichdi with curd", "1 plate, 1 katori curd", "lunch,dinner", 430, 13, 66, 12, "veg", "any", "fast"),
  m("paneer_sweet_potato", "Paneer and sweet potato chaat", "100 g paneer, 1 sweet potato", "breakfast,snack,dinner", 380, 20, 34, 18, "veg", "any", "fast"),
  m("kuttu_cheela_curd", "Kuttu cheela with curd", "2 cheelas, 1 katori curd", "breakfast,dinner", 360, 14, 46, 12, "veg", "north", "fast"),
];
/** Small add-ons that close a day's gap: logged as a snack. */
export const EXTRAS: Meal[] = [
  m("x_milk", "A glass of milk", "1 glass (200 ml)", "snack", 120, 7, 10, 6, "veg", "any", "jain,fast"),
  m("x_eggs", "Two boiled eggs", "2 eggs", "snack", 140, 12, 1, 10, "egg", "any"),
  m("x_curd", "A katori of curd", "1 katori", "snack", 100, 6, 6, 5, "veg", "any", "jain,fast"),
  m("x_roti", "One more roti", "1 roti", "snack", 100, 3, 20, 1, "vegan", "any", "jain"),
  m("x_paneer", "Paneer cubes", "50 g", "snack", 130, 9, 2, 10, "veg", "any", "jain,fast"),
  m("x_chana", "Roasted chana", "1 handful", "snack", 120, 7, 18, 2, "vegan", "any", "jain"),
  m("x_fruit", "A fruit", "1 apple, guava or banana", "snack", 80, 1, 20, 0, "vegan", "any", "jain,fast"),
  m("x_soymilk", "A glass of soy milk", "1 glass", "snack", 100, 7, 6, 4, "vegan", "any", "jain"),
  m("x_tofu", "Tofu", "100 g", "snack", 145, 15, 3, 8, "vegan", "any", "jain"),
  m("x_chicken", "Grilled chicken", "100 g", "snack", 165, 31, 0, 4, "nonveg", "any"),
  m("x_dal", "A katori of dal", "1 katori", "snack", 150, 9, 22, 3, "vegan", "any"),
  m("x_shake", "Protein shake with water", "1 scoop", "snack", 130, 24, 4, 2, "veg", "any", "jain"),
  m("x_plant_shake", "Plant protein shake", "1 scoop", "snack", 130, 24, 5, 2, "vegan", "any", "jain"),
];
export const MEAL_BY_ID = new Map([...MEALS, ...EXTRAS].map((x) => [x.id, x]));

const RANK: Record<Level, number> = { vegan: 0, veg: 1, egg: 2, nonveg: 3 };
/** Whether a meal suits the diet (Jain: Jain-safe vegetarian only; pescatarian: eggs and fish). */
export function suits(x: Meal, diet: Diet): boolean {
  switch (diet) {
    case "vegan": return x.level === "vegan";
    case "jain": return Boolean(x.jain) && RANK[x.level] <= RANK.veg;
    case "vegetarian": return RANK[x.level] <= RANK.veg;
    case "eggetarian": return RANK[x.level] <= RANK.egg;
    case "pescatarian": return RANK[x.level] <= RANK.egg || Boolean(x.fish);
    default: return true;
  }
}

/** A day's food rule from the plan: no non-veg (meat, fish or eggs) or a fasting (vrat) day. */
export type DayRule = "veg" | "fast" | null;

/** The diet for a day with a rule: a no-non-veg day caps it at vegetarian (vegan and Jain stay as they are). */
export function dietOn(diet: Diet, rule: DayRule): Diet {
  if (rule !== "veg") return diet;
  return diet === "vegan" || diet === "jain" || diet === "vegetarian" ? diet : "vegetarian";
}

/** Calories to set aside for drinks: about 150 kcal each (a beer, a glass of wine, or a peg with a mixer). */
export const KCAL_PER_DRINK = 150;

/** A stable small number from a string, for day-to-day variety that doesn't change on reload. */
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export type DayMealSlot = {
  slot: Slot;
  /** eaten: logged in Food (with the real numbers); planned: what to eat; out: eating out tonight. */
  state: "eaten" | "planned" | "out";
  budget: number;
  meal: Meal | null;
  eaten?: { kcal: number; protein: number };
  /** Swaps with similar calories and protein, best first. */
  alternatives: Meal[];
};

/**
 * A day of meals for these targets. `eaten` is what's logged per slot (it counts as it is, and the rest of the
 * budget is shared among the meals still to come). `picks` are swaps the person chose. Eating out: lighter,
 * protein-first meals earlier and dinner left as the restaurant.
 */
/**
 * Up to three add-ons that bring the day close to its targets: protein-rich ones while protein is short, otherwise
 * the one that best fits the calories left. Nothing when the day is within 120 kcal and 10 g of protein.
 */
export function topUp(gapKcal: number, gapProtein: number, diet: Diet, fasting = false, avoid: string[] = []): Meal[] {
  const out: Meal[] = [];
  let k = gapKcal;
  let p = gapProtein;
  const pool = EXTRAS.filter((x) => suits(x, diet) && (!fasting || x.fast) && !hasAvoided(`${x.name} ${x.portion}`, avoid));
  while (out.length < 3 && (k > 120 || p > 10)) {
    const fits = pool.filter((x) => !out.includes(x) && x.kcal <= Math.max(k + 60, 140));
    if (!fits.length) break;
    const best = p > 10 ? fits.sort((a, b) => b.protein / b.kcal - a.protein / a.kcal)[0] : fits.sort((a, b) => Math.abs(k - a.kcal) - Math.abs(k - b.kcal))[0];
    out.push(best);
    k -= best.kcal;
    p -= best.protein;
  }
  return out;
}

export function dayMeals(o: {
  kcal: number; protein: number; diet: Diet; cuisines: Cuisine[]; date: string;
  picks?: Partial<Record<Slot, string>>;
  eaten?: Partial<Record<Slot, { kcal: number; protein: number }>>;
  eatingOut?: boolean;
  /** Strength day: the snack leans to a shake or other quick protein. */
  training?: boolean;
  /** A no-non-veg or fasting day. */
  rule?: DayRule;
  /** Drinks tonight: their calories come out of the meals (protein stays). */
  drinks?: number;
  /** Words to leave out: dislikes and allergies. */
  avoid?: string[];
}): { slots: DayMealSlot[]; extras: Meal[]; planned: { kcal: number; protein: number }; drinksKcal: number } {
  const eaten = o.eaten ?? {};
  const diet = dietOn(o.diet, o.rule ?? null);
  const avoid = o.avoid ?? [];
  const fits = (x: Meal) => suits(x, diet) && (o.rule !== "fast" || Boolean(x.fast)) && !hasAvoided(`${x.name} ${x.portion}`, avoid);
  const pool = MEALS.filter(fits);
  const drinksKcal = Math.max(0, Math.min(6, o.drinks ?? 0)) * KCAL_PER_DRINK;
  const byCuisine = (list: Meal[]) => {
    const own = list.filter((x) => x.cuisine === "any" || o.cuisines.includes(x.cuisine));
    return own.length >= 3 || !o.cuisines.length ? (o.cuisines.length ? own : list) : list;
  };
  const left = SLOTS.filter((s) => !eaten[s] && !(o.eatingOut && s === "dinner"));
  const eatenKcal = SLOTS.reduce((a, s) => a + (eaten[s]?.kcal ?? 0), 0);
  const eatenProtein = SLOTS.reduce((a, s) => a + (eaten[s]?.protein ?? 0), 0);
  // Eating out keeps about a third of the day for the restaurant (or what's left of it, whichever is more).
  const outKcal = o.eatingOut && !eaten.dinner ? Math.max(Math.round(o.kcal * 0.38), 0) : 0;
  const share = left.reduce((a, s) => a + SLOT_SHARE[s], 0) || 1;
  const kcalLeft = Math.max(0, o.kcal - eatenKcal - outKcal - drinksKcal);
  const proteinLeft = Math.max(0, o.protein - eatenProtein - (outKcal ? 25 : 0));

  const slots: DayMealSlot[] = SLOTS.map((slot) => {
    if (eaten[slot]) return { slot, state: "eaten", budget: eaten[slot]!.kcal, meal: null, eaten: eaten[slot], alternatives: [] };
    if (o.eatingOut && slot === "dinner") return { slot, state: "out", budget: outKcal, meal: null, alternatives: [] };
    const budget = Math.round((kcalLeft * SLOT_SHARE[slot]) / share);
    const pTarget = (proteinLeft * SLOT_SHARE[slot]) / share;
    const score = (x: Meal) => Math.abs(x.kcal - budget) / Math.max(budget, 150) + 0.6 * Math.max(0, pTarget - x.protein) / Math.max(pTarget, 10) + (o.training && slot === "snack" && x.protein < 20 ? 0.3 : 0);
    const options = byCuisine(pool.filter((x) => x.slots.includes(slot))).sort((a, b) => score(a) - score(b));
    const picked = o.picks?.[slot] ? MEAL_BY_ID.get(o.picks[slot]!) : undefined;
    const top = options.slice(0, 3);
    const meal = picked && fits(picked) ? picked : top.length ? top[hash(`${o.date}:${slot}`) % top.length] : null;
    return { slot, state: "planned", budget, meal, alternatives: options.filter((x) => x.id !== meal?.id).slice(0, 6) };
  });
  const base = slots.reduce((a, s) => ({ kcal: a.kcal + (s.eaten?.kcal ?? s.meal?.kcal ?? s.budget), protein: a.protein + (s.eaten?.protein ?? s.meal?.protein ?? (s.state === "out" ? 25 : 0)) }), { kcal: 0, protein: 0 });
  // Extras only while there are meals still to plan around (not once the day is all logged).
  const extras = left.length ? topUp(o.kcal - drinksKcal - base.kcal, o.protein - base.protein, diet, o.rule === "fast", avoid) : [];
  const planned = extras.reduce((a, x) => ({ kcal: a.kcal + x.kcal, protein: a.protein + x.protein }), base);
  return { slots, extras, planned, drinksKcal };
}
