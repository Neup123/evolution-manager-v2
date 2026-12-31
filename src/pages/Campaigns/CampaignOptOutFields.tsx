import { useTranslation } from "react-i18next";

export type OptOutDefaults=Record<string,{text:string;keyword:string}>;
const base=(language:string)=>language.toLowerCase().split("-")[0];
export function optOutDefault(defaults:OptOutDefaults|undefined,language:string,fallback:string) {
  return defaults?.[base(language)]??defaults?.[base(fallback)]??defaults?.en;
}
export function displayedOptOutLine(lines:Record<string,string>,defaults:OptOutDefaults|undefined,language:string,fallback:string) {
  return lines[language]??defaults?.[base(language)]?.text??(defaults?lines[fallback]:undefined)??optOutDefault(defaults,language,fallback)?.text??"";
}
/** The API default word and literal configured words for the effective saved line. */
export function displayedOptOutKeywords(lines:Record<string,string>, defaults:OptOutDefaults|undefined,
  words:Record<string,string[]>, language:string, fallback:string): string[] {
  const standard = optOutDefault(defaults,language,fallback);
  return [
    ...(standard ? [standard.keyword] : []),
    ...(words[language] ?? []),
    ...(defaults && !defaults[base(language)] && lines[language] === undefined && lines[fallback] !== undefined
      ? (words[fallback] ?? []) : []),
  ];
}
export const parseOptOutKeywords=(values:Record<string,string>)=>Object.fromEntries(
  Object.entries(values).map(([lang,text])=>[lang,text.split(/\r\n|[\n\r\u2028\u2029]/).map(word=>word.trim()).filter(Boolean)])
);
export function formatOptOutKeywords(value:unknown):Record<string,string> {
  if(!value||typeof value!=="object"||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).flatMap(([lang,words])=>Array.isArray(words)&&words.every(word=>typeof word==="string")?[[lang,words.join("\n")]]:[]));
}

const field="min-h-11 min-w-0 rounded border bg-background p-2 text-sm";
function useOptOutTranslation() {
  const {i18n}=useTranslation();
  const lang=i18n.language.toLowerCase();
  return (en:string,he:string,el:string)=>lang.startsWith("he")?he:lang.startsWith("el")?el:en;
}

export function CampaignOptOutLineField({language,value,onChange,defaultUnavailable=false}:{language:string;value:string;onChange:(value:string)=>void;defaultUnavailable?:boolean}) {
  const tr=useOptOutTranslation();
  return <div className="min-w-0 space-y-1">
    <label className="grid gap-1 text-sm">
      {tr("Opt-out line","שורת הסרה","Γραμμή εξαίρεσης")} ({language})
      <input className={field} dir="auto" lang={language} value={value} onChange={event=>onChange(event.target.value)} />
    </label>
    {defaultUnavailable&&<p className="text-sm text-muted-foreground" role="status">{tr("Default line unavailable; load the planning preview before sending.","שורת ברירת המחדל אינה זמינה; יש לטעון תצוגת תכנון לפני השליחה.","Η προεπιλεγμένη γραμμή δεν είναι διαθέσιμη· φορτώστε την προεπισκόπηση πριν την αποστολή.")}</p>}
    <p className="text-sm text-muted-foreground">{tr(
      "Appended once to every message so recipients can stop future campaigns. Keep a response word or phrase separate from template variables.",
      "מצורף פעם אחת לכל הודעה כדי שהנמענים יוכלו להפסיק הודעות מקמפיינים עתידיים. השאירו מילת או ביטוי תגובה בנפרד ממשתני התבנית.",
      "Προστίθεται μία φορά σε κάθε μήνυμα, ώστε οι παραλήπτες να μπορούν να σταματήσουν μελλοντικές καμπάνιες. Κρατήστε μια λέξη ή φράση απάντησης χωριστά από τις μεταβλητές προτύπου."
    )} {tr("Optional variable, for example","משתנה לבחירה, לדוגמה","Προαιρετική μεταβλητή, για παράδειγμα")} <code dir="ltr">{"{{name}}"}</code>.</p>
  </div>;
}

export function CampaignOptOutKeywordsField({language,value,onChange,defaultKeyword}:{language:string;value:string;onChange:(value:string)=>void;defaultKeyword?:string}) {
  const tr=useOptOutTranslation();
  return <div className="min-w-0 space-y-1">
    <label className="grid gap-1 text-sm">
      {tr("Opt-out keywords","מילות מפתח להסרה","Λέξεις-κλειδιά εξαίρεσης")} ({language})
      <textarea className={field} rows={2} dir="auto" lang={language} value={value} onChange={event=>onChange(event.target.value)} />
    </label>
    <p className="text-sm text-muted-foreground">{defaultKeyword&&<>{tr("Default response","מילת תגובה כברירת מחדל","Προεπιλεγμένη απάντηση")}: <bdi>{defaultKeyword}</bdi>. </>}{tr("One additional word or phrase per line. Opt-out applies to future campaigns as well.","מילה או ביטוי נוספים בכל שורה. ההסרה חלה גם על קמפיינים עתידיים.","Μία επιπλέον λέξη ή φράση ανά γραμμή. Η εξαίρεση ισχύει και για μελλοντικές καμπάνιες.")}</p>
  </div>;
}
