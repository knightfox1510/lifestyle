import { describe, expect, it } from "vitest";
import { splitSettingsPaths } from "./settings-paths";

describe("settings paths become links", () => {
  it("links the page named after Settings →, deeper steps included", () => {
    expect(splitSettingsPaths("They can allow it in Settings → Sharing → Water intake.")).toEqual([
      { text: "They can allow it in " },
      { text: "Settings → Sharing → Water intake", href: "/settings/sharing" },
      { text: "." },
    ]);
    expect(splitSettingsPaths("Add your own key in Settings → AI to use this")[1]).toEqual({ text: "Settings → AI", href: "/settings/ai" });
    expect(splitSettingsPaths("use Settings → Privacy & data → App lock → Only private screens.")[1]).toEqual({ text: "Settings → Privacy & data → App lock → Only private screens", href: "/settings/privacy" });
    expect(splitSettingsPaths("(Settings → Phone alarms & widgets)")[1]).toEqual({ text: "Settings → Phone alarms & widgets", href: "/settings/widgets" });
  });
  it("leaves other text alone", () => {
    expect(splitSettingsPaths("Saved.")).toEqual([{ text: "Saved." }]);
    expect(splitSettingsPaths("Zepp: Profile → Settings → Account")).toEqual([{ text: "Zepp: Profile → Settings → Account" }]);
  });
});
