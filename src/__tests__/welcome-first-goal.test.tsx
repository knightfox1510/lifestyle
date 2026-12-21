import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/i18n/client", () => ({ useT: () => (k: string) => k }));
vi.mock("@/app/(app)/plan/actions", () => ({ addGoal: async () => ({}) }));
import { FirstGoal } from "@/app/(app)/welcome/first-goal";

describe("welcome: first goal", () => {
  it("asks for a goal, an area and steps, and has a save button", () => {
    const html = renderToStaticMarkup(<FirstGoal />);
    expect(html).toContain("What do you want?");
    expect(html).toContain('name="title"');
    expect(html).toContain('name="steps"');
    expect(html).toContain("Save goal");
    for (const area of ["Work", "Health", "Money", "Family", "Learning", "Joy"]) expect(html).toContain(area);
  });
});
