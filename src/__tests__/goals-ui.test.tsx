import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GoalMountain } from "@/components/goals/mountain";
import { Roadmap } from "@/components/goals/roadmap";
import { makeT } from "@/lib/i18n/core";
import type { Goal, GoalMilestone } from "@/lib/types";

const goal = (o: Partial<Goal> = {}): Goal => ({
  id: "g1", owner_id: "u1", household_id: "h1", scope: "personal", area: "health", title: "Run a half marathon", why: null,
  start_date: "2027-01-01", due_date: "2027-10-20", status: "active", completed_at: null, created_at: "2026-12-21T00:00:00Z", ...o,
});
const step = (id: string, due: string | null, done: boolean): GoalMilestone => ({ id, goal_id: "g1", title: id, due_date: due, done_at: done ? "2027-02-01T00:00:00Z" : null, position: 0, created_at: "2026-12-21T00:00:00Z" });

describe("goal screens render", () => {
  it("puts the climber at the right place on the trail and lights camps as you pass them", () => {
    const html = renderToStaticMarkup(<GoalMountain pct={50} label="Halfway" />);
    expect(html).toContain('aria-label="Halfway"');
    expect(html).toContain("translate(190px, 92px)");
    // Camps at 25% and 50% are lit, the one at 75% is dimmed.
    expect(html.match(/opacity="1"/g)?.length).toBe(2);
    expect(html.match(/opacity="0.35"/g)?.length).toBe(1);
  });

  it("draws a lane per area with a bar per goal, today's line and the step diamonds", () => {
    const html = renderToStaticMarkup(
      <Roadmap
        t={makeT("en")}
        year={2027}
        today="2027-05-20"
        rows={[
          { goal: goal(), milestones: [step("a", "2027-03-01", true), step("b", "2027-06-01", false), step("c", null, false)] },
          { goal: goal({ id: "g2", area: "work", title: "Lead the Q1 launch", due_date: "2027-03-31" }), milestones: [] },
          { goal: goal({ id: "g3", area: "money", title: "Last year's goal", start_date: "2025-01-01", due_date: "2025-12-01" }), milestones: [] },
        ]}
      />,
    );
    expect(html).toContain("Run a half marathon");
    expect(html).toContain("Lead the Q1 launch");
    expect(html).not.toContain("Last year&#x27;s goal");
    expect(html).toContain('href="/plan/g1"');
    // Two dated steps on the half marathon bar; the undated one has no diamond.
    expect(html.match(/rotate-45/g)?.length).toBe(2);
    expect(html).toContain("bg-danger"); // today's line
  });

  it("says so when nothing runs through the year", () => {
    const html = renderToStaticMarkup(<Roadmap t={makeT("en")} year={2030} today="2027-05-20" rows={[{ goal: goal(), milestones: [] }]} />);
    expect(html).toContain("No goals run through 2030 yet.");
  });
});

describe("focus climb", () => {
  it("moves the climber with the minutes and lights the fire only while running", async () => {
    const { FocusClimb } = await import("@/components/goals/focus-timer");
    const half = renderToStaticMarkup(<FocusClimb pct={0.5} running label="Halfway" />);
    expect(half).toContain("translate(190px, 92px)");
    expect(half).toContain('opacity="1"');
    expect(renderToStaticMarkup(<FocusClimb pct={0} running={false} label="Start" />)).toContain('opacity="0.45"');
  });
});
