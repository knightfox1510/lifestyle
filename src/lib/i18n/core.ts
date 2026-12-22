import { PHRASES } from "./phrases";
import { fill, type Lang, type T } from "./meta";

export { LANGS, LANG_META, LANG_COOKIE, isLang, aiLanguageInstruction, fill, type Lang, type T } from "./meta";

/**
 * gettext-style translation: the English text is the key. Missing
 * translations fall back to English, so screens never break.
 * `{name}` placeholders are filled from vars. Server side (and tests): it holds every phrase.
 */
export function translate(lang: Lang, text: string, vars?: Record<string, string | number>): string {
  return fill(lang === "en" ? text : (PHRASES[text]?.[lang] ?? text), vars);
}

export const makeT = (lang: Lang): T => (text, vars) => translate(lang, text, vars);

const dicts = new Map<Lang, Record<string, string>>();
/** One language's phrases, for the browser (English needs none: the text is the key). */
export function dictFor(lang: Lang): Record<string, string> | null {
  if (lang === "en") return null;
  if (!dicts.has(lang)) dicts.set(lang, Object.fromEntries(Object.entries(PHRASES).flatMap(([k, v]) => (v[lang] ? [[k, v[lang]]] : []))));
  return dicts.get(lang)!;
}
