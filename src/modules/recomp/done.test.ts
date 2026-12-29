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

it("a walk you mark yourself does a walk day, however long; a short one from the band doesn't", () => {
  const day = { kind: "walk", minutes: 30 };
  expect(sessionDone(day, { lifted: false, logs: [{ kind: "walk", duration_minutes: 20, external_id: null }] })).toBe(true);
  expect(sessionDone(day, { lifted: false, logs: [{ kind: "walk", duration_minutes: 20, external_id: "hc:1" }] })).toBe(false);
});

it("a cardio routine takes the day's place, unless it was planned on top of a gym session", () => {
  const cardio = { kind: "other", duration_minutes: 19, notes: "Cardio routine" };
  const extra = { ...cardio, notes: "Cardio routine, extra" };
  for (const kind of ["walk", "strength", "activity"]) expect(sessionDone({ kind, minutes: 45 }, { lifted: false, logs: [cardio] }), kind).toBe(true);
  expect(sessionDone({ kind: "strength", minutes: 45 }, { lifted: false, logs: [extra] })).toBe(false);
  expect(sessionDone({ kind: "rest", minutes: 0 }, { lifted: false, logs: [{ ...cardio, kind: "walk" }] })).toBe(false);
});

it("a walk taken for the step goal doesn't stand in for the planned walk on its own", () => {
  const day = { kind: "walk", minutes: 30 };
  const step = { kind: "walk", duration_minutes: 15, external_id: null, notes: "Step walk" };
  expect(sessionDone(day, { lifted: false, logs: [step] })).toBe(false);
  expect(sessionDone(day, { lifted: false, logs: [step, step] })).toBe(true);
});
