import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// The timer talks to server actions and the toaster; none of that matters for what it draws first.
vi.mock("@/app/(app)/plan/tasks-actions", () => ({ startFocus: vi.fn(), finishFocus: vi.fn() }));
vi.mock("@/components/toaster", () => ({ useToast: () => ({ toast: vi.fn() }), haptic: vi.fn() }));
vi.mock("@/lib/i18n/client", async () => {
  const { makeT } = await import("@/lib/i18n/core");
  return { useT: () => makeT("en") };
});

import { FocusScene } from "@/components/goals/focus-scene";
import { FocusTimer } from "@/components/goals/focus";

describe("focus scenes", () => {
  it("climb: the climber stands between camps as the session goes on", () => {
    const start = renderToStaticMarkup(<FocusScene theme="climb" progress={0} stop={1} label="x" />);
    const mid = renderToStaticMarkup(<FocusScene theme="climb" progress={0.5} stop={1} label="x" />);
    expect(start).toContain("translate(110px, 118px)"); // camp 1, a quarter of the way up
    expect(mid).not.toBe(start);
    const top = renderToStaticMarkup(<FocusScene theme="climb" progress={1} stop={3} label="x" />);
    expect(top).toContain("translate(334px, 34px)"); // the summit
  });

  it("fire: flames, sparks and logs, and the logs shrink as time passes", () => {
    const fresh = renderToStaticMarkup(<FocusScene theme="fire" progress={0} stop={0} label="A fire" />);
    expect(fresh).toContain('aria-label="A fire"');
    expect(fresh).toContain("flick");
    expect(fresh.match(/spark /g)?.length).toBe(5);
    expect(fresh).toContain("scaleY(1)");
    const late = renderToStaticMarkup(<FocusScene theme="fire" progress={1} stop={0} label="A fire" />);
    expect(late).toContain("scaleY(0.7)");
  });
});

describe("focus timer", () => {
  const goals = [{ id: "g1", title: "Run a half marathon", color: "#3a8", stop: 2, summits: 1 }];
  const tasks = [{ id: "t1", title: "Long run", est: 45, goalId: "g1" }];

  it("offers both themes, the lengths, and starts nothing by itself", () => {
    const html = renderToStaticMarkup(<FocusTimer running={null} goals={goals} tasks={tasks} defaultTheme="fire" todayMinutes={50} />);
    expect(html).toContain("Summit climb");
    expect(html).toContain("Hearth fire");
    expect(html).toContain("Light the fire"); // default theme is fire
    expect(html).toContain("50 min focused today");
    for (const m of ["15 min", "25 min", "45 min", "60 min"]) expect(html).toContain(m);
    expect(html).toContain("Run a half marathon");
  });

  it("resumes a running session at the right second", () => {
    const started = new Date(Date.now() - 10 * 60000).toISOString(); // 10 minutes into 25
    const html = renderToStaticMarkup(
      <FocusTimer running={{ id: "s1", started_at: started, planned_minutes: 25, theme: "climb", goalId: "g1", taskId: null }} goals={goals} tasks={tasks} defaultTheme="climb" todayMinutes={0} />,
    );
    expect(html).toMatch(/14:5\d|15:0[0-2]/);
    expect(html).toContain("Stop early");
    expect(html).not.toContain("Start climbing"); // the setup card is hidden while running
  });
});
