import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@evoapi/design-system/button";
import { Form, FormInput, FormSelect, FormSwitch } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { UtcDateTimeInput } from "@/components/ui/utc-date-time-input";
import { Textarea } from "@/components/ui/textarea";
import { SettingsTemplate, TemplateSettings } from "@/lib/queries/settingsTemplates";

import { isTemplateTimeZone, templateTimeZones } from "@/lib/template-targets";
import { TemplateLookup, CacheOverridesField, RecipientListField } from "./TemplateLookupFields";
import { MistakesGeneratorFields } from "@/components/settings/MistakesGeneratorFields";
import { numberThresholdHelp, parseOptOutPercent, storedOptOutPercent, thresholdPlaceholder, thresholdValidation } from "@/lib/opt-out-threshold";
import { mistakesFields, mistakesBounds, mistakesBoundsError, readMistakesFields, serializeMistakesFields } from "@/lib/mistakes-settings";

const validWarmup = (start: string, caps: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(start)) return false;
  const time = Date.parse(start);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== (start.length === 20 ? start.replace("Z", ".000Z") : start)) return false;
  const values = caps.split(",").map(x => x.trim());
  return values.length > 0 && values.length <= 366 && values.every((v, i) => /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) <= 100000 && (i === 0 || Number(v) >= Number(values[i - 1])));
};

const validCacheOverrides = (value: string) => {
  try {
    const rules = JSON.parse(value || "{}");
    return rules && typeof rules === "object" && !Array.isArray(rules) && Object.values(rules).every(n => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 2592000);
  } catch {
    return false;
  }
};

type Translate = (en: string, he: string, el: string) => string;
const translation = (language: string): Translate => (en, he, el) => language === "he" ? he : language === "el" ? el : en;
const makeSchema = (tr: Translate, existingTimeZone?: string) => z
  .object({
    name: z.string().trim().min(1).max(255),
    localReadTtlSeconds: z.string().refine(v => v === "" || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) <= 2592000), tr("Enter a whole number between 0 and 2592000, or leave blank for the instance default", "יש להזין מספר שלם בין 0 ל־2,592,000 או להשאיר ריק לברירת המחדל של המספר", "Εισαγάγετε ακέραιο από 0 έως 2.592.000 ή αφήστε κενό για την προεπιλογή αριθμού")),
    useInstanceCacheOverrides: z.boolean(),
    localReadTtlOverrides: z.string(),
    ...mistakesFields,
    mistakesOverride: z.boolean(),
    typingMinMs: z.coerce.number().int().min(0).max(40000),
    typingMaxMs: z.coerce.number().int().min(0).max(40000),
    typingCharactersPerSecond: z.coerce.number().min(1).max(100),
    typingJitterPercent: z.coerce.number().int().min(0).max(25),
    typingPresence: z.enum(["composing", "recording"]),
    typingApplyToMediaCaptions: z.boolean(),
    instancePerMinute: z.coerce.number().int().min(1).max(10000),
    instancePerHour: z.string().refine(v => v === "" || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 1000000), tr("Enter a whole number between 1 and 1000000", "יש להזין מספר שלם בין 1 ל־1,000,000", "Εισαγάγετε ακέραιο από 1 έως 1.000.000")),
    instancePerDay: z.coerce.number().int().min(1).max(1000000),
    recipientPerMinute: z.coerce.number().int().min(1).max(1000),
    recipientPerDay: z.coerce.number().int().min(1).max(100000),
    minimumIntervalMs: z.coerce.number().int().min(0).max(600000),
    campaignOverride: z.boolean(),
    campaignAllowed: z.boolean(),
    campaignRegion: z.string(),
    campaignLanguages: z.string(),
    campaignDailyCap: z.string().refine(v => v === "" || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v))), tr("Enter a nonnegative whole number", "יש להזין מספר שלם לא שלילי", "Εισαγάγετε μη αρνητικό ακέραιο")),
    optOutPausePercent: z.string(),
    warmupStart: z.string(),
    warmupCaps: z.string(),
    outreachEnabled: z.boolean(),
    newOrDormantRecipientsPerDay: z.coerce.number().int().min(1).max(100000),
    dormantAfterDays: z.coerce.number().int().min(1).max(3650),
    quietHoursEnabled: z.boolean(),
    quietHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    quietHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    quietHoursTimeZone: z.string().min(1).max(100).refine(zone => zone === existingTimeZone || isTemplateTimeZone(zone), tr("Choose a valid IANA time zone", "בחרו אזור זמן תקין לפי IANA", "Επιλέξτε έγκυρη ζώνη ώρας IANA")),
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
  .refine(v => v.useInstanceCacheOverrides || validCacheOverrides(v.localReadTtlOverrides), { path: ["localReadTtlOverrides"], message: tr("Enter a JSON object with TTL seconds", "יש להזין אובייקט JSON עם זמני שמירה בשניות", "Εισαγάγετε αντικείμενο JSON με χρόνους cache σε δευτερόλεπτα") })
  .refine((v) => v.typingMinMs <= v.typingMaxMs, { path: ["typingMaxMs"], message: tr("Maximum must be at least minimum", "הערך המרבי חייב להיות לפחות הערך המזערי", "Το μέγιστο πρέπει να είναι τουλάχιστον ίσο με το ελάχιστο") })
  .refine((v) => !v.mistakesOverride || mistakesBounds(v), mistakesBoundsError)
  .refine((v) => !v.campaignOverride || parseOptOutPercent(v.optOutPausePercent).valid, { path: ["optOutPausePercent"], message: thresholdValidation(tr) })
  .refine((v) => !v.campaignOverride || (!v.warmupStart && !v.warmupCaps) || validWarmup(v.warmupStart, v.warmupCaps), { path: ["warmupCaps"], message: tr("Enter a valid UTC start and 1–366 nondecreasing whole-number caps (0–100000).", "הזינו מועד התחלה תקין ב־UTC ו־1–366 מכסות שלמות שאינן יורדות (0–100000).", "Εισαγάγετε έγκυρη έναρξη UTC και 1–366 μη φθίνοντα ακέραια όρια (0–100000).") })
  .refine((v) => !v.campaignOverride || !v.campaignAllowed || (v.outreachEnabled && validWarmup(v.warmupStart, v.warmupCaps)), { path: ["warmupCaps"], message: tr("Campaign-enabled numbers require a warm-up and enabled safety tracking.", "מספרים שמורשים לקמפיינים דורשים חימום ומעקב בטיחות פעיל.", "Οι αριθμοί καμπάνιας απαιτούν προθέρμανση και ενεργή παρακολούθηση ασφάλειας.") });
