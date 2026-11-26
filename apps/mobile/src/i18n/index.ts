import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import AsyncStorage from "@react-native-async-storage/async-storage";
import en from "./en.json";
import ur from "./ur.json";

const LANGUAGE_KEY = "@app_language";

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ur: { translation: ur },
  },
  lng: "ur", // Default to Roman Urdu for ease of use in Pakistan farm operations
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

// Load stored language on initialization
AsyncStorage.getItem(LANGUAGE_KEY)
  .then((savedLang) => {
    if (savedLang === "en" || savedLang === "ur") {
      i18n.changeLanguage(savedLang);
    }
  })
  .catch(() => {});

export function changeLanguage(lang: "en" | "ur") {
  AsyncStorage.setItem(LANGUAGE_KEY, lang).catch(() => {});
  return i18n.changeLanguage(lang);
}

export default i18n;
