import { describe, expect, it } from "vitest";
import { fillRows } from "./widgets";
import type { WidgetSize } from "@/lib/types";

const sizes = (xs: WidgetSize[]) => fillRows(xs.map((size, i) => ({ key: String(i), size }))).map((w) => w.size);

describe("card rows on a phone", () => {
  it("a small card alone in its row takes the whole row", () => {
    expect(sizes(["sm", "md"])).toEqual(["md", "md"]);
    expect(sizes(["md", "sm"])).toEqual(["md", "md"]);
  });
  it("two small cards share a row", () => {
    expect(sizes(["sm", "sm", "md"])).toEqual(["sm", "sm", "md"]);
  });
  it("an odd small card after a pair fills its own row", () => {
    expect(sizes(["sm", "sm", "sm"])).toEqual(["sm", "sm", "md"]);
    expect(sizes(["sm", "sm", "sm", "sm"])).toEqual(["sm", "sm", "sm", "sm"]);
  });
});
