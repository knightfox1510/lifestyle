/** Languages and helpers without the phrase table, so browser code can use them without shipping every translation. */

export const LANGS = ["en", "hi", "mr"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_META: Record<Lang, { label: string; native: string; speech: string; locale: string }> = {
  en: { label: "English", native: "English", speech: "en-IN", locale: "en-IN" },
  hi: { label: "Hindi", native: "हिन्दी", speech: "hi-IN", locale: "hi-IN" },
  mr: { label: "Marathi", native: "मराठी", speech: "mr-IN", locale: "mr-IN" },
};

export const LANG_COOKIE = "hearth_lang";

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

export type T = (text: string, vars?: Record<string, string | number>) => string;

/** Fills `{name}` placeholders. */
export const fill = (text: string, vars?: Record<string, string | number>) => (vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

/** Instruction added to every AI prompt so replies come back in the person's language. */
export function aiLanguageInstruction(lang: Lang): string {
  if (lang === "en") return "";
  const name = LANG_META[lang].label;
  return `Language: write every user-facing text field in ${name} (Devanagari script), in simple everyday ${name}. Keep medicine and brand names, numbers, units and JSON keys/enum values exactly as specified.`;
}
