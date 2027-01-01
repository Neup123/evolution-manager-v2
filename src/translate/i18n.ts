import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enUS from "./languages/en-US.json";
import he from "./languages/he.json";
import el from "./languages/el.json";
import esES from "./languages/es-ES.json";
import frFR from "./languages/fr-FR.json";
import ptBR from "./languages/pt-BR.json";

function storedLanguage(): string {
  try {
    return localStorage.getItem("i18nextLng") || "en-US";
  } catch {
    return "en-US";
  }
}

i18n.use(initReactI18next).init({
  resources: {
    el: { translation: el },
    "el-GR": { translation: el },
    he: { translation: he },
    "he-IL": { translation: he },
    "en-US": {
      translation: enUS,
    },
    "pt-BR": {
      translation: ptBR,
    },
    "es-ES": {
      translation: esES,
    },
    "fr-FR": {
      translation: frFR,
    },
  },
  lng: storedLanguage(),
  fallbackLng: "en-US",
  returnEmptyString: false,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
