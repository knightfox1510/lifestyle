import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveSessions } from "./health-connect-import";

vi.mock("server-only", () => ({}));

/** Just enough of the database: your own logs, nothing dismissed, and a note of what gets saved. */
function fake(manual: { performed_on: string; kind: string; created_at: string }[]) {
  const written: { kind: string; external_id: string }[] = [];
  const db = {
    from: (table: string) => {
      const data = table === "workout_logs" ? manual : [];
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "is", "gte", "in"]) q[m] = () => q;
      q.then = (done: (v: unknown) => unknown) => done({ data, error: null });
      q.upsert = (rows: { kind: string; external_id: string }[]) => { written.push(...rows); return { select: async () => ({ data: rows, error: null }) }; };
      return q;
    },
  } as unknown as SupabaseClient;
  return { db, written };
}

const at = (time: string) => Date.parse(`2027-01-04T${time}:00Z`);
const unnamed = { day: "2027-01-04", start: at("07:00"), minutes: 45, type: 0, kind: "other" as const, title: null, steps: null };

describe("band workouts beside the app's own", () => {
  it("skips an unnamed one that ran while you finished a gym session in the app", async () => {
    const { db, written } = fake([{ performed_on: "2027-01-04", kind: "gym", created_at: "2027-01-04T07:50:00Z" }]);
    await saveSessions(db, "me", "home", [unnamed]);
    expect(written).toHaveLength(0);
  });
  it("keeps one at another time of day, or with no gym session", async () => {
    const late = fake([{ performed_on: "2027-01-04", kind: "gym", created_at: "2027-01-04T19:00:00Z" }]);
    await saveSessions(late.db, "me", "home", [unnamed]);
    const none = fake([]);
    await saveSessions(none.db, "me", "home", [unnamed]);
    expect([late.written.length, none.written.length]).toEqual([1, 1]);
  });
});
