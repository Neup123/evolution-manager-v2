import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { CampaignVariablePicker, type VariableCatalog } from "./CampaignVariablePicker";
import { useVariableCatalog, variableText } from "./variable-catalog";
import { optOutPreview } from "./campaign-opt-out-preview";

export type EditableCampaignTemplate = { text: string; linkPreview?: boolean; buttons?: {id: string; label: string}[] };
type Props = {
  language: string; name: string; template: EditableCampaignTemplate; optOutLine: string;
  standardOptOutLine?: string; optOutKeywords?: readonly string[];
  defaults: Record<string, string>; readOnly: boolean; allowDefaultEdit?: boolean;
  onText: (text: string) => void; onDefault: (key: string, value: string) => void;
};

export function CampaignTemplateEditor({language, name, template, optOutLine, standardOptOutLine, optOutKeywords, defaults, readOnly, allowDefaultEdit=true, onText, onDefault}: Props) {
  const { i18n } = useTranslation();
  const tr = (en: string, he: string, el: string) => variableText(i18n.language, en, he, el);
  const { query, recipientVariables, advancedVariables, variableLabel, variableExample, previewVariable } = useVariableCatalog();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<{start: number; end: number} | null>(null);
  const render = (text: string) => text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g,
    (_match, key: string) => previewVariable(key, defaults, i18n.language));
  const {body, line: renderedLine} = optOutPreview(template.text, optOutLine, render, standardOptOutLine, optOutKeywords);
  const catalog: VariableCatalog = query.data ? {
    available: true, fields: [...recipientVariables, ...advancedVariables].map(key => ({
      key, label: variableLabel(key, i18n.language) + " · " + variableExample(key, i18n.language),
    })),
  } : {available: false};
  function insert(key: string, value?: string) {
    const {start, end} = selection.current ?? {start: template.text.length, end: template.text.length};
    const token = "{{" + key + "}}";
    const position = Math.min(start, template.text.length) + token.length;
    const origin = document.activeElement;
    onText(template.text.slice(0, start) + token + template.text.slice(end));
    if (allowDefaultEdit && value !== undefined && (value !== "" || !Object.prototype.hasOwnProperty.call(defaults, key))) onDefault(key, value);
    selection.current = {start: position, end: position};
    requestAnimationFrame(() => {
      if (textarea.current?.isConnected && document.activeElement === origin) {
        textarea.current.focus();
        textarea.current.setSelectionRange(position, position);
      }
    });
  }
  return <div className="min-w-0 space-y-3">
    <label className="grid min-w-0 gap-1">{name} ({language})
      <textarea aria-label={name+" ("+language+")"} className="min-h-11 w-full min-w-0 rounded border bg-background p-2" dir="auto" lang={language} rows={4}
        ref={textarea} value={template.text} readOnly={readOnly} onChange={event => onText(event.target.value)} onSelect={event => {
          const input = event.currentTarget;
          selection.current = {start: input.selectionStart, end: input.selectionEnd};
        }} />
    </label>
    <details className="rounded border px-3">
      <summary className="min-h-11 cursor-pointer py-3">{tr("Message preview", "תצוגה מקדימה של ההודעה", "Προεπισκόπηση μηνύματος")} ({language})</summary>
      <aside className="space-y-2 pb-3" aria-label={tr("Message preview", "תצוגת הודעה", "Προεπισκόπηση μηνύματος")}>
        <div className="ms-auto max-w-[85%] rounded-2xl bg-emerald-100 p-3 text-sm text-slate-950" dir="auto" lang={language}>
          <p className="whitespace-pre-wrap break-words">{body || tr("Your message will appear here.", "ההודעה תופיע כאן.", "Το μήνυμά σας θα εμφανιστεί εδώ.")}</p>
          {renderedLine && <p className="whitespace-pre-wrap break-words">{renderedLine}</p>}
          {(template.buttons ?? []).map(button => <p key={button.id} className="mt-2 break-words border-t border-emerald-300 pt-2 text-center">{render(button.label)}</p>)}
        </div>
        <p className="text-xs text-muted-foreground">{tr("Sample preview. The server resolves actual recipient and sender values.",
          "תצוגה לדוגמה. השרת קובע את ערכי הנמען והשולח בפועל.",
          "Ενδεικτική προεπισκόπηση. Ο διακομιστής προσδιορίζει τις πραγματικές τιμές παραλήπτη και αποστολέα.")}</p>
      </aside>
    </details>
    {!readOnly && <details>
      <summary className="min-h-11 cursor-pointer py-3">{tr("Insert a variable", "הוספת משתנה", "Εισαγωγή μεταβλητής")} ({language})</summary>
      <CampaignVariablePicker catalog={catalog} draft={{text: template.text, variableDefaults: defaults}} allowDefaultEdit={allowDefaultEdit} onInsert={insert} />
    </details>}
  </div>;
}
