import { useId } from "react";

import { Button } from "@evoapi/design-system/button";
import { Switch } from "@evoapi/design-system/switch";
import {
  type Subscription, chooseEvent, EVENT_CATALOG, eventDescriptor, eventLocale, eventSettingsCopy, removeStoredEvent,
  requiresEventReview, selectionIssue, setRoutineEvents, visibleLegacyId,
} from "@/lib/events/event-catalog";

type Props = {
  language: string;
  draft: Subscription;
  original: Subscription;
  clearConfirmed: boolean;
  reviewedEvents: string[];
  disabled: boolean;
  enabledLabel: string;
  enabledHelp: string;
  onChange: (draft: Subscription, clearConfirmed: boolean, reviewedEvents: string[]) => void;
};

const sortedEvents = [...EVENT_CATALOG].sort((a, b) => a.id.localeCompare(b.id));

export function EventSubscriptions({ language, draft, original, clearConfirmed, reviewedEvents, disabled, enabledLabel, enabledHelp, onChange }: Props) {
  const copy = eventSettingsCopy(language);
  const locale = eventLocale(language);
  const id = useId();
  const number = new Intl.NumberFormat(locale);
  const legacy = [...new Set(draft.events.filter((event) => !eventDescriptor(event)))];
  const issue = selectionIssue(draft, original, clearConfirmed, reviewedEvents);
  const needsClear = !draft.enabled && (original.events.length > 0 || draft.events.length > 0);
  const changeEvents = (events: string[], reviewed = reviewedEvents) => {
    const nextReviewed = reviewed.filter((event) => events.includes(event));
    if (events.length === draft.events.length && events.every((event, index) => event === draft.events[index]) &&
        nextReviewed.length === reviewedEvents.length && nextReviewed.every((event, index) => event === reviewedEvents[index])) return;
    onChange({ enabled: draft.enabled, events }, false, nextReviewed);
  };
  const review = (event: string) => {
    if (disabled || !window.confirm(copy.confirmSensitive)) return;
    if (!reviewedEvents.includes(event)) onChange(draft, false, [...reviewedEvents, event]);
  };

  return (
    <div className="space-y-4" dir={locale === "he" ? "rtl" : "ltr"} lang={locale}>
      <div className="flex items-start justify-between gap-4 border-b pb-3">
        <label htmlFor={`${id}-enabled`} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
          <span className="font-medium">{enabledLabel}</span>
          <span className="text-sm text-muted-foreground">{enabledHelp}</span>
        </label>
        <Switch id={`${id}-enabled`} checked={draft.enabled} disabled={disabled}
          onCheckedChange={(enabled) => onChange({ enabled, events: draft.events }, false, reviewedEvents)} />
      </div>
      {needsClear && (
        <div className="space-y-2 rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-foreground">
          <p>{copy.clearWarning}</p>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 shrink-0" checked={clearConfirmed} disabled={disabled}
              onChange={(event) => onChange(draft, event.target.checked, reviewedEvents)} />
            <span>{copy.confirmClear}</span>
          </label>
        </div>
      )}
      <div className="space-y-2">
        <h4 className="font-medium">{copy.title} · {copy.selected}: {number.format(draft.events.length)}</h4>
        <p className="text-sm text-muted-foreground">{copy.routineHint}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" type="button" className="min-h-11 whitespace-normal" disabled={disabled}
            onClick={() => changeEvents(setRoutineEvents(draft.events, true))}>{copy.routineSelect}</Button>
          <Button variant="outline" type="button" className="min-h-11 whitespace-normal" disabled={disabled}
            onClick={() => changeEvents(setRoutineEvents(draft.events, false))}>{copy.routineClear}</Button>
        </div>
      </div>
      {legacy.length > 0 && (
        <div className="space-y-2 rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-foreground">
          <p>{copy.legacyHint}</p>
          {legacy.map((event, index) => (
            <div key={index} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
              <span className="min-w-0">
                {visibleLegacyId(event) ? <>{copy.knownLegacy}: <bdi dir="ltr">{visibleLegacyId(event)}</bdi></> : copy.hiddenLegacy}
              </span>
              <Button variant="outline" type="button" className="min-h-11 whitespace-normal" disabled={disabled}
                onClick={() => { if (window.confirm(copy.removeLegacyConfirm)) changeEvents(removeStoredEvent(draft.events, event, true)); }}>
                {copy.removeLegacy}
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {sortedEvents.map((event) => {
          const selected = draft.events.includes(event.id);
          const restricted = event.tier === "restricted";
          const sensitive = event.tier === "explicit";
          const label = event.labels[locale];
          const inputId = `${id}-${event.id}`;
          const needsReview = selected && requiresEventReview(event.id, original, reviewedEvents);
          return (
            <div key={event.id} className="min-w-0 space-y-2 rounded-md border p-3">
              <div className="flex items-start justify-between gap-3">
                <label htmlFor={inputId} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                  <span className="break-words text-sm font-medium">{label}</span>
                  <bdi dir="ltr" className="break-all text-xs text-muted-foreground">{event.id}</bdi>
                </label>
                <Switch id={inputId} aria-label={`${label} (${event.id})`} checked={selected} disabled={disabled || restricted}
                  onCheckedChange={(checked) => {
                    const approved = !checked || !sensitive || window.confirm(copy.confirmSensitive);
                    if (!approved) return;
                    const next = chooseEvent(draft.events, event.id, checked, sensitive);
                    const reviewed = checked && sensitive ? [...new Set([...reviewedEvents, event.id])] : reviewedEvents;
                    changeEvents(next, reviewed);
                  }} />
              </div>
              {restricted && <p className="text-xs text-muted-foreground"><strong>{copy.restricted}.</strong> {copy.restrictedHint}</p>}
              {sensitive && <p className="text-xs text-muted-foreground"><strong>{copy.explicit}.</strong> {event.id === "CREDS_UPDATE" ? copy.credentialHint : copy.explicitHint}</p>}
              {event.id === "CONTACTS_SET" && <p className="text-xs text-muted-foreground">{copy.compatibilityHint}</p>}
              {restricted && selected && (
                <div className="space-y-1">
                  <p className="text-xs text-foreground">{copy.restrictedRemoval}</p>
                  <Button variant="outline" type="button" className="min-h-11 max-w-full whitespace-normal text-xs" disabled={disabled}
                    onClick={() => { if (window.confirm(copy.confirmRestricted)) changeEvents(removeStoredEvent(draft.events, event.id, true)); }}>
                    {copy.removeRestricted}
                  </Button>
                </div>
              )}
              {needsReview && <Button variant="outline" type="button" disabled={disabled} className="min-h-11 whitespace-normal text-xs"
                onClick={() => review(event.id)}>{copy.reviewEvent}</Button>}
            </div>
          );
        })}
      </div>
      {issue && <p role="status" className="rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-foreground">{copy[issue]}</p>}
    </div>
  );
}
