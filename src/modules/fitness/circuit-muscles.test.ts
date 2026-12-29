import { expect, it } from "vitest";
import { alsoWorked, moveMuscles } from "./circuit-muscles";
import { CARDIO_MOVES, STARTER } from "./circuit";

it("knows every offered move, and looks your own up in the library", () => {
  for (const m of CARDIO_MOVES) expect(moveMuscles(m).length, m).toBeGreaterThan(0);
  expect(moveMuscles("Back squat")).toContain("quads");
  expect(moveMuscles("Zorb rolling")).toEqual([]);
});

it("counts only routines you logged, not other cardio or the band's", () => {
  expect(alsoWorked([{ kind: "other", title: STARTER.name }], [STARTER])).toEqual(["chest", "shoulders", "triceps", "abs", "quads", "glutes", "calves"]);
  expect(alsoWorked([{ kind: "walk", title: STARTER.name }, { kind: "other", title: STARTER.name, external_id: "hc:1" }, { kind: "other", title: "Boxing" }], [STARTER])).toEqual([]);
});
