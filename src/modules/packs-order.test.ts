import { describe, expect, it } from "vitest";
import { orderSetup } from "@/modules/packs";

const items = ["basics", "goal", "protein", "water", "reminders", "partner", "sharing", "first_goal", "widget"].map((key) => ({ key }));
const keys = (xs: { key: string }[]) => xs.map((x) => x.key);

describe("orderSetup", () => {
  it("keeps the usual order when nothing (or everything) was picked", () => {
    expect(keys(orderSetup(items, []))).toEqual(keys(items));
    expect(keys(orderSetup(items, ["fitness", "health", "home", "plan", "family"]))).toEqual(keys(items));
  });
  it("puts the year's goal first for someone who came to plan", () => {
    expect(keys(orderSetup(items, ["plan"]))[0]).toBe("first_goal");
  });
  it("puts reminders and water first for health, keeping the rest in order", () => {
    expect(keys(orderSetup(items, ["health"]))).toEqual(["water", "reminders", "basics", "goal", "protein", "partner", "sharing", "first_goal", "widget"]);
  });
  it("never drops a step", () => {
    expect(orderSetup(items, ["family"]).length).toBe(items.length);
  });
});
