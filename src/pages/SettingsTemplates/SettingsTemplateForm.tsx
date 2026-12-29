import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@evoapi/design-system/button";
import { Form, FormInput, FormSelect, FormSwitch } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SettingsTemplate, TemplateSettings } from "@/lib/queries/settingsTemplates";

import { isTemplateTimeZone, templateTimeZones } from "@/lib/template-targets";
import { TemplateLookup, CacheOverridesField, RecipientListField } from "./TemplateLookupFields";
import { MistakesGeneratorFields } from "@/components/settings/MistakesGeneratorFields";
import { mistakesFields, mistakesBounds, mistakesBoundsError, readMistakesFields, serializeMistakesFields } from "@/lib/mistakes-settings";

const validWarmup = (start: string, caps: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(start)) return false;
  const time = Date.parse(start);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== (start.length === 20 ? start.replace("Z", ".000Z") : start)) return false;
  const values = caps.split(",").map(x => x.trim());
  return values.length > 0 && values.length <= 366 && values.every((v, i) => /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) <= 100000 && (i === 0 || Number(v) >= Number(values[i - 1])));
};

const schema = z
  .object({
    name: z.string().trim().min(1).max(255),
    localReadTtlSeconds: z.coerce.number().int().min(0).max(2592000),
    localReadTtlOverrides: z.string().refine((v) => {
      try {
        const x = JSON.parse(v || "{}");
        return x && typeof x === "object" && !Array.isArray(x) && Object.values(x).every((n) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 2592000);
      } catch {
        return false;
      }
    }, "Enter a JSON object with TTL seconds"),
    ...mistakesFields,
    mistakesOverride: z.boolean(),
    automationEnabled: z.boolean(),
    typingEnabled: z.boolean(),
    typingMinMs: z.coerce.number().int().min(0).max(40000),
    typingMaxMs: z.coerce.number().int().min(0).max(40000),
    typingCharactersPerSecond: z.coerce.number().min(1).max(100),
    typingJitterPercent: z.coerce.number().int().min(0).max(25),
    typingPresence: z.enum(["composing", "recording"]),
    typingApplyToMediaCaptions: z.boolean(),
    instancePerMinute: z.coerce.number().int().min(1).max(10000),
    instancePerHour: z.string().refine(v => v === "" || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 1000000), "Enter a whole number between 1 and 1000000"),
    instancePerDay: z.coerce.number().int().min(1).max(1000000),
    recipientPerMinute: z.coerce.number().int().min(1).max(1000),
    recipientPerDay: z.coerce.number().int().min(1).max(100000),
    minimumIntervalMs: z.coerce.number().int().min(0).max(600000),
    campaignOverride: z.boolean(),
    campaignAllowed: z.boolean(),
    campaignDailyCap: z.string().refine(v => v === "" || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v))), "Enter a nonnegative whole number"),
    optOutPausePercent: z.string().refine(v => v === "" || (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 100), "Enter a percentage greater than 0 and at most 100"),
    warmupStart: z.string(),
    warmupCaps: z.string(),
    outreachEnabled: z.boolean(),
    newOrDormantRecipientsPerDay: z.coerce.number().int().min(1).max(100000),
    dormantAfterDays: z.coerce.number().int().min(1).max(3650),
    quietHoursEnabled: z.boolean(),
    quietHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    quietHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    quietHoursTimeZone: z.string().min(1).max(100).refine(isTemplateTimeZone, "Choose a valid IANA time zone"),
    duplicateEnabled: z.boolean(),
    duplicateWindowSeconds: z.coerce.number().int().min(1).max(86400),
    duplicateSimilarityThresholdPercent: z.coerce.number().int().min(1).max(100),
    suppressedRecipients: z.string(),
    allowlistEnabled: z.boolean(),
    allowedRecipients: z.string(),
    failurePauseEnabled: z.boolean(),
    failurePauseThreshold: z.coerce.number().int().min(1).max(100),
    failurePauseSeconds: z.coerce.number().int().min(1).max(86400),
    auditRetentionDays: z.coerce.number().int().min(1).max(3650),
  })
  .refine((v) => v.typingMinMs <= v.typingMaxMs, { path: ["typingMaxMs"], message: "Maximum must be at least minimum" })
  .refine((v) => !v.mistakesOverride || mistakesBounds(v), mistakesBoundsError)
  .refine((v) => !v.campaignOverride || (!v.warmupStart && !v.warmupCaps) || validWarmup(v.warmupStart, v.warmupCaps), { path: ["warmupCaps"], message: "Enter a valid UTC start and 1–366 nondecreasing whole-number caps (0–100000)." })
  .refine((v) => !v.campaignOverride || !v.campaignAllowed || (v.automationEnabled && v.outreachEnabled && validWarmup(v.warmupStart, v.warmupCaps)), { path: ["warmupCaps"], message: "Campaign-enabled numbers require a warm-up and enabled safety tracking." });
