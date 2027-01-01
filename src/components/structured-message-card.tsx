import React from "react";

import { formatStructuredEventTime, projectStructuredMessage, structuredMessageCopy, type StructuredMessageView } from "../lib/messages/structured-message-display";

interface StructuredMessageCardProps {
  messageType: unknown;
  payload: unknown;
  language: unknown;
}

// These are inert read-only cards, not the existing interactive button or
// Markdown renderer. All displayed native message text is escaped by React.
export function StructuredMessageCard({ messageType, payload, language }: StructuredMessageCardProps) {
  return <StructuredMessageViewCard view={projectStructuredMessage(messageType, payload)} language={language} />;
}

// The composer can render a reviewed draft projection directly without
// manufacturing an archived/provider message or pretending it was sent.
export function StructuredMessageViewCard({ view, language, timeZone }: { view: StructuredMessageView; language: unknown; timeZone?: string }) {
  const copy = structuredMessageCopy(language);
  const frame = (title: string, content: React.ReactNode, kind: string = view.kind) => (
    <div
      data-structured-message-card={kind}
      role="group"
      aria-label={title}
      dir={copy.dir}
      lang={copy.lang}
      className="min-w-0 max-w-full rounded-md border border-current/20 px-3 py-2 text-start">
      <p className="mb-1 font-semibold">{title}</p>
      {content}
    </div>
  );

  if (view.kind === "poll") {
    return frame(copy.poll, (
      <>
        <p dir="auto" className="whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{view.name}</p>
        <p className="mt-2 text-xs font-medium">{copy.choices}</p>
        <ul className="list-disc space-y-1 ps-4">
          {view.options.map((option, index) => (
            <li key={index} className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]"><bdi dir="auto">{option}</bdi></li>
          ))}
        </ul>
        {view.selectableCount !== null && <p className="mt-2 text-xs">{copy.selectionLimit(view.selectableCount)}</p>}
        <p className="mt-1 text-xs">{copy.pollReadOnly}</p>
      </>
    ));
  }

  if (view.kind === "event") {
    const start = formatStructuredEventTime(view.startMs, language, timeZone);
    const end = view.endMs === null ? null : formatStructuredEventTime(view.endMs, language, timeZone);
    if (!start || (view.endMs !== null && !end))
      return frame(copy.event, <p className="text-xs">{copy.eventUnavailable}</p>, "event-unavailable");

    return frame(copy.event, (
      <>
        <p dir="auto" className="whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{view.name}</p>
        {view.cancelled && <p className="mt-1 text-xs font-medium">{copy.cancelled}</p>}
        {view.description && <p dir="auto" className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{view.description}</p>}
        <dl className="mt-2 space-y-1 text-xs">
          <dt className="font-medium">{copy.starts}</dt>
          <dd className="[overflow-wrap:anywhere]"><bdi dir="auto">{start}</bdi></dd>
          {end && (
            <React.Fragment>
              <dt className="font-medium">{copy.ends}</dt>
              <dd className="[overflow-wrap:anywhere]"><bdi dir="auto">{end}</bdi></dd>
            </React.Fragment>
          )}
        </dl>
        {!timeZone && <p className="mt-2 text-xs">{copy.deviceTime}</p>}
      </>
    ));
  }

  if (view.kind === "poll-unavailable") return frame(copy.poll, <p className="text-xs">{copy.pollUnavailable}</p>);
  if (view.kind === "event-unavailable") return frame(copy.event, <p className="text-xs">{copy.eventUnavailable}</p>);
  if (view.kind === "poll-response") return frame(copy.pollResponse, <p className="text-xs">{copy.responseHidden}</p>);
  if (view.kind === "event-response") return frame(copy.eventResponse, <p className="text-xs">{copy.responseHidden}</p>);
  return frame(copy.unsupported, <p className="text-xs">{copy.unsupportedDetails}</p>);
}
