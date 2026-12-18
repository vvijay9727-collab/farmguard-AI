import { useContext } from "react";
import { LanguageContext } from "../context/LanguageContext";

/**
 * Access current language, language switcher, and translation helper `t(key)`.
 */
export function useTranslation() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useTranslation must be used inside a LanguageProvider");
  }
  return context;
}
