import { PlusIcon, ImagesIcon, FilePlus, BarChart3, CalendarDays } from "lucide-react";
import React, { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";

import { Button } from "@evoapi/design-system/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@evoapi/design-system/dropdown-menu";

import { useEmbedColors } from "@/contexts/EmbedColorsContext";

import type { PublicationKind } from "@/lib/messages/structured-message-compose";
import { Instance } from "@/types/evolution.types";

interface MediaOptionsProps {
  instance: Instance;
  setSelectedMedia: React.Dispatch<React.SetStateAction<File | null>>;
  triggerRef?: React.RefObject<HTMLButtonElement>;
  structured?: { poll: boolean; event: boolean; disabled: boolean; disabledLabel: string; pollLabel: string; eventLabel: string; dir: "ltr" | "rtl"; lang: string; onSelect: (kind: PublicationKind) => void };
}

const MediaOptions = ({ setSelectedMedia, structured, triggerRef }: MediaOptionsProps) => {
  const { t } = useTranslation();
  const { inputIconsMainColor } = useEmbedColors();
  const MediaInputRef = useRef<HTMLInputElement | null>(null);
  const documentInputRef = useRef<HTMLInputElement | null>(null);

  const [openDropdown, setOpenDropdown] = useState(false);
  const openingStructured = useRef(false);
  const selectStructured = (kind: PublicationKind) => {
    if (!structured || structured.disabled) return;
    openingStructured.current = true;
    setOpenDropdown(false);
    structured.onSelect(kind);
  };

  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedMedia(null);
      return;
    }

    // Validação de tamanho e tipo de arquivo
    const fileType = file.type.split("/")[0];
    const fileSize = file.size / (1024 * 1024); // Converter para MB

    // Validar por tipo
    switch (fileType) {
      case "audio":
        if (fileSize > 16) {
          toast.error(t("chat.media.errors.audioSize"));
          return;
        }
        break;
      case "image":
        if (fileSize > 5) {
          toast.error(t("chat.media.errors.imageSize"));
          return;
        }
        break;
      case "video":
        if (fileSize > 16) {
          toast.error(t("chat.media.errors.videoSize"));
          return;
        }
        break;
      case "application":
      case "text":
        if (fileSize > 100) {
          toast.error(t("chat.media.errors.documentSize"));
          return;
        }
        break;
      default:
        toast.error(t("chat.media.errors.unsupportedType"));
        return;
    }

    setSelectedMedia(file);
  };

  const triggerMediaInput = (e: React.MouseEvent) => {
    e.preventDefault(); // Previne o comportamento padrão do clique
    if (MediaInputRef.current) {
      MediaInputRef.current.click();
    }
  };

  const triggerDocumentInput = (e: React.MouseEvent) => {
    e.preventDefault(); // Previne o comportamento padrão do clique
    if (documentInputRef.current) {
      documentInputRef.current.click();
    }
  };

  const allowedDocumentTypes = [
    "text/plain",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
    "application/x-rar-compressed",
    "application/x-7z-compressed",
  ];

  return (
    <>
      <DropdownMenu open={openDropdown} onOpenChange={setOpenDropdown} dir={structured?.dir}>
        <DropdownMenuTrigger asChild>
          <Button ref={triggerRef} type="button" variant="ghost" size="icon" className={triggerRef ? "min-h-11 min-w-11 rounded-full p-2" : "rounded-full p-2"}>
            <PlusIcon className="h-6 w-6" style={{ color: inputIconsMainColor }} />
            <span className="sr-only">{t("chat.media.attach")}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" dir={structured?.dir} lang={structured?.lang} onCloseAutoFocus={(event) => {
          if (openingStructured.current) { event.preventDefault(); openingStructured.current = false; }
        }}>
          <input ref={documentInputRef} type="file" accept={allowedDocumentTypes.join(", ")} onChange={handleMediaChange} className="hidden" />
          <DropdownMenuItem onClick={triggerDocumentInput}>
            <FilePlus className="mr-2 h-4 w-4" />
            {t("chat.media.document")}
          </DropdownMenuItem>
          <input ref={MediaInputRef} type="file" accept="image/*, video/*" onChange={handleMediaChange} className="hidden" />
          <DropdownMenuItem onClick={triggerMediaInput}>
            <ImagesIcon className="mr-2 h-4 w-4" />
            {t("chat.media.photosAndVideos")}
          </DropdownMenuItem>
          {structured?.poll && (
            <DropdownMenuItem className="min-h-11" disabled={structured.disabled} onSelect={() => selectStructured("poll")}>
              <BarChart3 className="me-2 h-4 w-4" />{structured.pollLabel}{structured.disabled && <span className="ms-1 text-xs">({structured.disabledLabel})</span>}
            </DropdownMenuItem>
          )}
          {structured?.event && (
            <DropdownMenuItem className="min-h-11" disabled={structured.disabled} onSelect={() => selectStructured("event")}>
              <CalendarDays className="me-2 h-4 w-4" />{structured.eventLabel}{structured.disabled && <span className="ms-1 text-xs">({structured.disabledLabel})</span>}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
};

export { MediaOptions };
