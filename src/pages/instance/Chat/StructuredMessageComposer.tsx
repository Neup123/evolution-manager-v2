import { X, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

import { Button } from "@evoapi/design-system/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StructuredMessageViewCard } from "@/components/structured-message-card";

import {
  deviceTimeZone, initialStructuredDraft, preparePublicationReview, type DraftIssue, type PublicationHold,
  type PublicationKind, type PublicationOutcome, type PublicationReview, type StructuredDraft, type VerifiedPublicationTarget,
} from "@/lib/messages/structured-message-compose";
import {
  capturePublicationScope, isPublicationOwnerCurrent, isPublicationScopeCurrent, publicationRouteEligible, publicationTargetKey,
  publishReviewedMessage, verifyPublicationTarget, type PublicationOwner, type PublicationRoute,
} from "@/lib/queries/chat/structured-publication";

import { structuredComposeCopy } from "./structured-compose-copy";

type Scope = NonNullable<ReturnType<typeof capturePublicationScope>>;
const emptyHolds = new Map<string, PublicationHold>();
const emptySnapshot = () => emptyHolds;
const emptySubscribe = () => () => {};

interface Props {
  owner: PublicationOwner | null;
  route: PublicationRoute;
  kind: PublicationKind | null;
  onKindChange: (kind: PublicationKind | null) => void;
  triggerRef: RefObject<HTMLButtonElement>;
  language: string;
}

export function StructuredMessageComposer({ owner, route, kind, onKindChange, triggerRef, language }: Props) {
  const copy = structuredComposeCopy(language);
  const routeRef = useRef(route);
  routeRef.current = route;
  const scopeRef = useRef<Scope | null>(null);
  const focusPath = useRef("");
  const readAbort = useRef<AbortController | null>(null);
  const checkingRef = useRef(false);
  const [draft, setDraft] = useState<StructuredDraft>(() => initialStructuredDraft("poll"));
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [checking, setChecking] = useState(false);
  const [target, setTarget] = useState<VerifiedPublicationTarget | null>(null);
  const [review, setReview] = useState<PublicationReview | null>(null);
  const [issue, setIssue] = useState<DraftIssue | null>(null);
  const [notice, setNotice] = useState<PublicationOutcome | null>(null);
  const [openedWithHold, setOpenedWithHold] = useState(false);
  const [latchUnavailable, setLatchUnavailable] = useState(false);

  const holds = useSyncExternalStore(owner?.latch.subscribe ?? emptySubscribe, owner?.latch.getSnapshot ?? emptySnapshot);
  const key = owner && isPublicationOwnerCurrent(owner) && publicationRouteEligible(route) && route.instance && route.remoteJid
    ? publicationTargetKey(owner, route.instance.id, route.remoteJid) : "";
  const hold = key ? holds.get(key) : undefined;
  const sending = hold?.state === "sending";
  const isCurrent = (scope: Scope) => scopeRef.current === scope && isPublicationScopeCurrent(scope, routeRef.current);
  const current = !!scopeRef.current && isCurrent(scopeRef.current);
  const presentedKind = hold?.review.kind ?? kind;
  const presentedTarget = hold?.review.target ?? review?.target ?? target;

  function stopReading() {
    readAbort.current?.abort();
    readAbort.current = null;
    checkingRef.current = false;
  }

  useEffect(() => {
    stopReading();
    scopeRef.current = null;
    setTarget(null);
    setReview(null);
    setNotice(null);
    setIssue(null);
    setLatchUnavailable(false);
    setChecking(false);
    setOpenedWithHold(false);
    if (!kind) return;

    focusPath.current = window.location.pathname;
    setDraft(initialStructuredDraft(kind));
    const scope = owner ? capturePublicationScope(owner, route) : null;
    scopeRef.current = scope;
    if (!scope) return;

    const held = key ? owner?.latch.getSnapshot().get(key) : undefined;
    if (held) {
      // A prior unresolved physical request owns this target, even on a
      // different chat navigation/mount. Opening is read-only.
      setOpenedWithHold(true);
      return;
    }
    const controller = new AbortController();
    readAbort.current = controller;
    checkingRef.current = true;
    setChecking(true);
    verifyPublicationTarget(scope, kind, controller.signal, () => isCurrent(scope)).then((result) => {
      if (!isCurrent(scope) || controller.signal.aborted) return;
      if ("target" in result) setTarget(result.target);
      else setNotice({ kind: "rejected", reason: result.reason });
      checkingRef.current = false;
      setChecking(false);
    });
    return () => {
      controller.abort();
      stopReading();
      if (scopeRef.current === scope) scopeRef.current = null;
    };
  }, [kind, owner, key, route.routeInstanceId, route.remoteJid, route.pathname, route.runtimeScope, route.instance?.id, route.instance?.name, route.instance?.token]);

  const close = () => {
    if (sending || (key && owner?.latch.getSnapshot().get(key)?.state === "sending")) return;
    stopReading();
    scopeRef.current = null;
    onKindChange(null);
  };

  function updateDraft(next: StructuredDraft) {
    if (!current || checkingRef.current || hold || review) return;
    setDraft(next);
    setIssue(null);
    setNotice(null);
  }

  async function reviewDraft() {
    const scope = scopeRef.current;
    const source = draftRef.current;
    if (!scope || !isCurrent(scope) || !target || checkingRef.current || hold) return;
    const preliminary = preparePublicationReview(source, target);
    if ("issue" in preliminary) {
      setIssue(preliminary.issue);
      return;
    }
    const controller = new AbortController();
    readAbort.current = controller;
    checkingRef.current = true;
    setChecking(true);
    setIssue(null);
    setNotice(null);
    try {
      const checked = await verifyPublicationTarget(scope, source.kind, controller.signal, () => isCurrent(scope));
      if (!isCurrent(scope) || controller.signal.aborted || draftRef.current !== source) return;
      if ("reason" in checked) {
        setNotice({ kind: "rejected", reason: checked.reason });
        return;
      }
      setTarget(checked.target);
      const prepared = preparePublicationReview(source, checked.target);
      if ("issue" in prepared) setIssue(prepared.issue);
      else setReview(prepared.review);
    } finally {
      if (isCurrent(scope) && !controller.signal.aborted) {
        checkingRef.current = false;
        setChecking(false);
      }
    }
  }

  async function sendReviewed() {
    const scope = scopeRef.current;
    const selected = review;
    if (!scope || !selected || !owner || !key || !isCurrent(scope) || checkingRef.current) return;
    const attempt = owner.latch.begin(key, selected);
    if (!attempt) {
      setLatchUnavailable(true);
      return;
    }
    setLatchUnavailable(false);
    setNotice(null);
    // Never abort a physical send on dialog/navigation exit. A late result
    // settles only the old owner's attempt, never the newly selected chat.
    let result: PublicationOutcome;
    try {
      result = await publishReviewedMessage(scope, attempt, () => isCurrent(scope));
    } catch {
      result = { kind: "uncertain", reason: "unknown" };
    }
    owner.latch.finish(attempt, result);
    if (!isCurrent(scope)) return;
    setNotice(result);
    if (result.kind === "accepted") {
      setDraft(initialStructuredDraft(selected.kind));
      setReview(null);
    } else if (result.kind === "rejected") {
      // Positive no-send evidence: retain editable draft, require a new review.
      setReview(null);
    }
  }

  const status = (outcome: PublicationOutcome) => {
    const text = copy.outcome(outcome);
    return (
      <div role={outcome.kind === "accepted" ? "status" : "alert"} className="space-y-1 rounded-md border p-3 text-foreground">
        <p className="font-semibold">{text.title}</p>
        <p className="text-sm">{text.detail}</p>
      </div>
    );
  };
  const sendingStatus = (
    <div role="status" className="space-y-1 rounded-md border p-3 text-foreground">
      <p className="font-semibold">{copy.sending}</p><p className="text-sm">{copy.sendingHint}</p>
    </div>
  );
  const targetSummary = (value: VerifiedPublicationTarget, showExactGroup: boolean) => (
    <div className="min-w-0 space-y-1 rounded-md border bg-muted/30 p-3 text-sm text-start">
      <p className="text-xs font-medium text-muted-foreground">{copy.recipient}</p>
      <p className="flex flex-wrap gap-x-2 gap-y-1 font-medium [overflow-wrap:anywhere]">
        {value.displayName && <bdi dir="auto">{value.displayName}</bdi>}
        {value.remoteJid.endsWith("@s.whatsapp.net") && <bdi dir="ltr">+{value.remoteJid.split("@")[0]}</bdi>}
        {value.remoteJid.endsWith("@g.us") && <span className="text-xs text-muted-foreground">{copy.group}</span>}
      </p>
      {showExactGroup && value.remoteJid.endsWith("@g.us") && <p className="flex flex-wrap gap-1 text-xs [overflow-wrap:anywhere]"><span>{copy.groupIdentity}:</span> <bdi dir="ltr">{value.remoteJid}</bdi></p>}
      <p className="flex flex-wrap gap-2 text-xs"><span className="text-muted-foreground">{copy.sender}</span><bdi dir="auto">{value.instanceName}</bdi></p>
    </div>
  );

  const canEdit = current && !!target && !checking && !hold && !review && notice?.kind !== "accepted" && !openedWithHold;
  const changedTimeZone = review?.kind === "event" && deviceTimeZone() !== review.zone;
  return (
    <>
      {!kind && hold && (
        <div dir={copy.dir} lang={copy.lang} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm text-foreground">
          <span role="status">{hold.state === "sending" ? copy.sending : copy.outcome({ kind: "uncertain", reason: "unknown" }).title}</span>
          <Button type="button" className="min-h-11" variant="outline" onClick={() => onKindChange(hold.review.kind)}>{copy.heldReview}</Button>
        </div>
      )}
      <Dialog open={kind !== null} onOpenChange={(open) => { if (!open) close(); }}>
        {presentedKind && kind && (
          <DialogContent
            data-structured-composer
            dir={copy.dir} lang={copy.lang} showCloseButton={false}
            className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 text-start sm:p-6"
            onEscapeKeyDown={(event) => { if (sending) event.preventDefault(); }}
            onPointerDownOutside={(event) => { if (sending) event.preventDefault(); }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (window.location.pathname === focusPath.current && triggerRef.current?.isConnected) triggerRef.current.focus();
            }}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <DialogTitle>{copy.create(presentedKind)}</DialogTitle>
                <DialogDescription className="text-start">{copy.reviewHint}</DialogDescription>
              </div>
              <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11 shrink-0" aria-label={copy.close}
                disabled={sending} onClick={close}><X className="h-5 w-5" /></Button>
            </div>

            {presentedTarget && (current || hold) && targetSummary(presentedTarget, !!review || !!hold)}
            {hold ? (
              <>
                <StructuredMessageViewCard view={hold.review.view} language={language} timeZone={hold.review.kind === "event" ? hold.review.zone : undefined} />
                {hold.review.kind === "event" && <p className="flex flex-wrap gap-1 text-xs"><span>{copy.offsets}:</span> <bdi dir="ltr">{hold.review.zone} · {hold.review.offsets.join(" / ")}</bdi></p>}
                {hold.state === "sending" ? sendingStatus : status({ kind: "uncertain", reason: "unknown" })}
                {!sending && <Button type="button" variant="outline" className="min-h-11" onClick={close}>{copy.close}</Button>}
              </>
            ) : !current ? (
              <p role="status" className="text-sm text-foreground">{copy.scopeChanged}</p>
            ) : openedWithHold ? (
              <>
                <p role="status" className="text-sm text-foreground">{copy.previousFinished}</p>
                <Button type="button" className="min-h-11" variant="outline" onClick={close}>{copy.close}</Button>
              </>
            ) : notice?.kind === "accepted" ? (
              <>
                {status(notice)}
                <Button type="button" className="min-h-11" variant="outline" onClick={close}>{copy.close}</Button>
              </>
            ) : review ? (
              <>
                <div data-structured-review className="space-y-2">
                  <p className="font-medium">{copy.preview}</p>
                  <StructuredMessageViewCard view={review.view} language={language} timeZone={review.kind === "event" ? review.zone : undefined} />
                  {review.kind === "poll" && review.request.allowAddOption && <p className="text-xs">{copy.addOption}</p>}
                  {review.kind === "event" && <p className="flex flex-wrap gap-1 text-xs"><span>{copy.offsets}:</span> <bdi dir="ltr">{review.zone} · {review.offsets.join(" / ")}</bdi></p>}
                </div>
                {changedTimeZone && <p role="alert" className="text-sm">{copy.timeZoneChanged}</p>}
                {latchUnavailable && <p role="alert" className="text-sm">{copy.latchFull}</p>}
                <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
                  <Button type="button" variant="outline" className="min-h-11" onClick={() => { setReview(null); setLatchUnavailable(false); }}>{copy.back}</Button>
                  <Button type="button" variant="outline" className="min-h-11" onClick={close}>{copy.cancel}</Button>
                  <Button type="button" className="min-h-11" disabled={latchUnavailable || changedTimeZone} onClick={sendReviewed}>{copy.send(review.kind)}</Button>
                </div>
              </>
            ) : (
              <>
                {checking && <p role="status" className="text-sm">{copy.verify}</p>}
                {notice && status(notice)}
                {target && (
                  <fieldset disabled={!canEdit} className="min-w-0 space-y-3">
                    {draft.kind === "poll" ? (
                      <>
                        <label className="block space-y-1 text-sm font-medium">
                          {copy.question}
                          <Textarea value={draft.name} rows={2} maxLength={255} dir="auto" onChange={(event) => updateDraft({ ...draft, name: event.target.value })} />
                        </label>
                        {draft.values.map((option, index) => (
                          <div key={index} className="flex min-w-0 items-end gap-2">
                            <label className="block min-w-0 flex-1 space-y-1 text-sm font-medium">
                              {copy.choice(index + 1)}
                              <Input value={option} maxLength={100} dir="auto" className="min-h-11"
                                onChange={(event) => updateDraft({ ...draft, values: draft.values.map((old, i) => i === index ? event.target.value : old) })} />
                            </label>
                            {draft.values.length > 2 && <Button type="button" variant="outline" size="icon" className="min-h-11 min-w-11 shrink-0"
                              aria-label={copy.removeChoice(index + 1)} onClick={() => updateDraft({ ...draft, values: draft.values.filter((_old, i) => i !== index) })}><Trash2 className="h-4 w-4" /></Button>}
                          </div>
                        ))}
                        <Button type="button" variant="outline" className="min-h-11" disabled={draft.values.length >= 10}
                          onClick={() => updateDraft({ ...draft, values: [...draft.values, ""] })}><Plus className="h-4 w-4" />{copy.addChoice}</Button>
                        <label className="flex min-h-11 items-center gap-2 text-sm">
                          <input type="checkbox" checked={draft.multiple} className="size-4 shrink-0"
                            onChange={(event) => updateDraft({ ...draft, multiple: event.target.checked })} />{copy.multiple}
                        </label>
                        {(target.capabilities.pollAddOption || draft.allowAddOption) && (
                          <label className="flex min-h-11 items-center gap-2 text-sm">
                            <input type="checkbox" checked={draft.allowAddOption} className="size-4 shrink-0"
                              onChange={(event) => updateDraft({ ...draft, allowAddOption: event.target.checked })} />{copy.addOption}
                            {!target.capabilities.pollAddOption && <span className="text-xs">{copy.issue("unsupported")}</span>}
                          </label>
                        )}
                      </>
                    ) : (
                      <>
                        <label className="block space-y-1 text-sm font-medium">
                          {copy.eventName}
                          <Input value={draft.name} maxLength={100} dir="auto" className="min-h-11"
                            onChange={(event) => updateDraft({ ...draft, name: event.target.value })} />
                        </label>
                        <p className="flex flex-wrap gap-1 text-xs"><span>{copy.timeZone}:</span> <bdi dir="ltr">{deviceTimeZone() ?? "—"}</bdi></p>
                        <label className="block space-y-1 text-sm font-medium">
                          {copy.start}
                          <Input type="datetime-local" value={draft.start} step={60} dir="ltr" className="min-h-11 min-w-0"
                            onChange={(event) => updateDraft({ ...draft, start: event.target.value })} />
                        </label>
                        <label className="block space-y-1 text-sm font-medium">
                          {copy.end}
                          <Input type="datetime-local" value={draft.end} step={60} dir="ltr" className="min-h-11 min-w-0"
                            onChange={(event) => updateDraft({ ...draft, end: event.target.value })} />
                        </label>
                        <label className="block space-y-1 text-sm font-medium">
                          {copy.description}
                          <Textarea value={draft.description} rows={3} maxLength={2048} dir="auto" onChange={(event) => updateDraft({ ...draft, description: event.target.value })} />
                        </label>
                      </>
                    )}
                  </fieldset>
                )}
                {issue && <p role="alert" className="text-sm text-foreground">{copy.issue(issue)}</p>}
                <div className="grid gap-2 sm:flex sm:justify-end">
                  <Button type="button" variant="outline" className="min-h-11" onClick={close}>{copy.cancel}</Button>
                  <Button type="button" className="min-h-11" disabled={!canEdit} onClick={reviewDraft}>{copy.review}</Button>
                </div>
              </>
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
