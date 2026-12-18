import en from "./en";
import te from "./te";
import hi from "./hi";

export const SUPPORTED_LANGUAGES = [
  { code: "en", nativeName: "English", shortLabel: "EN" },
  { code: "te", nativeName: "తెలుగు", shortLabel: "TE" },
  { code: "hi", nativeName: "हिन्दी", shortLabel: "HI" },
];

export const DEFAULT_LANGUAGE = "en";

export const translations = {
  en,
  te,
  hi,
};

export function getTranslation(language, key) {
  const dict = translations[language] || translations[DEFAULT_LANGUAGE];
  return dict[key] ?? translations[DEFAULT_LANGUAGE][key] ?? key;
}
