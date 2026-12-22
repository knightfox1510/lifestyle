/** Light, dark, or follow the phone ("system"). Kept in a cookie so the first paint is right. */
export const THEME_COOKIE = "hearth_theme";
export type Theme = "system" | "light" | "dark";
export const isTheme = (v: unknown): v is Theme => v === "system" || v === "light" || v === "dark";
