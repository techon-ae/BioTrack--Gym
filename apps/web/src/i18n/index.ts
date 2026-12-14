import { useCallback, useEffect } from "react";
import { setUiTranslator } from "@biometric/ui";
import { useUiStore, type Language } from "@/stores/useUiStore";
import { AR } from "./ar";

/**
 * English is the key: `t("Sign in")`. Arabic comes from `ar.ts`; a text with no entry there is
 * shown in English. `{name}` in a text is filled from the second argument.
 */
export function translate(language: Language, text: string, vars?: Record<string, string | number | null | undefined>): string {
  const found = language === "ar" ? (AR[text] ?? text) : text;
  return vars ? found.replace(/\{(\w+)\}/g, (whole, name: string) => String(vars[name] ?? "")) : found;
}

export function useT() {
  const language = useUiStore((state) => state.language);
  return useCallback(
    (text: string, vars?: Record<string, string | number>) => translate(language, text, vars),
    [language],
  );
}

export const useDirection = (): "ltr" | "rtl" => (useUiStore((state) => state.language) === "ar" ? "rtl" : "ltr");

/** Puts the chosen language and reading direction on the page itself. */
export function useDocumentLanguage() {
  const language = useUiStore((state) => state.language);
  const direction = useDirection();
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
  }, [language, direction]);
}

/**
 * `t` for code that reads the language as it draws. The routes are redrawn when the language
 * changes (see App), so it needs no hook.
 */
export const tr = (text: string, vars?: Record<string, string | number | null | undefined>) =>
  translate(useUiStore.getState().language, text, vars);

// The shared components translate their own built-in text with this.
setUiTranslator(tr);
