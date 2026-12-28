import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enUS from "./languages/en-US.json";
import he from "./languages/he.json";
import esES from "./languages/es-ES.json";
import frFR from "./languages/fr-FR.json";
import ptBR from "./languages/pt-BR.json";

i18n.use(initReactI18next).init({
  resources: {
    el: { translation: {
      sidebar: { dashboard: "Πίνακας ελέγχου", documentation: "Τεκμηρίωση", discord: "Discord" },
      header: { logout: { action: "Αποσύνδεση", title: "Αποσύνδεση", description: "Θέλετε να αποσυνδεθείτε;" } },
      button: { cancel: "Ακύρωση" },
    } },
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
  lng: localStorage.getItem("i18nextLng") || "en-US",
  fallbackLng: "en-US",
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
