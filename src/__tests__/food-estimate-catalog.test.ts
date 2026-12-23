import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session", () => ({ getSession: async () => ({ isModuleEnabled: () => true }) }));
vi.mock("@/lib/ai/gemini", () => ({ AiError: class extends Error {} }));
vi.mock("@/lib/nutrition/meal-prompt", () => ({ mealCalcSystemPrompt: () => "" }));
vi.mock("@/lib/nutrition/resolve", () => ({
  householdFoods: async () => ({ foods: [], recipes: [], aliases: new Map() }),
  matchIngredient: async () => null,
}));
const LAYS = { key: "lays_classic", name: "Lay's Classic Salted", aliases: ["lays classic"], category: "chips", brand: "Lay's", servingLabel: "1 small pack (26 g)", servingG: 26, per100: { calories: 536, protein_g: 7, carbs_g: 53, fat_g: 34, fiber_g: 4 } };
vi.mock("@/lib/nutrition/catalog", () => ({
  loadCatalog: async () => [LAYS],
  catalogPerServing: (e: typeof LAYS) => Object.fromEntries(Object.entries(e.per100).map(([k, v]) => [k, (v * e.servingG) / 100])),
}));
// The AI (as if from a photo) names a packet of chips and a bowl of something it breaks down itself.
vi.mock("@/lib/ai/run", () => ({
  aiHandler: async (f: () => Promise<unknown>) => f(),
  imagePart: async (p: unknown) => (p ? { inlineData: { data: "x", mimeType: "image/jpeg" } } : null),
  runJson: async () => ({
    meal: "snack",
    note: null,
    items: [
      { description: "Lay's Classic Salted potato chips", quantity: "1 pack", recipe_title: null, recipe_servings: null, dish_key: null, dish_servings: null,
        components: [{ name: "potato chips", grams: 26, staple_key: null, custom_food: null, search: "potato chips", kcal_per_100g: 540 }],
        estimate: { calories: 140, protein_g: 2, carbs_g: 14, fat_g: 9, fiber_g: 1 }, irritants: [] },
      { description: "Something unusual", quantity: null, recipe_title: null, recipe_servings: null, dish_key: null, dish_servings: null,
        components: [{ name: "mystery", grams: 100, staple_key: null, custom_food: null, search: "mystery", kcal_per_100g: 100 }],
        estimate: { calories: 100, protein_g: 2, carbs_g: 15, fat_g: 3, fiber_g: 1 }, irritants: [] },
    ],
  }),
}));

describe("food estimate with Daybeat's food list", () => {
  it("uses the verified list for items the AI names (photo or text), the AI estimate otherwise", async () => {
    const { POST } = await import("@/app/api/ai/food-estimate/route");
    const fd = new FormData();
    fd.set("photo", new File(["x"], "meal.jpg", { type: "image/jpeg" }));
    fd.set("time", "17:00");
    const res = (await POST(new Request("http://x/api/ai/food-estimate", { method: "POST", body: fd }))) as unknown as { items: { recipe: { id: string; servings: number } | null; accuracy: string; nutrients: { calories: number } }[] };
    expect(res.items[0].recipe).toMatchObject({ id: "cat:lays_classic", servings: 1 });
    expect(res.items[0].accuracy).toBe("calculated");
    expect(Math.round(res.items[0].nutrients.calories)).toBe(139);
    expect(res.items[1].recipe).toBeNull();
    expect(res.items[1].accuracy).toBe("estimated");
  });
});
