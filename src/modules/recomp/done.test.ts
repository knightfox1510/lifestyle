import { expect, it } from "vitest";
import { sessionDone } from "./done";

const walk = { kind: "walk", duration_minutes: 41 };

it("a logged walk does a walk day, but never a gym day", () => {
  expect(sessionDone({ kind: "walk", minutes: 30 }, { lifted: false, logs: [walk] })).toBe(true);
  expect(sessionDone({ kind: "walk", minutes: 30 }, { lifted: false, logs: [{ kind: "walk", duration_minutes: 10 }] })).toBe(false);
  expect(sessionDone({ kind: "strength", minutes: 45 }, { lifted: false, logs: [walk] })).toBe(false);
  expect(sessionDone({ kind: "strength", minutes: 45 }, { lifted: true, logs: [] })).toBe(true);
  expect(sessionDone({ kind: "activity", minutes: 45 }, { lifted: false, logs: [{ kind: "sport", duration_minutes: null }] })).toBe(true);
});
