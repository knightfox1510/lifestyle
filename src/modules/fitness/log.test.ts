import { expect, it } from "vitest";
import { startTime } from "./log";

const tz = "Asia/Kolkata";
const base = { performed_on: "2027-01-04", created_at: "2027-01-04T05:30:00Z", duration_minutes: 30, started_at: null, external_id: null };

it("takes the time you set, then the band's, then works back from when you logged it", () => {
  expect(startTime({ ...base, started_at: "2027-01-04T01:30:00Z" }, tz)).toBe("07:00");
  expect(startTime({ ...base, external_id: `hc:${Date.parse("2027-01-04T02:00:00Z")}` }, tz)).toBe("07:30");
  expect(startTime(base, tz)).toBe("10:30");
});

it("doesn't guess for a day filled in later", () => {
  expect(startTime({ ...base, performed_on: "2027-01-02" }, tz)).toBeNull();
});
