import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";
import { apiGlobal } from "@/lib/queries/api";
import { variableText } from "./variable-catalog";

export type AdvancedValues = Record<string, string>;
type AudienceSource = "imported" | "contacts";
type Audience = { sources: AudienceSource[]; combine: "AND" | "OR" };
type Rule = { dimension: "language" | "region"; recipientValue: string; senderValue: string; enforcement: "prefer" | "mandatory" };
type Outcome = { id: string; name: string; color: string; countsAsSuccess: boolean; labelId?: string };
type Sender = { id: string; name: string };
const field = "min-h-11 w-full min-w-0 rounded border bg-background p-2";
const group = "min-w-0 space-y-3 rounded border p-3";
const label = "grid min-w-0 gap-1";
const touch = "min-h-11 max-w-full whitespace-normal";
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const nonempty = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const isAudience = (value: unknown): value is Audience => record(value) && Array.isArray(value.sources) &&
  value.sources.every(source => source === "imported" || source === "contacts") && (value.combine === "AND" || value.combine === "OR");
const isRule = (value: unknown): value is Rule => record(value) &&
  (value.dimension === "language" || value.dimension === "region") && typeof value.recipientValue === "string" &&
  typeof value.senderValue === "string" && (value.enforcement === "prefer" || value.enforcement === "mandatory");
const isOutcome = (value: unknown): value is Outcome => record(value) && typeof value.id === "string" &&
  typeof value.name === "string" && typeof value.color === "string" && typeof value.countsAsSuccess === "boolean" &&
  (value.labelId === undefined || typeof value.labelId === "string");
