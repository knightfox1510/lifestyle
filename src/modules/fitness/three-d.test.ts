import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { EXERCISE_BY_ID } from "./library";
import { THREE_D } from "./three-d";

it("every 3D demonstration is for an exercise we have, with its files for both bodies", () => {
  const all = Object.entries(THREE_D);
  expect(all.length).toBeGreaterThan(140);
  for (const [id, [clip]] of all) {
    expect(EXERCISE_BY_ID.has(id), id).toBe(true);
    for (const sex of ["male", "female"]) expect(existsSync(`public/exercise3d/clips/${clip}-${sex}.bin`), clip).toBe(true);
  }
});
