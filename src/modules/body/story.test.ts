import { describe, expect, it } from "vitest";
import { storySlides } from "./story";
import { monthRecap } from "./monthly";
import type { StrengthSet } from "./muscles";

const set = (performed_on: string, exercise: string, muscle: StrengthSet["muscle"], weight_kg: number | null, reps: number): StrengthSet => ({ performed_on, exercise, muscle, weight_kg, reps });

describe("play my month", () => {
  const sets = [set("2026-11-03", "Back squat", "quads", 80, 5), set("2026-11-03", "Back squat", "quads", 80, 5), set("2026-11-20", "Back squat", "quads", 85, 5), set("2026-11-20", "Bench press", "chest", 60, 5)];
  const weights = [{ date: "2026-11-02", value: 82 }, { date: "2026-11-28", value: 80.5 }];
  const recap = monthRecap({ month: "2026-11", weights, waist: [], bodyFat: [], sets });

  it("has a card for each thing with something to say, and always an intro and a what-next", () => {
    const s = storySlides({ recap, headline: "lost", weights: [82, 80.5], sets, records: [{ exercise: "Back squat", muscle: "quads", date: "2026-11-20", e1rm: 99.2, weight: 85, reps: 5, previous: 93.3 }], protein: { perDay: [140, 90, 135], target: 130 }, photos: false });
    expect(s.map((x) => x.kind)).toEqual(["intro", "weight", "lifting", "records", "protein", "next"]);
    const lifting = s.find((x) => x.kind === "lifting");
    expect(lifting).toMatchObject({ days: 2, sets: 4, tonnes: 1.5, top: "quads" });
    expect(s.find((x) => x.kind === "records")).toMatchObject({ count: 1, best: { exercise: "Back squat", gain: 5.9 } });
    expect(s.find((x) => x.kind === "protein")).toMatchObject({ hitDays: 2, avgProtein: 122 });
    const next = s.at(-1);
    expect(next).toMatchObject({ kind: "next", proteinShort: false });
    expect(next && "light" in next ? next.light : []).toContain("lats");
  });

  it("a quiet month is just the intro and the what-next", () => {
    const quiet = monthRecap({ month: "2026-11", weights: [], waist: [], bodyFat: [], sets: [] });
    expect(storySlides({ recap: quiet, headline: "early", weights: [], sets: [], records: [], protein: null, photos: false }).map((x) => x.kind)).toEqual(["intro", "next"]);
  });
});
