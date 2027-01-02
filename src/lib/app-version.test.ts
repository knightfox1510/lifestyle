import { expect, it } from "vitest";
import { releasedAt, versionName } from "./app-version";

it("names a build the way CI does, and dates it in your time zone", () => {
  expect(versionName(711)).toBe("2.0.611");
  expect(releasedAt("2027-01-02T06:42:04Z", "Asia/Kolkata")).toMatch(/2 Jan 2027.*12:12\s?pm/i);
});