type Values = z.infer<typeof schema>;
const defaults: Values = {
  name: "",
  localReadTtlSeconds: 300,
  localReadTtlOverrides: "{}",
  ...readMistakesFields(),
  mistakesOverride: false,
  automationEnabled: false,
  typingEnabled: true,
  typingMinMs: 500,
  typingMaxMs: 5000,
  typingCharactersPerSecond: 18,
  typingJitterPercent: 10,
  typingPresence: "composing",
  typingApplyToMediaCaptions: true,
  instancePerMinute: 60,
  instancePerHour: "",
  instancePerDay: 5000,
  recipientPerMinute: 10,
  recipientPerDay: 250,
  minimumIntervalMs: 750,
  campaignOverride: false,
  campaignAllowed: true,
  campaignDailyCap: "",
  optOutPausePercent: "",
  warmupStart: "",
  warmupCaps: "",
  outreachEnabled: true,
  newOrDormantRecipientsPerDay: 50,
  dormantAfterDays: 180,
  quietHoursEnabled: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "08:00",
  quietHoursTimeZone: "UTC",
  duplicateEnabled: true,
  duplicateWindowSeconds: 30,
  duplicateSimilarityThresholdPercent: 100,
  suppressedRecipients: "",
  allowlistEnabled: false,
  allowedRecipients: "",
  failurePauseEnabled: true,
  failurePauseThreshold: 5,
  failurePauseSeconds: 300,
  auditRetentionDays: 90,
};
const lines = (v: string) =>
  v
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);
export function SettingsTemplateForm({
  template,
  busy,
  onCancel,
  onSave,
  lookup,
}: {
  template: SettingsTemplate | null;
  busy: boolean;
  lookup?: TemplateLookup;
  onCancel: () => void;
  onSave: (value: { name: string; settings: TemplateSettings }) => Promise<void>;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language.toLowerCase().split("-")[0];
  const tr = (en: string, he: string, el: string) => language === "he" ? he : language === "el" ? el : en;
  const campaignSafetyNotice = language === "he" ? "שליחת קמפיינים דורשת שהגנת האוטומציה ומגבלת הפניות למספר יהיו פעילות. אם אחת מהן כבויה, המספר לא ייכלל בקמפיין כי לא ניתן לוודא את המכסה." : language === "el" ? "Οι καμπάνιες απαιτούν ενεργή προστασία αυτοματισμού και όριο νέων επαφών για τον αριθμό. Αν ένα από αυτά είναι ανενεργό, ο αριθμός αποκλείεται επειδή δεν μπορεί να ελεγχθεί το όριο." : "Campaigns require both outbound safety and the number’s outreach limit to be enabled. If either is off, the number is excluded because its daily usage cannot be verified.";
  const timeZoneList = useId();
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: defaults });
  useEffect(() => {
    const a = (template?.settings.automationSafety ?? {}) as any;
    form.reset({
      ...defaults,
      name: template?.name ?? "",
      localReadTtlSeconds: template?.settings.localReadTtlSeconds ?? 300,
      localReadTtlOverrides: JSON.stringify(template?.settings.localReadTtlOverrides ?? {}, null, 2),
      ...readMistakesFields(template?.settings.mistakesGenerator),
      mistakesOverride: template?.settings.mistakesGenerator != null,
      automationEnabled: a.enabled ?? false,
      typingEnabled: a.typing?.enabled ?? true,
      typingMinMs: a.typing?.minMs ?? 500,
      typingMaxMs: a.typing?.maxMs ?? 5000,
      typingCharactersPerSecond: a.typing?.charactersPerSecond ?? 18,
      typingJitterPercent: a.typing?.jitterPercent ?? 10,
      typingPresence: a.typing?.presence ?? "composing",
      typingApplyToMediaCaptions: a.typing?.applyToMediaCaptions ?? true,
      instancePerMinute: a.rateLimit?.instancePerMinute ?? 60,
      instancePerHour: a.rateLimit?.instancePerHour?.toString() ?? "",
      instancePerDay: a.rateLimit?.instancePerDay ?? 5000,
      recipientPerMinute: a.rateLimit?.recipientPerMinute ?? 10,
      recipientPerDay: a.rateLimit?.recipientPerDay ?? 250,
      minimumIntervalMs: a.rateLimit?.minimumIntervalMs ?? 750,
      campaignOverride: template?.settings.campaigns != null,
      campaignAllowed: template?.settings.campaigns?.allowed ?? true,
      campaignDailyCap: template?.settings.campaigns?.dailyCap?.toString() ?? "",
      optOutPausePercent: template?.settings.campaigns?.optOutPausePercent?.toString() ?? "",
      warmupStart: template?.settings.campaigns?.warmup?.startedAt ?? "",
      warmupCaps: template?.settings.campaigns?.warmup?.dailyCaps.join(", ") ?? "",
      outreachEnabled: a.outreach?.enabled ?? true,
      newOrDormantRecipientsPerDay: a.outreach?.newOrDormantRecipientsPerDay ?? 50,
      dormantAfterDays: a.outreach?.dormantAfterDays ?? 180,
      quietHoursEnabled: a.quietHours?.enabled ?? false,
      quietHoursStart: a.quietHours?.start ?? "22:00",
      quietHoursEnd: a.quietHours?.end ?? "08:00",
      quietHoursTimeZone: a.quietHours?.timeZone ?? "UTC",
      duplicateEnabled: a.duplicate?.enabled ?? true,
      duplicateWindowSeconds: a.duplicate?.windowSeconds ?? 30,
      duplicateSimilarityThresholdPercent: a.duplicate?.similarityThresholdPercent ?? 100,
      suppressedRecipients: (a.suppression?.recipients ?? []).join("\n"),
      allowlistEnabled: a.suppression?.allowlistEnabled ?? false,
      allowedRecipients: (a.suppression?.allowedRecipients ?? []).join("\n"),
      failurePauseEnabled: a.failurePause?.enabled ?? true,
      failurePauseThreshold: a.failurePause?.threshold ?? 5,
      failurePauseSeconds: a.failurePause?.pauseSeconds ?? 300,
      auditRetentionDays: a.audit?.retentionDays ?? 90,
    });
  }, [form, template]);
  const submit = (v: Values) =>
    onSave({
      name: v.name,
      settings: {
        ...(v.campaignOverride ? { campaigns: {
          allowed: v.campaignAllowed,
          region: template?.settings.campaigns?.region ?? "",
          languages: template?.settings.campaigns?.languages ?? [],
          ...(v.campaignDailyCap !== "" ? { dailyCap: Number(v.campaignDailyCap) } : {}),
          ...(v.optOutPausePercent !== "" ? { optOutPausePercent: Number(v.optOutPausePercent) } : {}),
          ...(v.warmupStart && v.warmupCaps ? { warmup: { startedAt: v.warmupStart, dailyCaps: v.warmupCaps.split(",").map(x => Number(x.trim())) } } : {}),
        } } : {}),
        localReadTtlSeconds: v.localReadTtlSeconds,
        localReadTtlOverrides: JSON.parse(v.localReadTtlOverrides || "{}"),
        ...(v.mistakesOverride ? { mistakesGenerator: serializeMistakesFields(v) } : {}),
        automationSafety: {
          enabled: v.automationEnabled,
          typing: {
            enabled: v.typingEnabled,
            minMs: v.typingMinMs,
            maxMs: v.typingMaxMs,
            charactersPerSecond: v.typingCharactersPerSecond,
            jitterPercent: v.typingJitterPercent,
            presence: v.typingPresence,
            applyToMediaCaptions: v.typingApplyToMediaCaptions,
          },
          rateLimit: {
            instancePerMinute: v.instancePerMinute,
            ...(v.instancePerHour !== "" ? { instancePerHour: Number(v.instancePerHour) } : {}),
            instancePerDay: v.instancePerDay,
            recipientPerMinute: v.recipientPerMinute,
            recipientPerDay: v.recipientPerDay,
            minimumIntervalMs: v.minimumIntervalMs,
            maxConcurrentSends: 1,
          },
          outreach: { enabled: v.outreachEnabled, newOrDormantRecipientsPerDay: v.newOrDormantRecipientsPerDay, dormantAfterDays: v.dormantAfterDays },
          quietHours: { enabled: v.quietHoursEnabled, start: v.quietHoursStart, end: v.quietHoursEnd, timeZone: v.quietHoursTimeZone },
          duplicate: { enabled: v.duplicateEnabled, windowSeconds: v.duplicateWindowSeconds, similarityThresholdPercent: v.duplicateSimilarityThresholdPercent },
          suppression: { recipients: lines(v.suppressedRecipients), allowlistEnabled: v.allowlistEnabled, allowedRecipients: lines(v.allowedRecipients) },
          failurePause: { enabled: v.failurePauseEnabled, threshold: v.failurePauseThreshold, pauseSeconds: v.failurePauseSeconds },
          audit: { retentionDays: v.auditRetentionDays },
        },
      },
    });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)} className="space-y-5">
        <FormInput name="name" label="Template name">
          <Input placeholder="Careful outreach" />
        </FormInput>
        {lookup && <div className="space-y-2">
          <label htmlFor="template-lookup-instance" className="text-sm font-medium">Find recipients and cache methods in an instance</label>
          <select id="template-lookup-instance" className="h-10 w-full rounded-md border bg-background px-3" value={lookup.instanceId} onChange={event => lookup.onInstanceChange(event.target.value)}>
            <option value="">Choose instance</option>
            {lookup.instances.map(instance => <option key={instance.id} value={instance.id}>{instance.name}</option>)}
          </select>
          <p className="text-xs text-muted-foreground">The instance is only a lookup source. This shared template stores the exact recipient IDs.</p>
        </div>}
        <section className="space-y-4 rounded-md border p-4">
          <div>
            <h4 className="font-medium">Local data cache</h4>
            <p className="text-sm text-muted-foreground">Control how long PostgreSQL snapshots can be reused before checking WhatsApp.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <FormInput name="localReadTtlSeconds" label="Default TTL (seconds)">
              <Input type="number" min={0} max={2592000} />
            </FormInput>
            <CacheOverridesField value={form.watch("localReadTtlOverrides")} onChange={value => form.setValue("localReadTtlOverrides", value, { shouldDirty: true, shouldValidate: true })} methods={lookup?.methods ?? []} />
            <details className="md:col-span-2 text-sm"><summary className="cursor-pointer text-muted-foreground">Advanced: edit cache rules as JSON</summary>
              <FormInput name="localReadTtlOverrides" label="Method TTL overrides (JSON)">
                <Textarea rows={3} placeholder={'{"groupMetadata": 3600}'} />
              </FormInput>
            </details>
          </div>
        </section>
        <section className="space-y-4 rounded-md border p-4">
          <h4 className="font-medium">Mistakes generator</h4>
          <FormSwitch name="mistakesOverride" label="Use template-specific settings" helper="When off, the instance setting applies." />
          {form.watch("mistakesOverride") && <MistakesGeneratorFields />}
        </section>
        <section className="space-y-5 rounded-md border p-4">
          <div>
            <h4 className="font-medium">Automation safety &amp; pacing</h4>
            <p className="text-sm text-muted-foreground">Shared controls for automated API, n8n, and chatbot sends.</p>
          </div>
          <FormSwitch name="automationEnabled" label="Enable outbound safety policy" />
          <p className="text-sm text-muted-foreground" role="note">{campaignSafetyNotice}</p>
          <div className="rounded-md border bg-muted/30 p-3 text-sm" aria-label={tr("Current template waits", "ההמתנות הנוכחיות בתבנית", "Τρέχουσες αναμονές προτύπου")}>
            <p className="font-medium">{tr("Current template waits", "ההמתנות הנוכחיות בתבנית", "Τρέχουσες αναμονές προτύπου")}</p>
            {!form.watch("automationEnabled") ? <p>{tr("Outbound safety is off, so the template's typing and recipient-gap values are currently ignored.", "הגנת השליחה כבויה, ולכן זמני ההקלדה וההמתנה לנמען שבתבנית אינם פעילים כעת.", "Η ασφάλεια αποστολής είναι ανενεργή, οπότε οι χρόνοι πληκτρολόγησης και αναμονής παραλήπτη του προτύπου αγνοούνται.")}</p> : <>
              <p>{form.watch("typingEnabled") ? tr(`Typing: ${form.watch("typingMinMs")}–${form.watch("typingMaxMs")} ms, depending on message length and variation.`, `הקלדה: ${form.watch("typingMinMs")}–${form.watch("typingMaxMs")} אלפיות שנייה, בהתאם לאורך ההודעה ולשונות.`, `Πληκτρολόγηση: ${form.watch("typingMinMs")}–${form.watch("typingMaxMs")} ms, ανάλογα με το μήκος και τη διακύμανση.`) : tr("Typing wait: off.", "המתנת הקלדה: כבויה.", "Αναμονή πληκτρολόγησης: ανενεργή.")}</p>
              <p>{tr(`Minimum gap for the same recipient: ${form.watch("minimumIntervalMs")} ms.`, `המתנה מזערית לאותו נמען: ${form.watch("minimumIntervalMs")} אלפיות שנייה.`, `Ελάχιστο διάστημα για τον ίδιο παραλήπτη: ${form.watch("minimumIntervalMs")} ms.`)}</p>
            </>}
            <p className="text-muted-foreground">{tr("Number-level restrictions and message-specific delays may be stricter. This is a template preview, not a live dispatch check.", "מגבלות המספר והשהיות של הודעה מסוימת עשויות להיות מחמירות יותר. זו תצוגת תבנית ולא בדיקת שליחה חיה.", "Οι περιορισμοί αριθμού και οι καθυστερήσεις μηνύματος μπορεί να είναι αυστηρότεροι. Αυτή είναι προεπισκόπηση προτύπου, όχι έλεγχος ζωντανής αποστολής.")}</p>
          </div>
          <Group title="Typing indicator duration">
            <FormSwitch name="typingEnabled" label="Show typing status before sending" />
            <FormSwitch name="typingApplyToMediaCaptions" label="Calculate typing duration for photo and video captions too" />
            <Grid>
              <Num name="typingMinMs" label="Shortest typing indicator (ms)" helper="The indicator stays visible for at least this long when enabled." />
              <Num name="typingMaxMs" label="Longest typing indicator (ms)" helper="The indicator is limited to 40 seconds, including when a longer delay is supplied." />
              <Num name="typingCharactersPerSecond" label="Typing speed (characters per second)" helper="Used with message length to calculate typing duration. Lower values mean longer waits." />
              <Num name="typingJitterPercent" label="Random variation in typing time (%)" helper="For example, 20% varies a calculated 10-second wait between 8 and 12 seconds, before applying the minimum and maximum. This changes duration, not typing speed." />
              <FormSelect
                name="typingPresence"
                label="Status shown to the recipient"
                options={[
                  { value: "composing", label: "Typing…" },
                  { value: "recording", label: "Recording…" },
                ]}
              />
            </Grid>
          </Group>
          <Group title="Sending limits">
            <Grid>
              <Num name="instancePerMinute" label="Maximum messages per minute (whole instance)" helper="Counts messages to all recipients together." />
              <FormInput name="instancePerHour" label={tr("Maximum messages per hour (whole instance, optional)", "מספר הודעות מרבי בשעה (לכל המספר, רשות)", "Μέγιστα μηνύματα ανά ώρα (όλος ο αριθμός, προαιρετικό)")}><Input type="number" min={1} max={1000000} step={1} placeholder="No additional hourly limit" /></FormInput>
              <p className="text-sm text-muted-foreground">{tr("Counts all sent messages, including campaigns, in a rolling hour. Pending and delivery-unknown sends also occupy capacity until resolved or their audit record is removed. Existing per-minute and daily limits continue to apply.", "סופר את כל ההודעות שנשלחו, כולל קמפיינים, בשעה מתגלגלת. גם שליחות ממתינות או שתוצאתן אינה ידועה תופסות מקום עד לבירור או למחיקת רישום המעקב. המגבלות הקיימות לדקה וליום ממשיכות לחול.", "Μετρά όλα τα μηνύματα που στάλθηκαν, και καμπάνιες, σε κυλιόμενη ώρα. Εκκρεμείς ή αβέβαιες αποστολές δεσμεύουν επίσης χωρητικότητα μέχρι να επιλυθούν ή να διαγραφεί η εγγραφή ελέγχου. Τα όρια ανά λεπτό και ημέρα εξακολουθούν να ισχύουν.")}</p>
              <Num name="instancePerDay" label="Maximum messages per 24 hours (whole instance)" helper="Counts messages to all recipients together in a rolling 24-hour window." />
              <Num name="recipientPerMinute" label="Maximum messages per minute to one recipient" helper="Counts messages to each recipient separately." />
              <Num name="recipientPerDay" label="Maximum messages per 24 hours to one recipient" helper="Counts messages to each recipient separately in a rolling 24-hour window." />
              <Num name="minimumIntervalMs" label="Minimum time between messages to the same recipient (ms)" helper="This gap applies only to repeated messages to the same recipient, not different recipients." />
              <p className="text-sm text-muted-foreground">The server allows one send at a time per instance. The instance-wide gap is configured on the server, not in this template.</p>
            </Grid>
          </Group>
          <Group title={tr("Campaign number protections", "הגנות קמפיין למספר", "Προστασία αριθμού για καμπάνιες")}>
            <p className="text-sm text-muted-foreground">{tr("Optional limits for campaigns using this number. Daily limits count distinct new or inactive contacts in a rolling 24-hour window. The strictest number, outreach and campaign limit applies.", "מגבלות אופציונליות לקמפיינים המשתמשים במספר זה. המגבלה היומית סופרת אנשי קשר חדשים או לא פעילים בחלון מתגלגל של 24 שעות. המגבלה המחמירה ביותר חלה.", "Προαιρετικά όρια για καμπάνιες που χρησιμοποιούν τον αριθμό. Το ημερήσιο όριο μετρά διαφορετικές νέες ή ανενεργές επαφές σε κυλιόμενο 24ωρο. Ισχύει το αυστηρότερο όριο.")}</p>
            <FormSwitch name="campaignOverride" label={tr("Configure campaign number policy", "הגדרת מדיניות קמפיין למספר", "Ρύθμιση πολιτικής καμπανιών για τον αριθμό")} />
            {form.watch("campaignOverride") && <>
              <FormSwitch name="campaignAllowed" label={tr("Allow campaigns to use this number", "אפשר שימוש במספר בקמפיינים", "Να επιτρέπεται η χρήση του αριθμού σε καμπάνιες")} />
              <Grid>
                <FormInput name="campaignDailyCap" label={tr("Number cold-opening cap (optional)", "מכסת פניות חדשות למספר (רשות)", "Όριο νέων επαφών αριθμού (προαιρετικό)")}><Input type="number" min={0} step={1} placeholder="No additional cap" /></FormInput>
                <FormInput name="optOutPausePercent" label={tr("Pause number at opt-out percentage", "השהיית המספר באחוז הסרות", "Παύση αριθμού στο ποσοστό εξαιρέσεων")}><Input type="number" min="0.01" max="100" step="any" /></FormInput>
                <FormInput name="warmupStart" label={tr("Warm-up start (UTC)", "תחילת חימום (UTC)", "Έναρξη προθέρμανσης (UTC)")}><Input placeholder="2027-01-01T00:00:00Z" /></FormInput>
                <FormInput name="warmupCaps" label={tr("Warm-up daily caps", "מכסות חימום יומיות", "Ημερήσια όρια προθέρμανσης")}><Input placeholder="10, 20, 30" /></FormInput>
              </Grid>
              <p className="text-sm text-muted-foreground">{tr("When unset, an attributed opt-out holds sending until a threshold is set. Campaigns can only lower this threshold. A paused number stays paused until reviewed.", "ללא סף, בקשת הסרה משויכת תשהה שליחה עד להגדרת סף. קמפיין יכול רק להחמיר את הסף. מספר שהושהה נשאר מושהה עד לבדיקה.", "Χωρίς όριο, μια συσχετισμένη εξαίρεση αναστέλλει την αποστολή μέχρι να οριστεί όριο. Η καμπάνια μπορεί μόνο να το μειώσει. Ο αριθμός παραμένει σε παύση μέχρι να ελεγχθεί.")}</p>
              <p className="text-sm text-muted-foreground">{tr("Campaign-enabled numbers require a warm-up and enabled safety tracking. Enter one cap per consecutive 24-hour period, in nondecreasing order. After the last period, existing hard limits still apply.", "מספר שמורשה לקמפיינים חייב תבנית חימום ומעקב בטיחות פעיל. הזינו מכסה לכל פרק רצוף של 24 שעות בסדר שאינו יורד. לאחר החימום המגבלות הקיימות ממשיכות לחול.", "Οι αριθμοί καμπάνιας απαιτούν προθέρμανση και ενεργή παρακολούθηση ασφάλειας. Εισάγετε ένα όριο ανά διαδοχικό 24ωρο σε μη φθίνουσα σειρά.")}</p>
            </>}
          </Group>
          <Group title="Limits for new or inactive contacts">
            <FormSwitch name="outreachEnabled" label="Limit messages to new or inactive contacts" />
            <Grid>
              <Num name="newOrDormantRecipientsPerDay" label="Maximum new or inactive recipients per 24 hours" helper="Limits distinct new or inactive direct contacts in a rolling 24-hour window." />
              <Num name="dormantAfterDays" label="Days without an incoming message before a contact is inactive" helper="Measured from the most recent incoming message." />
            </Grid>
          </Group>
          <Group title="Quiet hours and suppression">
            <FormSwitch name="quietHoursEnabled" label="Enable quiet hours" />
            <Grid>
              <FormInput name="quietHoursStart" label="Start">
                <Input type="time" />
              </FormInput>
              <FormInput name="quietHoursEnd" label="End">
                <Input type="time" />
              </FormInput>
              <FormInput name="quietHoursTimeZone" label="IANA time zone">
                <Input list={timeZoneList} placeholder="Search city or IANA time zone" />
              </FormInput>
              <datalist id={timeZoneList}>
                {templateTimeZones(form.watch("quietHoursTimeZone")).map(zone => <option key={zone} value={zone} />)}
              </datalist>
            </Grid>
            <RecipientListField key={"blocked:" + (lookup?.instanceId ?? "")} label="Blocked recipients" value={form.watch("suppressedRecipients")} onChange={value => form.setValue("suppressedRecipients", value, { shouldDirty: true })} lookup={lookup} />
            <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Advanced: edit blocked recipient IDs</summary><FormInput name="suppressedRecipients" label="Suppressed recipient JIDs"><Textarea rows={3} /></FormInput></details>
            <FormSwitch name="allowlistEnabled" label="Require an allowed recipient" />
            <RecipientListField key={"allowed:" + (lookup?.instanceId ?? "")} label="Allowed recipients" value={form.watch("allowedRecipients")} onChange={value => form.setValue("allowedRecipients", value, { shouldDirty: true })} lookup={lookup} />
            <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Advanced: edit allowed recipient IDs</summary><FormInput name="allowedRecipients" label="Allowed recipient JIDs"><Textarea rows={3} /></FormInput></details>
          </Group>
          <Group title="Duplicate and failure protection">
            <FormSwitch name="duplicateEnabled" label="Block duplicate or similar text" />
            <FormSwitch name="failurePauseEnabled" label="Pause after consecutive failures" />
            <Grid>
              <Num name="duplicateWindowSeconds" label="Check for duplicate messages sent in the last (seconds)" helper="Only recent messages to the same recipient are checked." />
              <Num name="duplicateSimilarityThresholdPercent" label="Text similarity required to block a repeat (%)" helper="100% blocks exact repeats; lower values can also block similar text." />
              <Num name="failurePauseThreshold" label="Consecutive failed sends before pausing" helper="A successful send breaks the consecutive-failure sequence." />
              <Num name="failurePauseSeconds" label="How long to pause after repeated failures (seconds)" helper="The time to wait before resuming after the configured failure limit." />
              <Num name="auditRetentionDays" label="Keep sending history for (days)" helper="Older sending audit records are removed during cleanup." />
            </Grid>
          </Group>
        </section>
        <div className="flex flex-wrap justify-end gap-2 border-t bg-background py-4">
          <Button type="button" variant="outline" className="min-h-11" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" className="min-h-11" disabled={busy}>
            {busy ? "Saving…" : "Save template"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-md border p-4">
      <h5 className="font-medium">{title}</h5>
      {children}
    </div>
  );
}
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{children}</div>;
}
function Num({ name, label, helper }: { name: string; label: string; helper?: string }) {
  return (
    <FormInput name={name} label={label} help={helper}>
      <Input type="number" />
    </FormInput>
  );
}
