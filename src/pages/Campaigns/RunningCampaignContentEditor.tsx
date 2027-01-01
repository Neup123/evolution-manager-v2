import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";
import { CampaignTemplateEditor, type EditableCampaignTemplate } from "./CampaignTemplateEditor";
import { displayedOptOutKeywords, displayedOptOutLine, optOutDefault, type OptOutDefaults } from "./CampaignOptOutFields";
import { containsLiteralOptOutPhrase, likelyManualOptOutFooter } from "./campaign-opt-out-preview";
import { campaignMediaCaptionLimit, campaignTemplateType, hasCampaignMediaTemplate, sameCampaignTemplateMedia, validCampaignTemplateContent, type CampaignMediaPolicy } from "@/lib/campaign-media";

type Templates = Record<string, EditableCampaignTemplate>;
type Texts = Record<string, string>;
type ContentSource = {
  id: string;
  templates: Templates;
  inboundTrigger?: unknown;
  fallbackLanguage: string;
  variableDefaults: Record<string, string>;
  optOutLines?: Record<string, string>;
  optOutKeywords?: unknown;
  contentRevision?: string | null;
  editability?: {contentEditable?: boolean};
};
type Content = {
  id: string;
  revision: string | null;
  templates: Templates;
  inbound?: Templates;
  fallbackLanguage: string;
  variableDefaults: Record<string, string>;
  optOutLines: Record<string, string>;
  optOutKeywords: Record<string, string[]>;
};
const nonblank = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const isTemplates = (value: unknown): value is Templates =>
  !!value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length > 0 && Object.values(value as Record<string, unknown>).every(item =>
    !!item && typeof item === "object" && "text" in item && validCampaignTemplateContent(item as EditableCampaignTemplate));

function readContent(source: ContentSource | undefined, editable: boolean): Content | null {
  if (!source || (editable && source.editability?.contentEditable !== true) ||
    !isTemplates(source.templates) || (source.contentRevision !== null && !nonblank(source.contentRevision))) return null;
  const trigger = source.inboundTrigger as {messageMode?: string; templates?: unknown} | null | undefined;
  const alternate = trigger?.messageMode === "different" || (trigger?.messageMode === undefined && trigger?.templates !== undefined);
  const inbound = alternate ? trigger?.templates : undefined;
  if (alternate && !isTemplates(inbound)) return null;
  return {id: source.id, revision: source.contentRevision, templates: source.templates,
    inbound: isTemplates(inbound) ? inbound : undefined,
    fallbackLanguage: source.fallbackLanguage, variableDefaults: source.variableDefaults, optOutLines: source.optOutLines ?? {},
    optOutKeywords: readKeywords(source.optOutKeywords)};
}

function readKeywords(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([language, words]) =>
    Array.isArray(words) ? [[language, words.filter(nonblank)]] : []));
}

export const editableRunningCampaignContent = (source: ContentSource | undefined) => readContent(source, true);

const textsOf = (items: Templates | undefined): Texts =>
  Object.fromEntries(Object.entries(items ?? {}).map(([language, template]) => [language, template.text]));
const sameTexts = (left: Texts, right: Texts) =>
  Object.keys(left).length === Object.keys(right).length &&
  Object.entries(left).every(([language, text]) => Object.prototype.hasOwnProperty.call(right, language) && right[language] === text);
const sameSealedMedia = (left:Templates|undefined,right:Templates|undefined) => {
  const a=left??{};
  const b=right??{};
  return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([language,template])=>
    Object.prototype.hasOwnProperty.call(b,language)&&sameCampaignTemplateMedia(template,b[language]));
};
const validFutureBodies=(original:Templates|undefined,values:Texts)=>Object.entries(values).every(([lang,text])=>
  nonblank(text)&&!!original?.[lang]&&(campaignTemplateType(original[lang])==="text"||text.length<=campaignMediaCaptionLimit));

