"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { LANG_META, fill, type Lang, type T } from "./meta";

type Dict = Record<string, string>;
const Ctx = createContext<{ lang: Lang; dict: Dict | null }>({ lang: "en", dict: null });

/**
 * The language for client components. `dict` is only that language's phrases, passed from the
 * server (nothing for English), so the browser never downloads every translation.
 */
export function I18nProvider({ lang, dict = null, children }: { lang: Lang; dict?: Dict | null; children: ReactNode }) {
  const value = useMemo(() => ({ lang, dict }), [lang, dict]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang(): Lang {
  return useContext(Ctx).lang;
}

export function useT(): T {
  const { dict } = useContext(Ctx);
  return useMemo<T>(() => (text, vars) => fill(dict?.[text] ?? text, vars), [dict]);
}

/** Speech-recognition language for voice input. */
export function useSpeechLang() {
  return LANG_META[useContext(Ctx).lang].speech;
}
