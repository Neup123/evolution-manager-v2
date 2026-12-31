import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@evoapi/design-system/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@evoapi/design-system/dropdown-menu";

export function LanguageToggle() {
  const { t, i18n } = useTranslation();

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    localStorage.setItem("i18nextLng", lng);
    window.location.reload();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="min-h-11 min-w-11">
          <Languages className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all" />
          <span className="sr-only">{t("header.language.label")}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className={i18n.language === "he" ? "font-bold" : ""} onClick={() => changeLanguage("he")}>עברית</DropdownMenuItem>
        <DropdownMenuItem className={i18n.language === "el" ? "font-bold" : ""} onClick={() => changeLanguage("el")}>Ελληνικά</DropdownMenuItem>
        <DropdownMenuItem className={i18n.language === "pt-BR" ? "font-bold" : ""} onClick={() => changeLanguage("pt-BR")}>
          {t("header.language.portuguese")}
        </DropdownMenuItem>
        <DropdownMenuItem className={i18n.language === "en-US" ? "font-bold" : ""} onClick={() => changeLanguage("en-US")}>
          {t("header.language.english")}
        </DropdownMenuItem>
        <DropdownMenuItem className={i18n.language === "es-ES" ? "font-bold" : ""} onClick={() => changeLanguage("es-ES")}>
          {t("header.language.spanish")}
        </DropdownMenuItem>
        <DropdownMenuItem className={i18n.language === "fr-FR" ? "font-bold" : ""} onClick={() => changeLanguage("fr-FR")}>
          {t("header.language.french")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
