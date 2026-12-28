import { expect, it } from "vitest";
import { avoidTerms, hasAvoided } from "./avoid";
import { dayMeals } from "./meals";

it("leaves out disliked and allergic foods, including what a word like dairy covers", () => {
  expect(avoidTerms(["Mushrooms, very spicy food", "Peanut allergy"])).toEqual(["mushroom", "spicy", "peanut"]);
  expect(hasAvoided("Poha with peanuts and a glass of milk", ["peanut"])).toBe(true);
  expect(hasAvoided("Eggplant curry", avoidTerms(["egg"]))).toBe(false);
  const terms = avoidTerms(["dairy"]);
  for (const date of ["2027-01-04", "2027-01-05", "2027-01-06"]) {
    const d = dayMeals({ kcal: 1900, protein: 130, diet: "vegetarian", cuisines: [], date, avoid: terms, picks: { breakfast: "poha_milk" } });
    const all = [...d.slots.map((s) => s.meal), ...d.slots.flatMap((s) => s.alternatives), ...d.extras].filter((x) => x !== null);
    expect(all.filter((x) => hasAvoided(`${x.name} ${x.portion}`, terms))).toEqual([]);
  }
});
