import React from "react";
import { Languages } from "lucide-react";
import { useUiStore } from "@/stores/useUiStore";

/** Switches between English and Arabic. The button is written in the language it switches to. */
export const LanguageSwitch: React.FC<{ className?: string }> = ({ className = "" }) => {
  const language = useUiStore((state) => state.language);
  const setLanguage = useUiStore((state) => state.setLanguage);
  const next = language === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      lang={next}
      onClick={() => setLanguage(next)}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-ink shadow-card transition-all hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${className}`}
    >
      <Languages className="h-4 w-4" aria-hidden="true" />
      {next === "ar" ? "العربية" : "English"}
    </button>
  );
};