type Values = z.infer<ReturnType<typeof makeSchema>>;
const defaults: Values = {
  name: "",
  localReadTtlSeconds: "300",
  useInstanceCacheOverrides: false,
  localReadTtlOverrides: "{}",
  ...readMistakesFields(),
  mistakesOverride: false,
  typingMinMs: 0,
  typingMaxMs: 0,
  typingCharactersPerSecond: 18,
  typingJitterPercent: 10,
  typingPresence: "composing",
  typingApplyToMediaCaptions: true,
  instancePerMinute: 60,
  instancePerHour: "",
  instancePerDay: 5000,
  recipientPerMinute: 10,
  recipientPerDay: 250,
  minimumIntervalMs: 0,
  campaignOverride: false,
  campaignAllowed: true,
  campaignRegion: "",
  campaignLanguages: "",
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
const readValues = (template: SettingsTemplate | null): Values => {
  const a = (template?.settings.automationSafety ?? {}) as any;
  return {
    ...defaults,
    name: template?.name ?? "",
    localReadTtlSeconds: template ? template.settings.localReadTtlSeconds?.toString() ?? "" : defaults.localReadTtlSeconds,
    useInstanceCacheOverrides: template ? template.settings.localReadTtlOverrides == null : defaults.useInstanceCacheOverrides,
    localReadTtlOverrides: JSON.stringify(template?.settings.localReadTtlOverrides ?? {}, null, 2),
    ...readMistakesFields(template?.settings.mistakesGenerator),
    mistakesOverride: template?.settings.mistakesGenerator != null,
    typingMinMs: a.typing?.minMs ?? 0,
    typingMaxMs: Math.max(a.typing?.minMs ?? 0, a.typing?.maxMs ?? 0),
    typingCharactersPerSecond: a.typing?.charactersPerSecond ?? 18,
    typingJitterPercent: a.typing?.jitterPercent ?? 10,
    typingPresence: a.typing?.presence ?? "composing",
    typingApplyToMediaCaptions: a.typing?.applyToMediaCaptions ?? true,
    instancePerMinute: a.rateLimit?.instancePerMinute ?? 60,
    instancePerHour: a.rateLimit?.instancePerHour?.toString() ?? "",
    instancePerDay: a.rateLimit?.instancePerDay ?? 5000,
    recipientPerMinute: a.rateLimit?.recipientPerMinute ?? 10,
    recipientPerDay: a.rateLimit?.recipientPerDay ?? 250,
    minimumIntervalMs: a.rateLimit?.minimumIntervalMs ?? 0,
    campaignOverride: template?.settings.campaigns != null,
    campaignAllowed: template?.settings.campaigns?.allowed ?? true,
    campaignRegion: template?.settings.campaigns?.region ?? "",
    campaignLanguages: template?.settings.campaigns?.languages?.join("\n") ?? "",
    campaignDailyCap: template?.settings.campaigns?.dailyCap?.toString() ?? "",
    optOutPausePercent: storedOptOutPercent(template?.settings.campaigns),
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
  };
};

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
  onSave: (value: { name: string; settings: TemplateSettings; settingsChanged: boolean }) => Promise<void>;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language.toLowerCase().split("-")[0];
  const tr = translation(language);
  const initialValues = useMemo(() => readValues(template), [template]);
  const schema = useMemo(() => makeSchema(translation(language), template ? initialValues.quietHoursTimeZone : undefined), [language, template, initialValues.quietHoursTimeZone]);
  const campaignSafetyNotice = language === "he" ? "שליחת קמפיינים דורשת מגבלת פניות פעילה ותוכנית חימום תקינה למספר." : language === "el" ? "Οι καμπάνιες απαιτούν ενεργό όριο νέων επαφών και έγκυρο πρόγραμμα προθέρμανσης για τον αριθμό." : "Campaigns require the number’s outreach limit and a valid warm-up.";
  const timeZoneList = useId();
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: defaults });
  useEffect(() => {
    form.reset(initialValues);
  }, [form, initialValues]);
  const typingMin = Number(form.watch("typingMinMs") ?? 0);
  const typingMax = Number(form.watch("typingMaxMs") ?? 0);
  const sameRecipientGap = Number(form.watch("minimumIntervalMs") ?? 0);
  const validWaitPreview = [typingMin, typingMax].every(value => Number.isInteger(value) && value >= 0 && value <= 40000) && typingMin <= typingMax;
  const submit = (v: Values) => {
    const changed = (...fields: (keyof Values)[]) => fields.some(field => v[field] !== initialValues[field]);
    const settings: TemplateSettings = { ...template?.settings };
    const previousCampaign = template?.settings.campaigns;
    const campaignChanged = !template || changed("campaignOverride") || (v.campaignOverride && changed("campaignAllowed", "campaignRegion", "campaignLanguages", "campaignDailyCap", "optOutPausePercent", "warmupStart", "warmupCaps"));
    if (campaignChanged) {
      if (v.campaignOverride) {
        const campaigns = {
          ...previousCampaign,
          allowed: v.campaignAllowed,
          region: previousCampaign && !changed("campaignRegion") ? previousCampaign.region : v.campaignRegion.trim(),
          languages: previousCampaign && !changed("campaignLanguages") ? previousCampaign.languages : v.campaignLanguages.split(/\r\n|[\n\r]/).map(code => code.trim()).filter(Boolean),
        };
        if (v.campaignDailyCap === "") delete campaigns.dailyCap;
        else campaigns.dailyCap = Number(v.campaignDailyCap);
        const parsedThreshold=parseOptOutPercent(v.optOutPausePercent);
        // The resolver already blocks malformed input; keep this guard at
        // serialization too so it can never turn invalid into inherited.
        if(!parsedThreshold.valid)return;
        if(parsedThreshold.value===undefined)delete campaigns.optOutPausePercent;
        else campaigns.optOutPausePercent=parsedThreshold.value;
        if (!v.warmupStart || !v.warmupCaps) delete campaigns.warmup;
        else if (!previousCampaign?.warmup || changed("warmupStart", "warmupCaps")) campaigns.warmup = { startedAt: v.warmupStart, dailyCaps: v.warmupCaps.split(",").map(x => Number(x.trim())) };
        settings.campaigns = campaigns;
      } else {
        delete settings.campaigns;
      }
    }
    const ttlChanged = !template || changed("localReadTtlSeconds");
    const cacheChanged = !template || changed("useInstanceCacheOverrides") || (!v.useInstanceCacheOverrides && changed("localReadTtlOverrides"));
    if (ttlChanged) settings.localReadTtlSeconds = v.localReadTtlSeconds === "" ? null : Number(v.localReadTtlSeconds);
    if (cacheChanged) settings.localReadTtlOverrides = v.useInstanceCacheOverrides ? null : JSON.parse(v.localReadTtlOverrides || "{}");
    const mistakesChanged = !template || changed("mistakesOverride") || (v.mistakesOverride && changed("mistakesEnabled", "mistakesMinLetters", "mistakesMaxLetters", "mistakesProbability"));
    if (mistakesChanged) {
      if (v.mistakesOverride) settings.mistakesGenerator = serializeMistakesFields(v, template?.settings.mistakesGenerator);
      else delete settings.mistakesGenerator;
    }
    // Existing legacy payloads are normalized just as before. Current API reads are
    // already normalized; for ordinary edits preserve untouched policy sections.
    const previousSafety = template?.settings.automationSafety;
    const legacySafety = previousSafety != null && Object.prototype.hasOwnProperty.call(previousSafety, "enabled");
    const safety = {
      typing: {
        enabled: v.typingMinMs > 0 || v.typingMaxMs > 0,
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
    };
    const safetyFields: Record<keyof typeof safety, (keyof Values)[]> = {
      typing: ["typingMinMs", "typingMaxMs", "typingCharactersPerSecond", "typingJitterPercent", "typingPresence", "typingApplyToMediaCaptions"],
      rateLimit: ["instancePerMinute", "instancePerHour", "instancePerDay", "recipientPerMinute", "recipientPerDay", "minimumIntervalMs"],
      outreach: ["outreachEnabled", "newOrDormantRecipientsPerDay", "dormantAfterDays"],
      quietHours: ["quietHoursEnabled", "quietHoursStart", "quietHoursEnd", "quietHoursTimeZone"],
      duplicate: ["duplicateEnabled", "duplicateWindowSeconds", "duplicateSimilarityThresholdPercent"],
      suppression: ["suppressedRecipients", "allowlistEnabled", "allowedRecipients"],
      failurePause: ["failurePauseEnabled", "failurePauseThreshold", "failurePauseSeconds"],
      audit: ["auditRetentionDays"],
    };
    const changedSafetyGroups = (Object.keys(safetyFields) as (keyof typeof safety)[]).filter(group => changed(...safetyFields[group]));
    const normalizeLegacy = legacySafety && (!changed("name") || campaignChanged || ttlChanged || cacheChanged || mistakesChanged || changedSafetyGroups.length > 0);
    const safetyChanged = !template || normalizeLegacy || changedSafetyGroups.length > 0;
    if (safetyChanged) {
      if (previousSafety == null || normalizeLegacy) {
        settings.automationSafety = safety;
      } else {
        // Keep exact inherited/unknown data in untouched groups. Only replace
        // edited groups; the API still normalizes and enforces hard limits.
        const nextSafety = { ...previousSafety };
        for (const group of changedSafetyGroups) nextSafety[group] = safety[group];
        // An allowlist switch or another list edit must not rewrite unchanged
        // recipient IDs that were supplied by the API.
        if (changedSafetyGroups.includes("suppression")) {
          const previous = previousSafety.suppression as { recipients?: string[]; allowedRecipients?: string[] } | undefined;
          nextSafety.suppression = {
            ...safety.suppression,
            ...(!changed("suppressedRecipients") && previous?.recipients !== undefined ? { recipients: previous.recipients } : {}),
            ...(!changed("allowedRecipients") && previous?.allowedRecipients !== undefined ? { allowedRecipients: previous.allowedRecipients } : {}),
          };
        }
        settings.automationSafety = nextSafety;
      }
    }
    return onSave({ name: v.name, settings, settingsChanged: campaignChanged || ttlChanged || cacheChanged || mistakesChanged || safetyChanged });
  };
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)} className="space-y-5 [&_button:not([data-slot=switch])]:min-h-11 [&_input:not([type=checkbox])]:min-h-11 [&_select]:min-h-11 [&_[role=switch]]:relative [&_[role=switch]]:after:absolute [&_[role=switch]]:after:inset-[-13px_-7px]">
        <FormInput name="name" label={tr("Template name", "שם התבנית", "Όνομα προτύπου")}>
          <Input placeholder={tr("Careful outreach", "פנייה זהירה", "Προσεκτική επικοινωνία")} />
        </FormInput>
        {lookup && <div className="space-y-2">
          <label htmlFor="template-lookup-instance" className="text-sm font-medium">{tr("Find recipients and cache methods in an instance", "חיפוש נמענים ופעולות מטמון במספר", "Εύρεση παραληπτών και λειτουργιών cache σε αριθμό")}</label>
          <select id="template-lookup-instance" className="h-10 w-full rounded-md border bg-background px-3" value={lookup.instanceId} onChange={event => lookup.onInstanceChange(event.target.value)}>
            <option value="">{tr("Choose instance", "בחירת מספר", "Επιλέξτε αριθμό")}</option>
            {lookup.instances.map(instance => <option key={instance.id} value={instance.id}>{instance.name}</option>)}
          </select>
          <p className="text-xs text-muted-foreground">{tr("The instance is only a lookup source. This shared template stores the exact recipient IDs.", "המספר משמש לחיפוש בלבד. התבנית המשותפת שומרת את מזהי הנמענים המדויקים.", "Ο αριθμός χρησιμοποιείται μόνο για αναζήτηση. Το κοινό πρότυπο αποθηκεύει τα ακριβή αναγνωριστικά παραληπτών.")}</p>
        </div>}
        <section className="space-y-4 rounded-md border p-4">
          <div>
            <h4 className="font-medium">{tr("Local data cache", "מטמון נתונים מקומי", "Τοπική cache δεδομένων")}</h4>
            <p className="text-sm text-muted-foreground">{tr("Control how long PostgreSQL snapshots can be reused before checking WhatsApp.", "קבעו למשך כמה זמן אפשר להשתמש בנתונים שמורים לפני בדיקה בוואטסאפ.", "Ορίστε πόσο διατηρούνται τα αποθηκευμένα δεδομένα πριν από νέο έλεγχο στο WhatsApp.")}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <FormInput name="localReadTtlSeconds" label={tr("Default TTL (seconds)", "זמן שמירה כברירת מחדל (שניות)", "Προεπιλεγμένη διάρκεια cache (δευτερόλεπτα)")} help={tr("Leave blank to use the instance default.", "השאירו ריק לשימוש בברירת המחדל של המספר.", "Αφήστε κενό για την προεπιλογή αριθμού.")}>
              <Input type="number" min={0} max={2592000} step={1} placeholder={tr("Instance default", "ברירת המחדל של המספר", "Προεπιλογή αριθμού")} />
            </FormInput>
            <FormSwitch name="useInstanceCacheOverrides" label={tr("Use instance cache overrides", "שימוש בכללי המטמון של המספר", "Χρήση κανόνων cache του αριθμού")} helper={tr("When on, the number’s method rules apply. When off, this template’s rules apply, even if the list is empty.", "כשהאפשרות מופעלת, חלים כללי הפעולות של המספר. כשהיא כבויה, חלים כללי התבנית גם אם הרשימה ריקה.", "Όταν είναι ενεργό, ισχύουν οι κανόνες λειτουργιών του αριθμού. Όταν είναι ανενεργό, ισχύουν οι κανόνες προτύπου, ακόμη και αν η λίστα είναι κενή.")} />
            {!form.watch("useInstanceCacheOverrides") && <>
              <CacheOverridesField value={form.watch("localReadTtlOverrides")} onChange={value => form.setValue("localReadTtlOverrides", value, { shouldDirty: true, shouldValidate: true })} methods={lookup?.methods ?? []} />
              <details className="md:col-span-2 text-sm"><summary className="cursor-pointer text-muted-foreground">{tr("Advanced: edit cache rules as JSON", "מתקדם: עריכת כללי מטמון ב־JSON", "Για προχωρημένους: κανόνες cache σε JSON")}</summary>
                <FormInput name="localReadTtlOverrides" label={tr("Method TTL overrides (JSON)", "זמני שמירה לפי פעולה (JSON)", "Διάρκεια cache ανά λειτουργία (JSON)")}>
                  <Textarea rows={3} placeholder={'{"groupMetadata": 3600}'} />
                </FormInput>
              </details>
            </>}
          </div>
        </section>
        <section className="space-y-4 rounded-md border p-4">
          <h4 className="font-medium">{tr("Mistakes generator", "מחולל שגיאות הקלדה", "Γεννήτρια λαθών πληκτρολόγησης")}</h4>
          <FormSwitch name="mistakesOverride" label={tr("Use template-specific settings", "שימוש בהגדרות התבנית", "Χρήση ρυθμίσεων προτύπου")} helper={tr("When off, the instance setting applies.", "כשהאפשרות כבויה, הגדרות המספר חלות.", "Όταν είναι ανενεργό, ισχύουν οι ρυθμίσεις αριθμού.")} />
          {form.watch("mistakesOverride") && <MistakesGeneratorFields settings={template?.settings.mistakesGenerator} />}
        </section>
        <section className="space-y-5 rounded-md border p-4">
          <div>
            <h4 className="font-medium">{tr("Automation safety & pacing", "בטיחות וקצב שליחה", "Ασφάλεια και ρυθμός αποστολής")}</h4>
            <p className="text-sm text-muted-foreground">{tr("Shared controls for automated API, n8n, and chatbot sends.", "הגדרות משותפות לשליחות אוטומטיות מה־API, מ־n8n ומצ׳אטבוטים.", "Κοινές ρυθμίσεις για αυτόματες αποστολές από API, n8n και chatbot.")}</p>
            {template && template.settings.automationSafety == null && <p className="text-sm text-muted-foreground">{tr("This template uses the number’s current safety settings unless you change a safety field here.", "התבנית משתמשת בהגדרות הבטיחות הנוכחיות של המספר, אלא אם תשנו כאן הגדרת בטיחות.", "Το πρότυπο χρησιμοποιεί τις τρέχουσες ρυθμίσεις ασφάλειας του αριθμού, εκτός αν αλλάξετε εδώ κάποια ρύθμιση ασφάλειας.")}</p>}
          </div>
          <p className="text-sm text-muted-foreground" role="note">{campaignSafetyNotice}</p>
          <div className="rounded-md border bg-muted/30 p-3 text-sm" aria-label={tr("Current template waits", "ההמתנות הנוכחיות בתבנית", "Τρέχουσες αναμονές προτύπου")}>
            <p className="font-medium">{tr("Current template waits", "ההמתנות הנוכחיות בתבנית", "Τρέχουσες αναμονές προτύπου")}</p>
            <p>{validWaitPreview ? tr(`Typing: ${typingMin}–${typingMax} ms, depending on message length and variation.`, `הקלדה: ${typingMin}–${typingMax} אלפיות שנייה.`, `Πληκτρολόγηση: ${typingMin}–${typingMax} ms.`) : tr("Correct the typing duration bounds to preview the wait.", "תקנו את גבולות משך ההקלדה כדי להציג את ההמתנה.", "Διορθώστε τα όρια πληκτρολόγησης για την προεπισκόπηση αναμονής.")}</p>
            <p>{Number.isInteger(sameRecipientGap) && sameRecipientGap >= 0 && sameRecipientGap <= 600000 ? tr(`Minimum gap for the same recipient: ${sameRecipientGap} ms.`, `המתנה מזערית לאותו נמען: ${sameRecipientGap} אלפיות שנייה.`, `Ελάχιστο διάστημα για τον ίδιο παραλήπτη: ${sameRecipientGap} ms.`) : tr("Correct the minimum gap to preview the wait.", "תקנו את ההמתנה המזערית כדי להציג אותה.", "Διορθώστε το ελάχιστο διάστημα για την προεπισκόπηση.")}</p>
            <p className="text-muted-foreground">{tr("Number-level restrictions and message-specific delays may be stricter. This is a template preview, not a live dispatch check.", "מגבלות המספר והשהיות של הודעה מסוימת עשויות להיות מחמירות יותר. זו תצוגת תבנית ולא בדיקת שליחה חיה.", "Οι περιορισμοί αριθμού και οι καθυστερήσεις μηνύματος μπορεί να είναι αυστηρότεροι. Αυτή είναι προεπισκόπηση προτύπου, όχι έλεγχος ζωντανής αποστολής.")}</p>
          </div>
          <Group title={tr("Typing indicator duration", "משך חיווי ההקלדה", "Διάρκεια ένδειξης πληκτρολόγησης")}>
            <FormSwitch name="typingApplyToMediaCaptions" label={tr("Calculate typing duration for photo and video captions too", "חישוב משך הקלדה גם לכיתובי תמונות וסרטונים", "Υπολογισμός διάρκειας και για λεζάντες φωτογραφιών ή βίντεο")} />
            <Grid>
              <Num name="typingMinMs" label={tr("Shortest typing indicator (ms)", "משך חיווי הקלדה מזערי (אלפיות שנייה)", "Ελάχιστη διάρκεια ένδειξης πληκτρολόγησης (ms)")} helper={tr("The indicator stays visible for at least this long when enabled.", "כשהחיווי פעיל, הוא מוצג לפחות למשך זמן זה.", "Όταν είναι ενεργή, η ένδειξη διαρκεί τουλάχιστον τόσο.")} />
              <Num name="typingMaxMs" label={tr("Longest typing indicator (ms)", "משך חיווי הקלדה מרבי (אלפיות שנייה)", "Μέγιστη διάρκεια ένδειξης πληκτρολόγησης (ms)")} helper={tr("The indicator is limited to 40 seconds, including when a longer delay is supplied.", "חיווי ההקלדה מוגבל ל־40 שניות, גם אם הוגדרה השהיה ארוכה יותר.", "Η ένδειξη περιορίζεται σε 40 δευτερόλεπτα, ακόμη και αν έχει οριστεί μεγαλύτερη αναμονή.")} />
              <Num name="typingCharactersPerSecond" label={tr("Typing speed (characters per second)", "מהירות הקלדה (תווים בשנייה)", "Ταχύτητα πληκτρολόγησης (χαρακτήρες ανά δευτερόλεπτο)")} helper={tr("Used with message length to calculate typing duration. Lower values mean longer waits.", "מחושב יחד עם אורך ההודעה. ערך נמוך יותר מאריך את ההמתנה.", "Συνδυάζεται με το μήκος του μηνύματος. Μικρότερη τιμή σημαίνει μεγαλύτερη αναμονή.")} />
              <Num name="typingJitterPercent" label={tr("Random variation in typing time (%)", "שינוי אקראי במשך ההקלדה (%)", "Τυχαία διακύμανση διάρκειας πληκτρολόγησης (%)")} helper={tr("For example, 20% varies a calculated 10-second wait between 8 and 12 seconds, before applying the minimum and maximum. This changes duration, not typing speed.", "לדוגמה, שינוי של 20% יוצר המתנה של 8–12 שניות במקום 10 לפני החלת הגבולות. הוא משנה את המשך, לא את מהירות ההקלדה.", "Για παράδειγμα, το 20% μεταβάλλει την αναμονή των 10 δευτερολέπτων σε 8–12 πριν εφαρμοστούν τα όρια. Αλλάζει η διάρκεια, όχι η ταχύτητα πληκτρολόγησης.")} />
              <FormSelect
                name="typingPresence"
                label={tr("Status shown to the recipient", "חיווי המוצג לנמען", "Ένδειξη που βλέπει ο παραλήπτης")}
                options={[
                  { value: "composing", label: tr("Typing…", "מקליד…", "Πληκτρολόγηση…") },
                  { value: "recording", label: tr("Recording…", "מקליט…", "Ηχογράφηση…") },
                ]}
              />
            </Grid>
          </Group>
          <Group title={tr("Sending limits", "מגבלות שליחה", "Όρια αποστολής")}>
            <Grid>
              <Num name="instancePerMinute" label={tr("Maximum messages per minute (whole instance)", "הודעות מרביות בדקה (לכל המספר)", "Μέγιστα μηνύματα ανά λεπτό (όλος ο αριθμός)")} helper={tr("Counts messages to all recipients together.", "סופר את ההודעות לכל הנמענים יחד.", "Μετρά μαζί τα μηνύματα προς όλους τους παραλήπτες.")} />
              <FormInput name="instancePerHour" label={tr("Maximum messages per hour (whole instance, optional)", "מספר הודעות מרבי בשעה (לכל המספר, רשות)", "Μέγιστα μηνύματα ανά ώρα (όλος ο αριθμός, προαιρετικό)")}><Input type="number" min={1} max={1000000} step={1} placeholder={tr("No additional hourly limit", "ללא מגבלה שעתית נוספת", "Χωρίς πρόσθετο ωριαίο όριο")} /></FormInput>
              <p className="text-sm text-muted-foreground">{tr("Counts all sent messages, including campaigns, in a rolling hour. Pending and delivery-unknown sends also occupy capacity until resolved or their audit record is removed. Existing per-minute and daily limits continue to apply.", "סופר את כל ההודעות שנשלחו, כולל קמפיינים, בשעה מתגלגלת. גם שליחות ממתינות או שתוצאתן אינה ידועה תופסות מקום עד לבירור או למחיקת רישום המעקב. המגבלות הקיימות לדקה וליום ממשיכות לחול.", "Μετρά όλα τα μηνύματα που στάλθηκαν, και καμπάνιες, σε κυλιόμενη ώρα. Εκκρεμείς ή αβέβαιες αποστολές δεσμεύουν επίσης χωρητικότητα μέχρι να επιλυθούν ή να διαγραφεί η εγγραφή ελέγχου. Τα όρια ανά λεπτό και ημέρα εξακολουθούν να ισχύουν.")}</p>
              <Num name="instancePerDay" label={tr("Maximum messages per 24 hours (whole instance)", "הודעות מרביות ב־24 שעות (לכל המספר)", "Μέγιστα μηνύματα ανά 24ωρο (όλος ο αριθμός)")} helper={tr("Counts messages to all recipients together in a rolling 24-hour window.", "סופר הודעות לכל הנמענים בחלון מתגלגל של 24 שעות.", "Μετρά μαζί τα μηνύματα προς όλους τους παραλήπτες σε κυλιόμενο 24ωρο.")} />
              <Num name="recipientPerMinute" label={tr("Maximum messages per minute to one recipient", "הודעות מרביות בדקה לנמען אחד", "Μέγιστα μηνύματα ανά λεπτό προς έναν παραλήπτη")} helper={tr("Counts messages to each recipient separately.", "סופר הודעות לכל נמען בנפרד.", "Μετρά τα μηνύματα χωριστά για κάθε παραλήπτη.")} />
              <Num name="recipientPerDay" label={tr("Maximum messages per 24 hours to one recipient", "הודעות מרביות ב־24 שעות לנמען אחד", "Μέγιστα μηνύματα ανά 24ωρο προς έναν παραλήπτη")} helper={tr("Counts messages to each recipient separately in a rolling 24-hour window.", "סופר הודעות לכל נמען בנפרד בחלון מתגלגל של 24 שעות.", "Μετρά χωριστά για κάθε παραλήπτη σε κυλιόμενο 24ωρο.")} />
              <Num name="minimumIntervalMs" label={tr("Minimum time between messages to the same recipient (ms)", "זמן מזערי בין הודעות לאותו נמען (אלפיות שנייה)", "Ελάχιστο διάστημα μεταξύ μηνυμάτων στον ίδιο παραλήπτη (ms)")} helper={tr("This gap applies only to repeated messages to the same recipient, not different recipients.", "חל רק על הודעות חוזרות לאותו נמען, לא על נמענים שונים.", "Ισχύει μόνο για διαδοχικά μηνύματα στον ίδιο παραλήπτη.")} />
              <p className="text-sm text-muted-foreground">{tr("The server allows one send at a time per instance. The instance-wide gap is configured on the server, not in this template.", "השרת מאפשר שליחה אחת בכל פעם לכל מספר. ההמתנה הכללית למספר מוגדרת בשרת, לא בתבנית זו.", "Ο διακομιστής επιτρέπει μία αποστολή κάθε φορά ανά αριθμό. Το γενικό διάστημα ορίζεται στον διακομιστή, όχι σε αυτό το πρότυπο.")}</p>
            </Grid>
          </Group>
          <Group title={tr("Campaign number protections", "הגנות קמפיין למספר", "Προστασία αριθμού για καμπάνιες")}>
            <p className="text-sm text-muted-foreground">{tr("Optional limits for campaigns using this number. Daily limits count distinct new or inactive contacts in a rolling 24-hour window. The strictest number, outreach and campaign limit applies.", "מגבלות אופציונליות לקמפיינים המשתמשים במספר זה. המגבלה היומית סופרת אנשי קשר חדשים או לא פעילים בחלון מתגלגל של 24 שעות. המגבלה המחמירה ביותר חלה.", "Προαιρετικά όρια για καμπάνιες που χρησιμοποιούν τον αριθμό. Το ημερήσιο όριο μετρά διαφορετικές νέες ή ανενεργές επαφές σε κυλιόμενο 24ωρο. Ισχύει το αυστηρότερο όριο.")}</p>
            <FormSwitch name="campaignOverride" label={tr("Configure campaign number policy", "הגדרת מדיניות קמפיין למספר", "Ρύθμιση πολιτικής καμπανιών για τον αριθμό")} />
            {form.watch("campaignOverride") && <>
              <FormSwitch name="campaignAllowed" label={tr("Allow campaigns to use this number", "אפשר שימוש במספר בקמפיינים", "Να επιτρέπεται η χρήση του αριθμού σε καμπάνιες")} />
              <p className="text-sm text-muted-foreground">{tr("Routing uses exact region and language codes. Enter one language code per line. Leave empty when not configured. Sending limits still apply.", "הניתוב משתמש בקודי אזור ושפה מדויקים. הזינו קוד שפה אחד בכל שורה. השאירו ריק ללא הגדרה. מגבלות השליחה עדיין חלות.", "Η δρομολόγηση χρησιμοποιεί ακριβείς κωδικούς περιοχής και γλώσσας. Εισαγάγετε έναν κωδικό γλώσσας ανά γραμμή. Αφήστε κενό όταν δεν έχει οριστεί. Τα όρια αποστολής εξακολουθούν να ισχύουν.")}</p>
              <Grid>
                <FormInput name="campaignRegion" label={tr("Campaign routing region", "אזור ניתוב קמפיינים", "Περιοχή δρομολόγησης καμπάνιας")}><Input dir="ltr" placeholder="+30" /></FormInput>
                <FormInput name="campaignLanguages" label={tr("Campaign routing languages", "שפות ניתוב קמפיינים", "Γλώσσες δρομολόγησης καμπάνιας")}><Textarea dir="ltr" rows={3} placeholder={"he\nen\nel"} /></FormInput>
                <FormInput name="campaignDailyCap" label={tr("Number cold-opening cap (optional)", "מכסת פניות חדשות למספר (רשות)", "Όριο νέων επαφών αριθμού (προαιρετικό)")}><Input type="number" min={0} step={1} placeholder={tr("No additional cap", "ללא מכסה נוספת", "Χωρίς πρόσθετο όριο")} /></FormInput>
                <div className="min-w-0 space-y-1">
                  <FormInput name="optOutPausePercent" help={numberThresholdHelp(tr)} label={tr("Pause number at opt-out percentage", "השהיית המספר באחוז הסרות", "Παύση αριθμού στο ποσοστό εξαιρέσεων")}><Input type="text" inputMode="decimal" dir="ltr" placeholder={thresholdPlaceholder(tr)}/></FormInput>
                  <p data-optout-threshold-help className="text-sm text-muted-foreground">{numberThresholdHelp(tr)}</p>
                </div>
                <FormInput name="warmupStart" label={tr("Warm-up start (UTC)", "תחילת חימום (UTC)", "Έναρξη προθέρμανσης (UTC)")}><UtcDateTimeInput /></FormInput>
                <FormInput name="warmupCaps" label={tr("Warm-up daily caps", "מכסות חימום יומיות", "Ημερήσια όρια προθέρμανσης")}><Input placeholder="10, 20, 30" /></FormInput>
              </Grid>
              <p className="text-sm text-muted-foreground">{tr("The server applies the strictest number and campaign threshold. A paused number stays paused until reviewed; changing a threshold does not release an existing pause.", "השרת מחיל את הסף המחמיר מבין המספר והקמפיין. מספר שהושהה נשאר מושהה עד לבדיקה; שינוי הסף אינו משחרר השהיה קיימת.", "Ο διακομιστής εφαρμόζει το αυστηρότερο όριο αριθμού και καμπάνιας. Ο αριθμός παραμένει σε παύση μέχρι να ελεγχθεί· η αλλαγή ορίου δεν αίρει μια υπάρχουσα παύση.")}</p>
              <p className="text-sm text-muted-foreground">{tr("Campaign-enabled numbers require a warm-up and enabled safety tracking. Enter one cap per consecutive 24-hour period, in nondecreasing order. After the last period, existing hard limits still apply.", "מספר שמורשה לקמפיינים חייב תבנית חימום ומעקב בטיחות פעיל. הזינו מכסה לכל פרק רצוף של 24 שעות בסדר שאינו יורד. לאחר החימום המגבלות הקיימות ממשיכות לחול.", "Οι αριθμοί καμπάνιας απαιτούν προθέρμανση και ενεργή παρακολούθηση ασφάλειας. Εισάγετε ένα όριο ανά διαδοχικό 24ωρο σε μη φθίνουσα σειρά.")}</p>
            </>}
          </Group>
          <Group title={tr("Limits for new or inactive contacts", "מגבלות לאנשי קשר חדשים או לא פעילים", "Όρια για νέες ή ανενεργές επαφές")}>
            <FormSwitch name="outreachEnabled" label={tr("Limit messages to new or inactive contacts", "הגבלת הודעות לאנשי קשר חדשים או לא פעילים", "Περιορισμός μηνυμάτων προς νέες ή ανενεργές επαφές")} />
            <Grid>
              <Num name="newOrDormantRecipientsPerDay" label={tr("Maximum new or inactive recipients per 24 hours", "מספר מרבי של נמענים חדשים או לא פעילים ב־24 שעות", "Μέγιστοι νέοι ή ανενεργοί παραλήπτες ανά 24ωρο")} helper={tr("Limits distinct new or inactive direct contacts in a rolling 24-hour window.", "מגביל נמענים ישירים ייחודיים בחלון מתגלגל של 24 שעות.", "Περιορίζει τις διακριτές άμεσες επαφές σε κυλιόμενο 24ωρο.")} />
              <Num name="dormantAfterDays" label={tr("Days without an incoming message before a contact is inactive", "ימים ללא הודעה נכנסת עד לסיווג איש קשר כלא פעיל", "Ημέρες χωρίς εισερχόμενο μήνυμα μέχρι μια επαφή να θεωρηθεί ανενεργή")} helper={tr("Measured from the most recent incoming message.", "נספרים מאז ההודעה הנכנסת האחרונה.", "Μετρά από το πιο πρόσφατο εισερχόμενο μήνυμα.")} />
            </Grid>
          </Group>
          <Group title={tr("Quiet hours and suppression", "שעות שקטות וחסימת נמענים", "Ώρες ησυχίας και αποκλεισμός παραληπτών")}>
            <FormSwitch name="quietHoursEnabled" label={tr("Enable quiet hours", "הפעלת שעות שקטות", "Ενεργοποίηση ωρών ησυχίας")} />
            <Grid>
              <FormInput name="quietHoursStart" label={tr("Start", "התחלה", "Έναρξη")}>
                <Input type="time" />
              </FormInput>
              <FormInput name="quietHoursEnd" label={tr("End", "סיום", "Λήξη")}>
                <Input type="time" />
              </FormInput>
              <FormInput name="quietHoursTimeZone" label={tr("IANA time zone", "אזור זמן לפי IANA", "Ζώνη ώρας IANA")}>
                <Input list={timeZoneList} placeholder={tr("Search city or IANA time zone", "חיפוש עיר או אזור זמן לפי IANA", "Αναζήτηση πόλης ή ζώνης ώρας IANA")} />
              </FormInput>
              <datalist id={timeZoneList}>
                {templateTimeZones(form.watch("quietHoursTimeZone")).map(zone => <option key={zone} value={zone} />)}
              </datalist>
            </Grid>
            <RecipientListField key={"blocked:" + (lookup?.instanceId ?? "")} label={tr("Blocked recipients", "נמענים חסומים", "Αποκλεισμένοι παραλήπτες")} value={form.watch("suppressedRecipients")} onChange={value => form.setValue("suppressedRecipients", value, { shouldDirty: true })} lookup={lookup} />
            <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">{tr("Advanced: edit blocked recipient IDs", "מתקדם: עריכת מזהי נמענים חסומים", "Για προχωρημένους: επεξεργασία αναγνωριστικών αποκλεισμένων παραληπτών")}</summary><FormInput name="suppressedRecipients" label={tr("Suppressed recipient JIDs", "מזהי JID של נמענים חסומים", "Αναγνωριστικά JID αποκλεισμένων παραληπτών")}><Textarea rows={3} /></FormInput></details>
            <FormSwitch name="allowlistEnabled" label={tr("Require an allowed recipient", "שליחה רק לנמענים מורשים", "Αποστολή μόνο σε επιτρεπόμενους παραλήπτες")} />
            <RecipientListField key={"allowed:" + (lookup?.instanceId ?? "")} label={tr("Allowed recipients", "נמענים מורשים", "Επιτρεπόμενοι παραλήπτες")} value={form.watch("allowedRecipients")} onChange={value => form.setValue("allowedRecipients", value, { shouldDirty: true })} lookup={lookup} />
            <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">{tr("Advanced: edit allowed recipient IDs", "מתקדם: עריכת מזהי נמענים מורשים", "Για προχωρημένους: επεξεργασία αναγνωριστικών επιτρεπόμενων παραληπτών")}</summary><FormInput name="allowedRecipients" label={tr("Allowed recipient JIDs", "מזהי JID של נמענים מורשים", "Αναγνωριστικά JID επιτρεπόμενων παραληπτών")}><Textarea rows={3} /></FormInput></details>
          </Group>
          <Group title={tr("Duplicate and failure protection", "הגנה מכפילויות ומכשלי שליחה", "Προστασία από διπλότυπα και αποτυχίες")}>
            <FormSwitch name="duplicateEnabled" label={tr("Block duplicate or similar text", "חסימת טקסט זהה או דומה", "Αποκλεισμός ίδιου ή παρόμοιου κειμένου")} />
            <FormSwitch name="failurePauseEnabled" label={tr("Pause after consecutive failures", "השהיה לאחר כשלים רצופים", "Παύση μετά από συνεχόμενες αποτυχίες")} />
            <Grid>
              <Num name="duplicateWindowSeconds" label={tr("Check for duplicate messages sent in the last (seconds)", "חלון לבדיקת הודעות כפולות (שניות)", "Χρονικό παράθυρο ελέγχου διπλοτύπων (δευτερόλεπτα)")} helper={tr("Only recent messages to the same recipient are checked.", "נבדקות רק הודעות אחרונות לאותו נמען.", "Ελέγχονται μόνο πρόσφατα μηνύματα προς τον ίδιο παραλήπτη.")} />
              <Num name="duplicateSimilarityThresholdPercent" label={tr("Text similarity required to block a repeat (%)", "סף דמיון לחסימת שליחה חוזרת (%)", "Όριο ομοιότητας για αποκλεισμό επανάληψης (%)")} helper={tr("100% blocks exact repeats; lower values can also block similar text.", "100% חוסם חזרות זהות. ערך נמוך יותר עשוי לחסום גם טקסט דומה.", "Το 100% αποκλείει ακριβείς επαναλήψεις. Χαμηλότερες τιμές μπορεί να αποκλείσουν παρόμοιο κείμενο.")} />
              <Num name="failurePauseThreshold" label={tr("Consecutive failed sends before pausing", "כשלים רצופים לפני השהיה", "Συνεχόμενες αποτυχημένες αποστολές πριν από παύση")} helper={tr("A successful send breaks the consecutive-failure sequence.", "שליחה שהצליחה מאפסת את רצף הכשלים.", "Μια επιτυχής αποστολή διακόπτει τη σειρά αποτυχιών.")} />
              <Num name="failurePauseSeconds" label={tr("How long to pause after repeated failures (seconds)", "משך השהיה לאחר כשלים חוזרים (שניות)", "Διάρκεια παύσης μετά από επανειλημμένες αποτυχίες (δευτερόλεπτα)")} helper={tr("The time to wait before resuming after the configured failure limit.", "זמן ההמתנה לפני חידוש השליחה לאחר הגעה לסף הכשלים.", "Χρόνος αναμονής πριν από επανέναρξη μετά την υπέρβαση του ορίου αποτυχιών.")} />
              <Num name="auditRetentionDays" label={tr("Keep sending history for (days)", "שמירת היסטוריית שליחה (ימים)", "Διατήρηση ιστορικού αποστολών (ημέρες)")} helper={tr("Older sending audit records are removed during cleanup.", "רישומי שליחה ישנים נמחקים בניקוי התקופתי.", "Παλαιότερες εγγραφές αποστολών διαγράφονται κατά την εκκαθάριση.")} />
            </Grid>
          </Group>
        </section>
        <div className="flex flex-wrap justify-end gap-2 border-t bg-background py-4">
          <Button type="button" variant="outline" className="min-h-11" onClick={onCancel}>
            {tr("Cancel", "ביטול", "Ακύρωση")}
          </Button>
          <Button type="submit" className="min-h-11" disabled={busy}>
            {busy ? tr("Saving…", "שומר…", "Αποθήκευση…") : tr("Save template", "שמירת תבנית", "Αποθήκευση προτύπου")}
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
