import { describe, expect, it } from "vitest";
import { buildMedsCard, type CardDose, type CardSupp } from "./today-card";

const d = (name: string, time: string, status: CardDose["status"] = null): CardDose => ({ medicineId: name, name, strength: null, time, amount: "1 tablet", note: null, pillShape: null, pillColor: null, doseId: status ? "x" : null, status });
const s = (name: string, timing: string, time: string | null, taken = false): CardSupp => ({ supplementId: name, name, dose: null, timing, time, taken, pillShape: null, pillColor: null });

describe("today's medicines card", () => {
  it("puts late doses first, then now, then later, and folds what's done", () => {
    const c = buildMedsCard([d("Thyronorm", "07:00"), d("Metformin", "09:00", "taken"), d("Solifenacin", "21:00"), d("Metformin", "21:00")], [], "12:30");
    expect(c.groups.map((g) => [g.time, g.state])).toEqual([["07:00", "late"], ["21:00", "later"], ["09:00", "done"]]);
    expect(c.groups[1].doses.map((x) => x.name)).toEqual(["Metformin", "Solifenacin"]);
    expect(c.late.map((x) => x.name)).toEqual(["Thyronorm"]);
    expect([c.done, c.total]).toEqual([1, 4]);
  });
  it("a dose is 'now' for an hour after its time", () => {
    expect(buildMedsCard([d("A", "12:00")], [], "12:45").groups[0].state).toBe("now");
    expect(buildMedsCard([d("A", "12:00")], [], "13:05").groups[0].state).toBe("late");
  });
  it("groups supplements by time of day, as a stack", () => {
    const c = buildMedsCard([], [s("D3", "morning", "08:00"), s("B12", "morning", "08:00", true), s("Magnesium", "bedtime", "22:00"), s("Iron", "with_meal", "13:30", true)], "09:30");
    expect(c.suppGroups.map((g) => [g.timing, g.state])).toEqual([["morning", "late"], ["bedtime", "later"], ["with_meal", "done"]]);
    expect([c.done, c.total]).toEqual([2, 4]);
    // A late supplement counts as late on the tile too.
    expect(c.lateAll).toEqual([{ name: "D3", time: "08:00" }]);
  });
});
