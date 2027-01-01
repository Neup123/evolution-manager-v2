import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ChevronDown } from "lucide-react";

import { Button } from "@evoapi/design-system/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@evoapi/design-system/collapsible";
import { Switch } from "@evoapi/design-system/switch";
import { EventSubscriptions } from "@/components/event-subscriptions";
import { Input } from "@/components/ui/input";
import { useInstance } from "@/contexts/InstanceContext";
import { eventLocale, eventSettingsCopy, type Subscription } from "@/lib/events/event-catalog";
import { type EventIntegration, type EventSettingsDraft, type PublicEventSettings, type WebhookDraft, newWebhookDraft, destinationReviewRequired } from "@/lib/events/event-settings";
import { useScopedEventSettings } from "@/lib/queries/instance/event-settings";

type SingleDraft = Extract<EventSettingsDraft, { kind: "single" }>;
type DraftRow = { key: string; draft: WebhookDraft; clearConfirmed: boolean; reviewedEvents: string[]; destinationReviewed: boolean };
type LocalDraft =
  | { basis: PublicEventSettings; kind: "single"; draft: SingleDraft; dirty: boolean }
  | { basis: PublicEventSettings; kind: "webhook"; destinations: DraftRow[]; dirty: boolean };

const noSubscription: Subscription = { enabled: false, events: [] };

function initialDraft(basis: PublicEventSettings): LocalDraft {
  if (basis.kind === "single") return {
    basis, kind: "single", dirty: false,
    draft: { kind: "single", subscription: { ...basis.subscription, events: [...basis.subscription.events] }, clearConfirmed: false, reviewedEvents: [] },
  };
  return {
    basis, kind: "webhook", dirty: false,
    destinations: basis.destinations.map((row, index) => ({
      key: `stored-${index}`, draft: {
        sourceIndex: row.sourceIndex, name: row.name, url: row.url, enabled: row.enabled,
        events: [...row.events], base64: row.base64, byEvents: row.byEvents,
      }, clearConfirmed: false, reviewedEvents: [], destinationReviewed: false,
    })),
  };
}