export function RunningCampaignContentEditor({initial, available, currentRevision, optOutDefaults, mediaPolicy, readback, setParentBusy, onChanged, onClose}: {
  initial: Content;
  available: boolean;
  currentRevision?: string | null;
  optOutDefaults: OptOutDefaults | undefined;
  mediaPolicy?:CampaignMediaPolicy;
  readback: () => Promise<ContentSource | undefined>;
  setParentBusy: (busy: boolean) => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const {i18n} = useTranslation();
  const locale = i18n.language.toLowerCase().split("-")[0];
  const tr = (en: string, he: string, el: string) => locale === "he" ? he : locale === "el" ? el : en;
  const headingId = useId();
  const scopeId = useId();
  const [base, setBase] = useState(initial);
  const [primary, setPrimary] = useState(() => textsOf(initial.templates));
  const [inbound, setInbound] = useState(() => textsOf(initial.inbound));
  const [optOutEdits, setOptOutEdits] = useState<Texts>({});
  const [primaryLanguage, setPrimaryLanguage] = useState("");
  const [inboundLanguage, setInboundLanguage] = useState("");
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const [needsReadback, setNeedsReadback] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const changedInbound = !sameTexts(inbound, textsOf(base.inbound));
  const changedOptOut = Object.keys(optOutEdits).length > 0;
  const changed = !sameTexts(primary, textsOf(base.templates)) || changedInbound || changedOptOut;
  const validOptOut = Object.entries(optOutEdits).every(([language, line]) =>
    nonblank(line) && !/[\r\n\u2028\u2029]/.test(line) &&
    keywordList(language, {...base.optOutLines, ...optOutEdits}).some(keyword => containsLiteralOptOutPhrase(line, keyword)));
  const valid = validFutureBodies(base.templates,primary) && validFutureBodies(base.inbound,inbound) && validOptOut;
  const canEdit = available && currentRevision === base.revision && !needsReadback;
  const locked = !canEdit || busy;

  function accept(snapshot: Content) {
    setBase(snapshot);
    setPrimary(textsOf(snapshot.templates));
    setInbound(textsOf(snapshot.inbound));
    setOptOutEdits({});
  }

  async function save() {
    if (working.current || !canEdit || !valid || !changed) return;
    working.current = true;
    setBusy(true);
    setParentBusy(true);
    setError("");
    setNotice("");
    let writeAcknowledged = false;
    try {
      const {data} = await apiGlobal.patch<ContentSource>("/campaigns/" + encodeURIComponent(base.id) + "/content", {
        expectedRevision: base.revision, templates: primary, ...(changedInbound ? {inboundTemplates: inbound} : {}),
        ...(changedOptOut ? {optOutLines: optOutEdits} : {}),
      });
      writeAcknowledged = true;
      // A transport acknowledgement is not enough. Confirm the exact revision and saved texts in a fresh GET.
      const saved = readContent(await readback(), false);
      if (!saved || saved.id !== base.id || !nonblank(data?.contentRevision) ||
        data.contentRevision === base.revision || saved.revision !== data.contentRevision ||
        !sameTexts(primary, textsOf(saved.templates)) || !sameTexts(inbound, textsOf(saved.inbound)) ||
        !sameSealedMedia(base.templates,saved.templates)||!sameSealedMedia(base.inbound,saved.inbound)||
        Object.entries(optOutEdits).some(([language, line]) => saved.optOutLines[language] !== line)) {
        throw Error("Campaign message readback did not match");
      }
      accept(saved);
      onChanged();
      setNotice(tr("Message text saved for future sends only.", "נוסח ההודעות נשמר לשליחות עתידיות בלבד.", "Το κείμενο αποθηκεύτηκε μόνο για μελλοντικές αποστολές."));
    } catch (failure) {
      const status = (failure as {response?: {status?: number}})?.response?.status;
      // Only a rejection of the PATCH itself is a definitive validation failure.
      // An HTTP 400 from the subsequent readback tells us nothing about whether the edit committed.
      if (!writeAcknowledged && status === 400) {
        setError(tr("The text was not saved. Check the message text, template variables and opt-out response words. An edit cannot change another language's inherited opt-out line.",
          "הנוסח לא נשמר. בדקו את הטקסט, את משתני התבנית ואת מילות התגובה להסרה. עריכה לא יכולה לשנות את שורת ההסרה הנורשת בשפה אחרת.",
          "Το κείμενο δεν αποθηκεύτηκε. Ελέγξτε τα μηνύματα, τις μεταβλητές και τις λέξεις απάντησης για εξαίρεση. Η αλλαγή δεν επιτρέπεται να επηρεάσει την κληρονομημένη γραμμή άλλης γλώσσας."));
      } else {
        setNeedsReadback(true);
        setError(!writeAcknowledged && status === 409
          ? tr("The campaign changed. Reload the saved text before trying again.", "הקמפיין השתנה. טענו את הנוסח השמור לפני ניסיון נוסף.", "Η καμπάνια άλλαξε. Φορτώστε το αποθηκευμένο κείμενο πριν δοκιμάσετε ξανά.")
          : tr("Could not confirm the save. Reload the saved text before trying again.", "לא ניתן לאשר שהנוסח נשמר. טענו את הנוסח השמור לפני ניסיון נוסף.", "Δεν επιβεβαιώθηκε η αποθήκευση. Φορτώστε το αποθηκευμένο κείμενο πριν δοκιμάσετε ξανά."));
      }
    } finally {
      working.current = false;
      setBusy(false);
      setParentBusy(false);
    }
  }

  async function reload() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setParentBusy(true);
    setNotice("");
    try {
      const saved = readContent(await readback(), true);
      if (!saved || saved.id !== base.id) throw Error("Campaign content unavailable");
      accept(saved);
      setError("");
      setNeedsReadback(false);
    } catch {
      setError(tr("Could not reload editable text. Keep a copy of your text before closing.",
        "לא ניתן לטעון נוסח שניתן לעריכה. שמרו עותק של הנוסח לפני הסגירה.",
        "Δεν ήταν δυνατή η φόρτωση επεξεργάσιμου κειμένου. Κρατήστε ένα αντίγραφο πριν κλείσετε."));
    } finally {
      working.current = false;
      setBusy(false);
      setParentBusy(false);
    }
  }

  function keywordList(language: string, lines: Texts): string[] {
    return displayedOptOutKeywords(lines, optOutDefaults, base.optOutKeywords, language, base.fallbackLanguage);
  }

  function updateOptOut(language: string, text: string) {
    const savedLine = displayedOptOutLine(base.optOutLines, optOutDefaults, language, base.fallbackLanguage);
    setOptOutEdits(current => {
      if (text !== savedLine) return {...current, [language]: text};
      return Object.fromEntries(Object.entries(current).filter(([key]) => key !== language));
    });
  }

  function renderGroup(kind: "primary" | "inbound", originals: Templates, values: Texts, language: string,
    setLanguage: (language: string) => void, update: (language: string, text: string) => void) {
    const languages = Object.keys(originals);
    const chosen = [language, locale, base.fallbackLanguage, languages[0]].find(candidate =>
      Object.prototype.hasOwnProperty.call(originals, candidate))!;
    const title = kind === "primary" ? tr("Campaign message", "הודעת הקמפיין", "Μήνυμα καμπάνιας")
      : tr("Automatic reply message", "הודעת תשובה אוטומטית", "Μήνυμα αυτόματης απάντησης");
    const languageLabel = kind === "primary" ? tr("Campaign message language", "שפת הודעת הקמפיין", "Γλώσσα μηνύματος καμπάνιας")
      : tr("Automatic reply language", "שפת התשובה האוטומטית", "Γλώσσα αυτόματης απάντησης");
    const lines = {...base.optOutLines, ...optOutEdits};
    const line = displayedOptOutLine(lines, optOutDefaults, chosen, base.fallbackLanguage);
    const standard = optOutDefault(optOutDefaults, chosen, base.fallbackLanguage);
    const words = keywordList(chosen, lines);
    const directWords = [...(standard ? [standard.keyword] : []), ...(base.optOutKeywords[chosen] ?? [])];
    const canChangeLine = kind === "primary" && !!(line || Object.prototype.hasOwnProperty.call(optOutEdits, chosen)) && directWords.length > 0;
    const manualFooter = line ? likelyManualOptOutFooter(values[chosen], line, standard?.text, words) : null;
    const movable = canChangeLine && manualFooter && nonblank(manualFooter.body) && !manualFooter.line.includes("{{") &&
      directWords.some(keyword => containsLiteralOptOutPhrase(manualFooter.line, keyword));
    return <fieldset className="min-w-0 space-y-3 rounded border p-3" disabled={busy}>
      <legend className="font-medium">{title}</legend>
      {languages.length > 1 && <label className="grid min-w-0 gap-1">{languageLabel}<select aria-label={languageLabel} dir="ltr"
        className="min-h-11 w-full min-w-0 rounded border bg-background p-2" value={chosen} onChange={event => setLanguage(event.target.value)}>
        {languages.map(lang => <option key={lang} value={lang}>{lang}</option>)}
      </select></label>}
      <CampaignTemplateEditor key={chosen} language={chosen} name={title} template={{...originals[chosen],text:values[chosen]}}
        optOutLine={line} standardOptOutLine={standard?.text} optOutKeywords={words} defaults={base.variableDefaults} readOnly={locked} allowDefaultEdit={false} mediaPolicy={mediaPolicy}
        mediaReviewScope={JSON.stringify([base.id,base.revision,currentRevision,kind])} mediaReviewDisabled={locked}
        onText={text => update(chosen, text)} onDefault={() => undefined}/>
      {manualFooter && <div className="space-y-2 rounded border p-2 text-sm">
        <p role="status">{tr(
          "The last line may already be an opt-out instruction. If that is all it contains, move it below so the same wording is added once.",
          "ייתכן שהשורה האחרונה כבר כוללת הוראת הסרה. אם זה כל תוכנה, אפשר להעביר אותה לשורה הנפרדת כדי שהנוסח יצורף פעם אחת.",
          "Η τελευταία γραμμή μπορεί να είναι οδηγία εξαίρεσης. Αν περιέχει μόνο αυτή την οδηγία, μετακινήστε την παρακάτω ώστε το ίδιο κείμενο να προστεθεί μία φορά.")}</p>
        <p dir="auto" lang={chosen} className="whitespace-pre-wrap break-words">{manualFooter.line}</p>
        {movable && <Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" disabled={locked}
          onClick={()=>{update(chosen, manualFooter.body);updateOptOut(chosen, manualFooter.line);}}>{tr(
            "Move last line to opt-out wording", "העברת השורה האחרונה לנוסח ההסרה",
            "Μετακίνηση της τελευταίας γραμμής στο κείμενο εξαίρεσης")}</Button>}
      </div>}
      <div className="min-w-0 space-y-1 rounded border p-2 text-sm">
        {canChangeLine
          ? <label className="grid min-w-0 gap-1 font-medium">{tr("Separate opt-out wording", "נוסח הסרה נפרד", "Ξεχωριστό κείμενο εξαίρεσης")}
            <input className="min-h-11 w-full min-w-0 rounded border bg-background p-2 font-normal" dir="auto" lang={chosen}
              value={line} readOnly={locked} onChange={event => updateOptOut(chosen, event.target.value)}/>
          </label>
          : <><p className="font-medium">{tr("Separate opt-out line (read-only)", "שורת הסרה נפרדת (לצפייה בלבד)", "Ξεχωριστή γραμμή εξαίρεσης (μόνο για ανάγνωση)")}</p>
            <p className="whitespace-pre-wrap break-words" dir="auto" lang={line ? chosen : undefined}>
              {line || tr("The opt-out line used by the server has not loaded. The preview may be incomplete.",
                "שורת ההסרה שבה משתמש השרת טרם נטענה. ייתכן שהתצוגה המקדימה חלקית.",
                "Η γραμμή εξαίρεσης του διακομιστή δεν έχει φορτωθεί. Η προεπισκόπηση μπορεί να είναι ελλιπής.")}
            </p></>}
        {(line || canChangeLine) && <p className="text-muted-foreground">{tr(
          "Used for future campaign messages and automatic replies in this language. Keep an existing response word or phrase in this line.",
          "משמש להודעות הקמפיין ולתשובות האוטומטיות העתידיות בשפה זו. השאירו בשורה מילת תגובה או ביטוי תגובה קיימים.",
          "Χρησιμοποιείται σε μελλοντικά μηνύματα καμπάνιας και αυτόματες απαντήσεις σε αυτή τη γλώσσα. Κρατήστε μια υπάρχουσα λέξη ή φράση απάντησης.")}</p>}
      </div>
    </fieldset>;
  }

  return <section dir={locale === "he" ? "rtl" : locale === "el" || locale === "en" ? "ltr" : undefined}
    aria-labelledby={headingId} aria-describedby={scopeId} aria-busy={busy} className="min-w-0 space-y-3 rounded border p-3">
    <h3 id={headingId} className="font-semibold">{tr("Edit text for future sends", "עריכת נוסח לשליחות עתידיות", "Επεξεργασία κειμένου για μελλοντικές αποστολές")}</h3>
    <p id={scopeId}>{tr(
      "From now on: the new text applies only to messages not yet reserved for sending when you save. Messages already reserved, in the queue, in progress or sent do not change, even if delivery is uncertain.",
      "מכאן והלאה: הנוסח החדש יחול רק על הודעות שטרם שוריינו לשליחה בעת השמירה. הודעות שכבר שוריינו, נמצאות בתור, בתהליך שליחה או נשלחו לא ישתנו, גם אם המסירה אינה ודאית.",
      "Από εδώ και στο εξής: το νέο κείμενο ισχύει μόνο για μηνύματα που δεν έχουν ακόμη δεσμευτεί για αποστολή κατά την αποθήκευση. Μηνύματα που έχουν ήδη δεσμευτεί, βρίσκονται στην ουρά, αποστέλλονται ή έχουν αποσταλεί δεν αλλάζουν, ακόμη κι αν η παράδοση είναι αβέβαιη.")}</p>
    <p className="text-sm text-muted-foreground">{tr(
      "Only message text and opt-out wording can change here. For media templates, only the caption text can change; message types, media files, response words, opt-out protection, languages, buttons, default variable values, schedule, numbers and safety limits stay locked.",
      "כאן ניתן לשנות רק את נוסח ההודעות ואת נוסח שורת ההסרה. בתבניות מדיה ניתן לשנות רק את הכיתוב; סוגי ההודעות, קובצי המדיה, מילות התגובה, הגנות ההסרה, השפות, הכפתורים, ערכי ברירת המחדל, שעות השליחה, המספרים ומגבלות הבטיחות נשארים נעולים.",
      "Εδώ αλλάζει μόνο το κείμενο του μηνύματος και της γραμμής εξαίρεσης. Για πρότυπα πολυμέσων αλλάζει μόνο η λεζάντα· οι τύποι μηνυμάτων, τα αρχεία πολυμέσων, οι λέξεις απάντησης, οι προστασίες εξαίρεσης, οι γλώσσες, τα κουμπιά, οι προεπιλογές, το πρόγραμμα, οι αριθμοί και τα όρια ασφαλείας παραμένουν κλειδωμένα.")}</p>
    {(hasCampaignMediaTemplate(base.templates)||hasCampaignMediaTemplate(base.inbound??{}))&&<p className="text-sm">{tr(
      "The media file is immutable after start. Already reserved messages are bound to their original file; replacement is not supported in this editor.",
      "קובץ המדיה אינו ניתן לשינוי לאחר ההפעלה. הודעות שכבר שוריינו קשורות לקובץ המקורי שלהן; החלפה אינה נתמכת בעורך זה.",
      "Το αρχείο πολυμέσων είναι αμετάβλητο μετά την έναρξη. Τα ήδη δεσμευμένα μηνύματα συνδέονται με το αρχικό τους αρχείο· δεν υποστηρίζεται αντικατάσταση σε αυτόν τον επεξεργαστή.")}</p>}
    {renderGroup("primary", base.templates, primary, primaryLanguage, setPrimaryLanguage,
      (language, text) => setPrimary(current => ({...current, [language]: text})))}
    {base.inbound && renderGroup("inbound", base.inbound, inbound, inboundLanguage, setInboundLanguage,
      (language, text) => setInbound(current => ({...current, [language]: text})))}
    {error && <p role="alert">{error}</p>}
    {!canEdit && !error && <p role="alert">{tr("The saved campaign state has changed or could not be verified.", "מצב הקמפיין השמור השתנה או שלא ניתן לאמת אותו.", "Η αποθηκευμένη κατάσταση της καμπάνιας άλλαξε ή δεν ήταν δυνατό να επαληθευτεί.")}</p>}
    {!validOptOut ? <p role="status">{tr(
      "Each edited opt-out line must contain an existing response word or phrase and cannot be empty or span multiple lines.",
      "כל שורת הסרה שנערכה חייבת לכלול מילת תגובה או ביטוי תגובה קיימים, ואסור שתהיה ריקה או תתפרס על כמה שורות.",
      "Κάθε αλλαγμένη γραμμή εξαίρεσης πρέπει να περιέχει υπάρχουσα λέξη ή φράση απάντησης, να μην είναι κενή και να μη χωρίζεται σε πολλές γραμμές.")}</p>
      : !valid && <p role="status">{tr("Enter text for all existing messages.", "הזינו טקסט בכל ההודעות הקיימות.", "Εισαγάγετε κείμενο σε όλα τα υπάρχοντα μηνύματα.")}</p>}
    {notice && <p role="status">{notice}</p>}
    {!canEdit && <p className="text-sm">{tr("Reloading replaces unsaved text. Copy it first if you need it.", "טעינה מחדש מחליפה נוסח שלא נשמר. העתיקו אותו תחילה אם הוא נחוץ.", "Η επαναφόρτωση αντικαθιστά το μη αποθηκευμένο κείμενο. Αν το χρειάζεστε, αντιγράψτε το πρώτα.")}</p>}
    <div className="flex flex-wrap gap-2">
      {canEdit ? <Button type="button" className="min-h-11 max-w-full whitespace-normal" disabled={locked || !valid || !changed} onClick={save}>
        {busy ? tr("Saving…", "שומר…", "Αποθήκευση…") : tr("Save text for future sends", "שמירת נוסח לשליחות עתידיות", "Αποθήκευση κειμένου για μελλοντικές αποστολές")}
      </Button> : <Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" disabled={busy} onClick={reload}>
        {tr("Reload saved text", "טעינת הנוסח השמור מחדש", "Επαναφόρτωση αποθηκευμένου κειμένου")}
      </Button>}
      <Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" disabled={busy} onClick={onClose}>
        {changed ? tr("Discard unsaved text", "ביטול נוסח שלא נשמר", "Απόρριψη μη αποθηκευμένου κειμένου")
          : tr("Close text editor", "סגירת עורך הנוסח", "Κλείσιμο επεξεργαστή κειμένου")}
      </Button>
    </div>
  </section>;
}