function read(value: string | undefined): unknown {
  try { return value === undefined ? undefined : JSON.parse(value); } catch { return undefined; }
}
const isRules = (value: unknown): value is Rule[] => Array.isArray(value) && value.every(isRule);
const isStatuses = (value: unknown): value is Outcome[] => Array.isArray(value) && value.every(isOutcome);
const isScope = (value: unknown): value is "all" | string[] => value === "all" || (Array.isArray(value) && value.every(nonempty));
export function validAdvancedCampaignFields(values: AdvancedValues) {
  const audience = read(values.audience);
  const scope = read(values.participatingInstances);
  const routes = read(values.routingRules);
  const outcomes = read(values.outcomeStatuses);
  return isAudience(audience) && audience.sources.length > 0 && isScope(scope) &&
    isRules(routes) && routes.every(rule => nonempty(rule.recipientValue) && nonempty(rule.senderValue)) &&
    (outcomes === null || (isStatuses(outcomes) && outcomes.length > 0 &&
      new Set(outcomes.map(status => status.id)).size === outcomes.length &&
      outcomes.every(status => nonempty(status.id) && nonempty(status.name) && nonempty(status.color) &&
        (status.labelId === undefined || nonempty(status.labelId)))));
}
const defaultLabel: Record<string, [string, string, string]> = {
  successful: ["Successful", "הצליח", "Επιτυχής"],
  "not-successful": ["Not successful", "לא הצליח", "Ανεπιτυχής"],
  "needs-follow-up": ["Needs follow-up", "דורש מעקב", "Χρειάζεται παρακολούθηση"],
  pending: ["Pending", "ממתין", "Σε εκκρεμότητα"],
  "not-relevant": ["Not relevant", "לא רלוונטי", "Μη σχετικό"],
};
export function CampaignDefinitionFields({id, values, onChange, readOnly, lockedOutcomeStatusIds, enrolledInstanceIds}: {
  id: string; values: AdvancedValues; onChange: (key: string, value: string) => void; readOnly: boolean; lockedOutcomeStatusIds: readonly string[] | null; enrolledInstanceIds?: readonly string[];
}) {
  const { i18n } = useTranslation();
  const tr = (en: string, he: string, el: string) => variableText(i18n.language, en, he, el);
  const audience = read(values.audience);
  const scope = read(values.participatingInstances);
  const routes = read(values.routingRules);
  const outcomes = read(values.outcomeStatuses);
  const previousScope = useRef<string[]>([]);
  const outcomesLocked = lockedOutcomeStatusIds === null;
  const hasHistoricalOutcomes = !!lockedOutcomeStatusIds?.length;
  const update = (key: string, value: unknown) => onChange(key, JSON.stringify(value, null, 2));
  const sources: AudienceSource[] = ["imported", "contacts"];
  const senders = useQuery({ queryKey: ["campaign-setting-numbers", id], retry: false, queryFn: async () => {
    const { data } = await apiGlobal.get("/campaigns/" + encodeURIComponent(id) + "/senders");
    if (!Array.isArray(data?.senders)) throw Error("Invalid campaign numbers");
    return (data.senders as Sender[]).filter(sender => nonempty(sender.id) && nonempty(sender.name));
  } });
  const defaults = useQuery({ queryKey: ["campaign-setting-outcome-statuses", id], enabled: outcomes === null, retry: false, queryFn: async () => {
    const { data } = await apiGlobal.get("/campaigns/" + encodeURIComponent(id) + "/outcome-statuses");
    if (!isStatuses(data) || !data.length) throw Error("Invalid outcome statuses");
    return data;
  } });
  const friendly = (status: Outcome) => {
    const known = Object.prototype.hasOwnProperty.call(defaultLabel, status.id) ? defaultLabel[status.id] : undefined;
    return known?.[0] === status.name ? tr(...known) : status.name;
  };
  const advancedNotice = tr("This data has a format the form cannot display. View its original value under Advanced campaign settings.",
    "הנתון בפורמט שהטופס לא יכול להציג. הערך המקורי נמצא בהגדרות הקמפיין המתקדמות.",
    "Η μορφή των δεδομένων δεν υποστηρίζεται από τη φόρμα. Δείτε την αρχική τιμή στις προχωρημένες ρυθμίσεις καμπάνιας.");
  return <>
    <fieldset className={group}><legend>{tr("Campaign audience", "קהל היעד של הקמפיין", "Κοινό καμπάνιας")}</legend>
      {isAudience(audience) ? <>
        {sources.map(source => <label key={source} className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={audience.sources.includes(source)} onChange={event => update("audience", {
            ...audience, sources: event.target.checked ? [...audience.sources, source] : audience.sources.filter(item => item !== source),
          })} />
          {source === "imported" ? tr("Imported recipient list", "רשימת נמענים מיובאת", "Εισαγόμενη λίστα παραληπτών") : tr("Existing contacts and chats", "אנשי קשר ושיחות קיימים", "Υπάρχουσες επαφές και συνομιλίες")}
        </label>)}
        {!audience.sources.length && <p role="alert">{tr("Select at least one recipient source.", "בחרו מקור נמענים אחד לפחות.", "Επιλέξτε τουλάχιστον μία πηγή παραληπτών.")}</p>}
        <label className={label}>{tr("Combine sources", "שילוב מקורות", "Συνδυασμός πηγών")}
          <select className={field} value={audience.combine} onChange={event => update("audience", {...audience, combine: event.target.value})}>
            <option value="OR">{tr("Either source", "אחד המקורות", "Οποιαδήποτε πηγή")}</option>
            <option value="AND">{tr("Both sources", "שני המקורות", "Και οι δύο πηγές")}</option>
          </select>
        </label>
      </> : <p>{advancedNotice}</p>}
    </fieldset>
    <fieldset className={group}><legend>{tr("Campaign sending numbers", "מספרי השליחה של הקמפיין", "Αριθμοί αποστολής καμπάνιας")}</legend>
      {isScope(scope) ? <>
        <label className={label}>{tr("Which numbers may send?", "אילו מספרים רשאים לשלוח?", "Ποιοι αριθμοί επιτρέπεται να στέλνουν;")}
          <select className={field} value={scope === "all" ? "all" : "selected"} onChange={event => {
            if (scope !== "all") previousScope.current = scope;
            update("participatingInstances", event.target.value === "all" ? "all" : previousScope.current);
          }}>
            <option value="all">{tr("All eligible numbers", "כל המספרים הכשירים", "Όλοι οι επιλέξιμοι αριθμοί")}</option>
            <option value="selected">{tr("Only selected numbers", "רק המספרים שנבחרו", "Μόνο επιλεγμένοι αριθμοί")}</option>
          </select>
        </label>
        <p className="text-sm">{tr("Number protections always apply. After start, new numbers need explicit approval.",
          "הגנות המספרים חלות תמיד. לאחר ההתחלה, מספרים חדשים דורשים אישור מפורש.",
          "Οι προστασίες των αριθμών ισχύουν πάντα. Μετά την έναρξη, οι νέοι αριθμοί χρειάζονται ρητή έγκριση.")}</p>
        {scope !== "all" && <>
          {senders.isError && <p role="status">{tr("The number list is unavailable. Saved selections are preserved.", "רשימת המספרים אינה זמינה. הבחירות השמורות נשמרות.", "Η λίστα αριθμών δεν είναι διαθέσιμη. Οι αποθηκευμένες επιλογές διατηρούνται.")}</p>}
          {!scope.length && <p role="status">{tr("No numbers selected. The campaign cannot send until a number is selected.", "לא נבחרו מספרים. הקמפיין לא יכול לשלוח עד שייבחר מספר.", "Δεν έχουν επιλεγεί αριθμοί. Η καμπάνια δεν μπορεί να στείλει μέχρι να επιλεγεί αριθμός.")}</p>}
          {[...new Map([...scope.map(id => [id, {id, name: id}] as const), ...(senders.data ?? []).map(sender => [sender.id, sender] as const)]).values()]
            .filter(sender => !readOnly || scope.includes(sender.id)).map(sender => (
              <label key={sender.id} className="flex min-h-11 min-w-0 items-center gap-2 break-all">
                <input type="checkbox" checked={scope.includes(sender.id)} onChange={event => update("participatingInstances",
                  event.target.checked ? [...scope, sender.id] : scope.filter(value => value !== sender.id))} />
                <bdi>{sender.name}</bdi>
              </label>
            ))}
        </>}
      </> : <p>{advancedNotice}</p>}
      {readOnly && enrolledInstanceIds !== undefined && <>
        <p>{tr("Numbers approved for this campaign:", "מספרים שאושרו לקמפיין:", "Αριθμοί που εγκρίθηκαν για την καμπάνια:")}</p>
        {enrolledInstanceIds.length ? <ul className="list-inside list-disc">{enrolledInstanceIds.map(sender => (
          <li key={sender}><bdi>{senders.data?.find(candidate => candidate.id === sender)?.name ?? sender}</bdi></li>
        ))}</ul> : <p>{tr("None.", "אין.", "Κανένας.")}</p>}
      </>}
    </fieldset>
    <fieldset className={group}><legend>{tr("Message routing", "ניתוב הודעות", "Δρομολόγηση μηνυμάτων")}</legend>
      {isRules(routes) ? <>
        {!routes.length && <p>{tr("No language or region rules.", "לא הוגדרו כללי שפה או אזור.", "Δεν υπάρχουν κανόνες γλώσσας ή περιοχής.")}</p>}
        {!readOnly && routes.some(rule => !nonempty(rule.recipientValue) || !nonempty(rule.senderValue)) && <p role="alert">
          {tr("Enter both recipient and sender values for each rule.", "הזינו ערכי נמען ושולח לכל כלל.", "Εισάγετε τιμές παραλήπτη και αποστολέα για κάθε κανόνα.")}
        </p>}
        {routes.map((rule, index) => {
          const change = (patch: Partial<Rule>) => update("routingRules", routes.map((item, n) => n === index ? {...item, ...patch} : item));
          return <fieldset key={index} className="grid min-w-0 gap-3 rounded border p-3 sm:grid-cols-2"><legend>{tr("Rule", "כלל", "Κανόνας")} {index + 1}</legend>
            <label className={label}>{tr("Match by", "התאמה לפי", "Αντιστοίχιση με")}
              <select className={field} value={rule.dimension} onChange={event => change({dimension: event.target.value as Rule["dimension"]})}>
                <option value="language">{tr("Language", "שפה", "Γλώσσα")}</option>
                <option value="region">{tr("Region", "אזור", "Περιοχή")}</option>
              </select>
            </label>
            <label className={label}>{tr("Rule strength", "עוצמת הכלל", "Βαθμός κανόνα")}
              <select className={field} value={rule.enforcement} onChange={event => change({enforcement: event.target.value as Rule["enforcement"]})}>
                <option value="prefer">{tr("Prefer", "העדפה", "Προτίμηση")}</option>
                <option value="mandatory">{tr("Require", "חובה", "Υποχρεωτικό")}</option>
              </select>
            </label>
            <label className={label}>{tr("Recipient value", "ערך הנמען", "Τιμή παραλήπτη")}
              <input className={field} dir="ltr" value={rule.recipientValue} placeholder={rule.dimension === "language" ? "he" : "+30"}
                onChange={event => change({recipientValue: event.target.value})} onBlur={() => {
                  if (rule.recipientValue !== rule.recipientValue.trim()) change({recipientValue: rule.recipientValue.trim()});
                }} />
            </label>
            <label className={label}>{tr("Sending number value", "ערך המספר השולח", "Τιμή αριθμού αποστολής")}
              <input className={field} dir="ltr" value={rule.senderValue} placeholder={rule.dimension === "language" ? "he" : "+30"}
                onChange={event => change({senderValue: event.target.value})} onBlur={() => {
                  if (rule.senderValue !== rule.senderValue.trim()) change({senderValue: rule.senderValue.trim()});
                }} />
            </label>
            {!readOnly && <Button className={touch+" justify-self-start"} type="button" variant="outline"
              onClick={() => update("routingRules", routes.filter((_, n) => n !== index))}>{tr("Remove routing rule", "הסרת כלל ניתוב", "Αφαίρεση κανόνα δρομολόγησης")}</Button>}
          </fieldset>;
        })}
        {!readOnly && <Button className={touch} type="button" variant="outline"
          onClick={() => update("routingRules", [...routes, {dimension: "language", recipientValue: "", senderValue: "", enforcement: "prefer"}])}>
          {tr("Add routing rule", "הוספת כלל ניתוב", "Προσθήκη κανόνα δρομολόγησης")}
        </Button>}
      </> : <p>{advancedNotice}</p>}
    </fieldset>
    <fieldset className={group} disabled={outcomesLocked}><legend>{tr("Reply outcome setup", "הגדרת סטטוסים לתשובות", "Ρύθμιση καταστάσεων απαντήσεων")}</legend>
      {outcomesLocked && !readOnly && <p>{tr("Read-only: the server could not check which statuses have been used. Reload before changing outcomes.",
        "לצפייה בלבד: השרת לא הצליח לבדוק אילו סטטוסים היו בשימוש. יש לטעון מחדש לפני שינויים.",
        "Μόνο για ανάγνωση: ο διακομιστής δεν μπόρεσε να ελέγξει ποιες καταστάσεις έχουν χρησιμοποιηθεί. Φορτώστε ξανά πριν από αλλαγές.")}</p>}
      {hasHistoricalOutcomes && !readOnly && <p>{tr("Used status IDs, success counting and contact labels are locked to protect past reports. Display names and colors can still be edited.",
        "מזהים, ספירת הצלחה ותוויות של סטטוסים שכבר בשימוש נעולים כדי להגן על דוחות קודמים. עדיין אפשר לערוך שמות וצבעים לתצוגה.",
        "Τα αναγνωριστικά, η καταμέτρηση επιτυχίας και οι ετικέτες επαφών που έχουν χρησιμοποιηθεί είναι κλειδωμένα για την προστασία των παλαιότερων αναφορών. Μπορείτε να αλλάξετε τα ονόματα εμφάνισης και τα χρώματα.")}</p>}
      {outcomes === null ? <>
        <p>{tr("Using the standard outcome statuses.", "בשימוש סטטוסי ברירת המחדל.", "Χρησιμοποιούνται οι τυπικές καταστάσεις αποτελεσμάτων.")}</p>
        {defaults.data && <ul className="list-inside list-disc">{defaults.data.map(status => <li key={status.id}><bdi>{friendly(status)}</bdi></li>)}</ul>}
        {defaults.isError && <p role="status">{tr("The standard status list is unavailable.", "רשימת סטטוסי ברירת המחדל אינה זמינה.", "Η λίστα τυπικών καταστάσεων δεν είναι διαθέσιμη.")}</p>}
        {!readOnly && !outcomesLocked && <Button className={touch} type="button" variant="outline" disabled={!defaults.data}
          onClick={() => update("outcomeStatuses", defaults.data)}>{tr("Customize outcome statuses", "התאמת סטטוסים לתשובות", "Προσαρμογή καταστάσεων αποτελεσμάτων")}</Button>}
      </> : isStatuses(outcomes) ? <>
        {outcomes.map((status, index) => {
          const locked = lockedOutcomeStatusIds?.includes(status.id) ?? false;
          const change = (patch: Partial<Outcome>) => update("outcomeStatuses", outcomes.map((row, n) => n === index ? {...row, ...patch} : row));
          return <fieldset key={index} className="grid min-w-0 gap-3 rounded border p-3 sm:grid-cols-2"><legend>{tr("Status", "סטטוס", "Κατάσταση")} {index + 1}</legend>
            <label className={label}>{tr("Status ID", "מזהה סטטוס", "Αναγνωριστικό κατάστασης")}<input className={field} dir="ltr" value={status.id} disabled={locked} onChange={event => change({id: event.target.value})} /></label>
            <label className={label}>{tr("Display name", "שם לתצוגה", "Εμφανιζόμενο όνομα")}<input className={field} dir="auto" value={status.name} onChange={event => change({name: event.target.value})} /></label>
            <label className={label}>{tr("Color", "צבע", "Χρώμα")}<input className={field} dir="ltr" value={status.color} onChange={event => change({color: event.target.value})} /></label>
            <label className={label}>{tr("Contact label ID (optional)", "מזהה תווית איש קשר (רשות)", "Αναγνωριστικό ετικέτας επαφής (προαιρετικό)")}
              <input className={field} dir="ltr" value={status.labelId ?? ""} disabled={locked} onChange={event => change({labelId: event.target.value || undefined})} />
            </label>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={status.countsAsSuccess} disabled={locked}
              onChange={event => change({countsAsSuccess: event.target.checked})} />{tr("Counts as success", "נספר כהצלחה", "Προσμετράται ως επιτυχία")}</label>
            {!readOnly && !outcomesLocked && <Button className={touch+" justify-self-start"} type="button" variant="outline" disabled={outcomes.length === 1 || locked}
              onClick={() => update("outcomeStatuses", outcomes.filter((_, n) => n !== index))}>{tr("Remove status", "הסרת סטטוס", "Αφαίρεση κατάστασης")}</Button>}
          </fieldset>;
        })}
        {!readOnly && !outcomesLocked && <div className="flex flex-wrap gap-2">
          <Button className={touch} type="button" variant="outline"
            onClick={() => update("outcomeStatuses", [...outcomes, {id:"", name:"", color:"#64748b", countsAsSuccess:false}])}>
            {tr("Add status", "הוספת סטטוס", "Προσθήκη κατάστασης")}
          </Button>
          <Button className={touch} type="button" variant="outline" disabled={hasHistoricalOutcomes} onClick={() => update("outcomeStatuses", null)}>
            {tr("Use standard statuses", "שימוש בסטטוסים הרגילים", "Χρήση τυπικών καταστάσεων")}
          </Button>
        </div>}
      </> : <p>{advancedNotice}</p>}
    </fieldset>
  </>;
}
