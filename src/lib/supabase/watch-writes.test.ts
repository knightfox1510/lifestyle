import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { failedWrite } = await import("./watch-writes");

it("flags refused saves, not reads, duplicates or the logs themselves", () => {
  const u = (t: string) => `https://x.supabase.co/rest/v1/${t}?id=eq.1`;
  expect(failedWrite("PATCH", u("medicines"), 400)).toBe("medicines");
  expect(failedWrite("POST", u("rpc/accept_invite"), 403)).toBe("accept_invite");
  expect(failedWrite("GET", u("medicines"), 400)).toBeNull();
  expect(failedWrite("POST", u("milestones"), 409)).toBeNull();
  expect(failedWrite("POST", u("app_errors"), 500)).toBeNull();
  expect(failedWrite("POST", u("medicines"), 201)).toBeNull();
});
