import { describe, expect, it } from "vitest";
import { SETTINGS_INDEX, findSettings } from "./settings-index";

describe("find a setting", () => {
  it("finds by title, hint or the words people use", () => {
    expect(findSettings("dark", SETTINGS_INDEX)[0].title).toBe("Light or dark");
    expect(findSettings("hindi", SETTINGS_INDEX)[0].title).toBe("Language");
    expect(findSettings("alarm", SETTINGS_INDEX).map((e) => e.title)).toContain("Phone alarms & widgets");
    expect(findSettings("delete acc", SETTINGS_INDEX)[0].title).toBe("Delete my account");
    expect(findSettings("", SETTINGS_INDEX)).toEqual([]);
    expect(findSettings("zzzz", SETTINGS_INDEX)).toEqual([]);
  });
  it("finds a translated title too", () => {
    expect(findSettings("भाषा", SETTINGS_INDEX.map((e) => ({ ...e, shown: e.title === "Language" ? "भाषा" : undefined })))[0].title).toBe("Language");
  });
  it("points every entry at a page where the setting is", () => {
    for (const e of SETTINGS_INDEX) expect(e.href).toMatch(/^\/(settings|targets|food\/goals|medicines\/manage|private)/);
  });
});
