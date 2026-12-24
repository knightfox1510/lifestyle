/**
 * Looks: the whole app in another mood (colours, the emblem in page headers, gentle motion).
 * Your account has one (it follows you to every device); a device can override it with its own.
 * Both are mirrored in cookies so the first paint is already right.
 */
export const LOOKS = ["classic", "winter", "strength", "books", "garden", "ocean"] as const;
export type Look = (typeof LOOKS)[number];
export const isLook = (v: unknown): v is Look => typeof v === "string" && (LOOKS as readonly string[]).includes(v);

/** This device's own choice ("account" or absent = use the account's look). */
export const LOOK_DEVICE_COOKIE = "hearth_look";
/** A copy of the account's look, so the server can paint it before the session loads. */
export const LOOK_ACCOUNT_COOKIE = "hearth_look_acct";

export const LOOK_META: Record<Look, { name: string; blurb: string; swatch: [string, string, string]; motion: string | null }> = {
  classic: { name: "Classic", blurb: "Warm paper, a morning sky and green hills.", swatch: ["#f9c9a0", "#1f7a63", "#f6c453"], motion: null },
  winter: { name: "Winter", blurb: "Icy blues, snowy hills and snow falling softly.", swatch: ["#cfe3f3", "#bcd3e6", "#2f6f9f"], motion: "Snowfall" },
  strength: { name: "Strength", blurb: "Iron and chalk: charcoal, steel and a weight plate.", swatch: ["#d6d3d1", "#44403c", "#3f3f46"], motion: null },
  books: { name: "Books", blurb: "Parchment, ink and an open book, with a serif type.", swatch: ["#e9d8b8", "#7a3b2e", "#d9a441"], motion: null },
  garden: { name: "Garden", blurb: "Blossom sky, fresh greens and petals drifting by.", swatch: ["#f6d6e0", "#3f7d2c", "#a8d08d"], motion: "Petals" },
  ocean: { name: "Ocean", blurb: "Sea blues, waves and bubbles rising slowly.", swatch: ["#bfe3ee", "#0e7490", "#fbd38d"], motion: "Bubbles" },
};

/** Light colours for the little previews in Settings (the same as the look's light palette in globals.css). */
export const LOOK_PREVIEW: Record<Look, Record<string, string>> = {
  classic: { "--bg": "#f3eee3", "--surface": "#fbf8f1", "--accent": "#1f7a63", "--sky-top": "#f9c9a0", "--sky-mid": "#fbe3c8", "--hill-far": "#8fc9ae", "--hill-near": "#1f7a63", "--sky-sun": "#f6c453" },
  winter: { "--bg": "#eef3f7", "--surface": "#f9fbfd", "--accent": "#2f6f9f", "--sky-top": "#c9def0", "--sky-mid": "#e7f0f8", "--hill-far": "#e9f1f8", "--hill-near": "#a9c4dc", "--sky-sun": "#f7f3e3" },
  strength: { "--bg": "#eeebe7", "--surface": "#f9f7f4", "--accent": "#3f3f46", "--sky-top": "#d6d3d1", "--sky-mid": "#ebe8e5", "--hill-far": "#a8a29e", "--hill-near": "#44403c", "--sky-sun": "#71717a" },
  books: { "--bg": "#f3ead8", "--surface": "#fbf6ea", "--accent": "#7a3b2e", "--sky-top": "#e6d2ae", "--sky-mid": "#f2e6cf", "--hill-far": "#c9b28a", "--hill-near": "#7a3b2e", "--sky-sun": "#d9a441" },
  garden: { "--bg": "#eef3e6", "--surface": "#f8fbf3", "--accent": "#3f7d2c", "--sky-top": "#f6d3df", "--sky-mid": "#fbecf1", "--hill-far": "#a8d08d", "--hill-near": "#3f7d2c", "--sky-sun": "#f6c453" },
  ocean: { "--bg": "#eaf3f3", "--surface": "#f6fbfb", "--accent": "#0e7490", "--sky-top": "#bfe3ee", "--sky-mid": "#e2f2f6", "--hill-far": "#7cc4d4", "--hill-near": "#0e7490", "--sky-sun": "#fbd38d" },
};

/** Which look to paint: this device's own choice wins, then the account's, then Classic. */
export function resolveLook(device: string | undefined | null, account: string | undefined | null): Look {
  if (isLook(device)) return device;
  if (isLook(account)) return account;
  return "classic";
}