function FieldSwitch({ id, label, help, checked, onChange, disabled }: {
  id: string; label: string; help: string; checked: boolean; onChange: (checked: boolean) => void; disabled: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <label htmlFor={id} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
        <span className="font-medium">{label}</span>
        <span className="text-sm text-muted-foreground">{help}</span>
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

/** Existing authenticated, post-create API integration pages; no Go schema
 * changes, no producer/secret configuration, no automatic save or retry. */
export function EventSettingsEditor({ kind }: { kind: EventIntegration }) {
  const { t, i18n } = useTranslation();
  const { instance } = useInstance();
  const { instanceId } = useParams<{ instanceId: string }>();
  const settings = useScopedEventSettings(kind, instance, instanceId);
  const copy = eventSettingsCopy(i18n.language);
  const locale = eventLocale(i18n.language);
  const [local, setLocal] = useState<LocalDraft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const nextRow = useRef(0);
  const fieldId = useId();
  // Bind the editable draft to the exact readback object. A new owner or read
  // cannot render a previous instance's unsaved values even before effects run.
  const current = local && settings.snapshot === local.basis ? local : null;

  useEffect(() => {
    if (!settings.snapshot) {
      setLocal(null);
      setOpen(null);
      return;
    }
    const draft = initialDraft(settings.snapshot);
    setLocal(draft);
    setOpen(draft.kind === "webhook" && draft.destinations.length ? draft.destinations[0].key : null);
  }, [settings.snapshot]);

  const busy = settings.status !== "ready";
  const canEdit = !busy && !!current;
  const wireDraft: EventSettingsDraft | null = current ? current.kind === "single" ? current.draft : {
    kind: "webhook",
    destinations: current.destinations.map(({ draft, clearConfirmed, reviewedEvents, destinationReviewed }) => ({ draft, clearConfirmed, reviewedEvents, destinationReviewed })),
  } : null;
  const issue = wireDraft && canEdit ? settings.issue(wireDraft) : null;
  const canSave = canEdit && !!current?.dirty && !!wireDraft && issue === null;
  const updateRow = (key: string, change: (row: DraftRow) => DraftRow) => {
    if (!canEdit) return;
    setLocal((previous) => previous?.kind === "webhook" && previous.basis === settings.snapshot ? {
      ...previous, dirty: true, destinations: previous.destinations.map((row) => row.key === key ? change(row) : row),
    } : previous);
  };
  const submit = async () => {
    if (!canSave || !wireDraft) return;
    const result = await settings.save(wireDraft);
    if (result === "saved") toast.success(copy.saved);
  };
  const reload = () => {
    if (current?.dirty && !window.confirm(copy.reloadConfirm)) return;
    settings.reload();
  };

  return (
    <section className="w-full space-y-4" lang={locale} dir={locale === "he" ? "rtl" : "ltr"}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="min-w-0">
          <h3 className="mb-1 text-lg font-medium">{t(`${kind}.title`)}</h3>
          {kind === "webhook" && <p className="text-sm text-muted-foreground">{t("webhook.description")}</p>}
        </div>
        {current?.kind === "webhook" && canEdit && (
          <Button type="button" className="min-h-11" variant="outline" onClick={() => {
            const key = `draft-${++nextRow.current}`;
            setLocal({ ...current, dirty: true, destinations: [...current.destinations, { key, draft: newWebhookDraft(), clearConfirmed: false, reviewedEvents: [], destinationReviewed: false }] });
            setOpen(key);
          }}>{t("webhook.button.add")}</Button>
        )}
      </header>
      {settings.status === "loading" && <p role="status" className="text-sm text-muted-foreground">{copy.loading}</p>}
      {(["unavailable", "changed", "unknown"] as const).some((status) => status === settings.status) && (
        <div role="status" className="space-y-2 rounded-md border border-amber-500/60 bg-amber-500/10 p-4 text-foreground">
          <p>{settings.status === "changed" ? copy.changed : settings.status === "unknown" ? copy.unknown : copy.unavailable}</p>
          <Button type="button" variant="outline" className="min-h-11 whitespace-normal" disabled={!settings.canRead} onClick={reload}>{copy.reload}</Button>
        </div>
      )}
      {(settings.status === "ready" || settings.status === "saving") && current && (
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          {current.kind === "single" && current.basis.kind === "single" && (
            <>
              {!current.basis.exists && <p className="text-sm text-muted-foreground">{copy.emptyConfig}</p>}
              <EventSubscriptions language={locale} draft={current.draft.subscription} original={current.basis.subscription}
                clearConfirmed={current.draft.clearConfirmed} reviewedEvents={current.draft.reviewedEvents} disabled={busy}
                enabledLabel={t(`${kind}.form.enabled.label`)} enabledHelp={t(`${kind}.form.enabled.description`)}
                onChange={(subscription, clearConfirmed, reviewedEvents) => {
                  if (!canEdit) return;
                  setLocal({ ...current, dirty: true, draft: { kind: "single", subscription, clearConfirmed, reviewedEvents } });
                }} />
            </>
          )}
          {current.kind === "webhook" && current.basis.kind === "webhook" && (
            <div className="space-y-4">
              {!current.destinations.length && <p className="text-sm text-muted-foreground">{copy.emptyDestinations}</p>}
              {current.destinations.map((row, index) => {
                const value = row.draft;
                const stored = value.sourceIndex === null || current.basis.kind !== "webhook" ? undefined : current.basis.destinations[value.sourceIndex];
                const original = stored ?? noSubscription;
                const targetLocked = stored?.hasHeaders === true;
                const id = `${fieldId}-${row.key}`;
                const patch = (change: Partial<WebhookDraft>) => updateRow(row.key, (previous) => {
                  const next = { ...previous.draft, ...change };
                  const scopeChanged = next.url !== previous.draft.url || next.byEvents !== previous.draft.byEvents || next.base64 !== previous.draft.base64;
                  return { ...previous, draft: next, ...(scopeChanged ? { reviewedEvents: [], destinationReviewed: false } : {}) };
                });
                return (
                  <Collapsible key={row.key} open={open === row.key} onOpenChange={(next) => setOpen(next ? row.key : null)}>
                    <section className="rounded-lg border shadow-sm">
                      <div className="flex flex-wrap items-center gap-2 p-3">
                        <CollapsibleTrigger asChild>
                          <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 text-start">
                            <span className="min-w-0">
                              <span className="block truncate font-medium">{value.name || `${copy.unnamed} ${index + 1}`}</span>
                              <span className="block text-xs text-muted-foreground">
                                {value.enabled ? t("webhook.status.enabled") : t("webhook.status.disabled")} · {new Intl.NumberFormat(locale).format(value.events.length)} {t("webhook.status.events")}
                              </span>
                            </span>
                            <ChevronDown className={`size-4 shrink-0 transition-transform ${open === row.key ? "rotate-180" : ""}`} />
                          </button>
                        </CollapsibleTrigger>
                        {current.destinations.length > 1 && <Button type="button" variant="outline" className="min-h-11" disabled={busy}
                          onClick={() => {
                            if (!canEdit || !window.confirm(copy.removeDestination)) return;
                            setLocal({ ...current, dirty: true, destinations: current.destinations.filter((item) => item.key !== row.key) });
                            if (open === row.key) setOpen(null);
                          }}>{t("webhook.button.remove")}</Button>}
                      </div>
                      <CollapsibleContent>
                        <div className="space-y-4 border-t p-4">
                          <div className="space-y-1">
                            <label htmlFor={`${id}-name`} className="text-sm font-medium">{t("webhook.form.name.label")}</label>
                            <Input id={`${id}-name`} value={value.name} placeholder={copy.nameOptional} maxLength={100}
                              disabled={busy} onChange={(event) => patch({ name: event.target.value })} />
                            {stored?.storedNameNeedsResolution && (!value.name || value.name !== value.name.trim()) && <p className="text-sm text-foreground">{copy.storedNameWarning}</p>}
                          </div>
                          <div className="space-y-1">
                            <label htmlFor={`${id}-url`} className="text-sm font-medium">{t("webhook.form.url.label")}</label>
                            <Input id={`${id}-url`} type="url" dir="ltr" value={value.url} maxLength={500}
                              placeholder="https://automation.example/webhook/whatsapp" disabled={busy || targetLocked}
                              onChange={(event) => patch({ url: event.target.value })} />
                            {value.url.includes("/webhook-test/") && <p className="rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-xs text-foreground">{t("webhook.form.url.n8nTestWarning")}</p>}
                          </div>
                          <FieldSwitch id={`${id}-by-events`} label={t("webhook.form.byEvents.label")} help={t("webhook.form.byEvents.description")}
                            checked={value.byEvents} disabled={busy || targetLocked} onChange={(byEvents) => patch({ byEvents })} />
                          {targetLocked && <p className="text-sm text-foreground">{copy.headerTargetWarning}</p>}
                          {value.byEvents && <p className="rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-xs text-foreground">{t("webhook.form.byEvents.n8nWarning")}</p>}
                          <FieldSwitch id={`${id}-base64`} label={t("webhook.form.base64.label")} help={t("webhook.form.base64.description")}
                            checked={value.base64} disabled={busy} onChange={(base64) => patch({ base64 })} />
                          {stored && (!stored.headersPreservable || stored.hasHeaders) && (
                            <p className="rounded-md border p-3 text-sm text-foreground">{stored.headersPreservable ? copy.headerPreserved : copy.headerUnavailable}</p>
                          )}
                          <EventSubscriptions language={locale} draft={value} original={original} clearConfirmed={row.clearConfirmed}
                            reviewedEvents={row.reviewedEvents} disabled={busy} enabledLabel={t("webhook.form.enabled.label")}
                            enabledHelp={t("webhook.form.enabled.description")}
                            onChange={(subscription, clearConfirmed, reviewedEvents) => updateRow(row.key, (previous) => {
                              const changed = subscription.enabled !== previous.draft.enabled || subscription.events.length !== previous.draft.events.length ||
                                subscription.events.some((event, index) => event !== previous.draft.events[index]);
                              return { ...previous, draft: { ...previous.draft, ...subscription }, clearConfirmed, reviewedEvents,
                                destinationReviewed: changed ? false : previous.destinationReviewed };
                            })} />
                          {destinationReviewRequired(value, stored) && (
                            <label className="flex min-h-11 items-center gap-3 rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-foreground">
                              <input type="checkbox" className="size-5 shrink-0" checked={row.destinationReviewed} disabled={busy}
                                onChange={(event) => updateRow(row.key, (previous) => ({ ...previous, destinationReviewed: event.target.checked }))} />
                              <span>{copy.confirmDestination}</span>
                            </label>
                          )}
                        </div>
                      </CollapsibleContent>
                    </section>
                  </Collapsible>
                );
              })}
            </div>
          )}
          {issue && current.dirty && <p role="status" className="rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-foreground">{copy[issue]}</p>}
          <div className="flex justify-end">
            <Button type="submit" className="min-h-11" disabled={!canSave}>{settings.status === "saving" ? t(`${kind}.button.saving`) : t(`${kind}.button.save`)}</Button>
          </div>
        </form>
      )}
    </section>
  );
}
