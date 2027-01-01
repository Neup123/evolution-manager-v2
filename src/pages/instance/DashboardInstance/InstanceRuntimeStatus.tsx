import { Button } from "@evoapi/design-system/button";
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { BaileysRuntime, InstanceRuntime } from "@/lib/queries/instance/runtime-state";

import { instanceRuntimeCopy } from "./instance-runtime-copy";

export function RuntimeLoginNotice({ evidence }: { evidence: BaileysRuntime | null }) {
  const { i18n } = useTranslation();
  const copy = instanceRuntimeCopy(i18n.language);
  const failure = evidence?.loginFailure;
  const passkey = evidence?.passkeyRequired === true;
  if (!failure && !passkey) return null;
  const expiresAt = failure?.expiresAt
    ? new Intl.DateTimeFormat(copy.locale, {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short",
    }).format(new Date(failure.expiresAt))
    : null;
  return <div className="min-w-0 space-y-3" role="status" data-runtime-login-notice>
    {passkey && <div className="rounded-md border p-3 text-sm text-foreground" data-runtime-passkey>
      <p className="font-semibold">{copy.passkeyRequired}</p>
      <p className="mt-1 break-words">{copy.passkeyHelp}</p>
    </div>}
    {failure && <div className="rounded-md border p-3 text-sm text-foreground" data-runtime-login-failure>
      <p className="font-semibold">{copy.loginFailure}</p>
      <p className="mt-1 break-words">{copy.failures[failure.kind]}</p>
      {expiresAt && <p className="mt-2">{copy.reportedExpiry}: <bdi>{expiresAt}</bdi></p>}
    </div>}
  </div>;
}

type Props = {
  snapshot: InstanceRuntime | null;
  reading: boolean;
  canRead: boolean;
  readAt: number | null;
  onRefresh: () => void;
};

export function InstanceRuntimeStatus({ snapshot, reading, canRead, readAt, onRefresh }: Props) {
  const { i18n } = useTranslation();
  const copy = instanceRuntimeCopy(i18n.language);
  // A refresh or read error must not present cached ready state as current.
  const current = reading ? null : snapshot;
  const evidence = current?.baileys ?? null;
  const readyLabel = evidence?.sendReady === true ? copy.ready : evidence?.sendReady === false ? copy.notReady : copy.unknown;
  const lifecycleLabel = evidence?.nativeLifecycleEnabled === true ? copy.lifecycleEnabled :
    evidence?.nativeLifecycleEnabled === false ? copy.legacyLifecycle : copy.unknown;
  const rows = [
    { id: "service", label: copy.serviceState, value: current?.state ? copy.states[current.state] : copy.unknown },
    { id: "socket", label: copy.socketState, value: evidence?.nativeSocketStatus ? copy.states[evidence.nativeSocketStatus] : copy.unknown },
    { id: "readiness", label: copy.readiness, value: readyLabel },
    { id: "version", label: copy.version, value: evidence?.version ? <bdi dir="ltr">{evidence.version}</bdi> : copy.unknown },
    { id: "store", label: copy.store, value: evidence?.authStore ? copy.stores[evidence.authStore] : copy.unknown },
    { id: "lifecycle", label: copy.lifecycle, value: lifecycleLabel },
  ];
  const checkedAt = current && readAt && Number.isFinite(readAt)
    ? new Intl.DateTimeFormat(copy.locale, {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
    }).format(new Date(readAt))
    : null;
  return <section aria-label={copy.title} className="w-full min-w-0 space-y-3 rounded-lg border p-3" dir={i18n.dir()} data-instance-runtime>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h3 className="font-semibold">{copy.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{copy.intro}</p>
      </div>
      <Button variant="outline" type="button" className="min-h-11 w-full shrink-0 whitespace-normal sm:w-auto"
        onClick={onRefresh} disabled={reading || !canRead}>
        <RefreshCw className={`me-2 h-4 w-4 shrink-0 ${reading ? "animate-spin" : ""}`} />{copy.refresh}
      </Button>
    </div>
    {reading ? <p role="status" className="text-sm">{copy.loading}</p> :
      !evidence && <p role="status" className="rounded-md border p-3 text-sm text-foreground" data-runtime-unavailable>{copy.unavailable}</p>}
    <dl className="grid min-w-0 gap-4 sm:grid-cols-2" aria-busy={reading}>
      {rows.map(row => <div key={row.id} className="min-w-0 space-y-1 break-words" data-runtime-row={row.id}>
        <dt className="text-sm font-medium">{row.label}</dt>
        <dd className="text-sm text-foreground" data-runtime-value={row.id}>{row.value}</dd>
      </div>)}
    </dl>
    <p className="text-sm text-muted-foreground">{copy.limits}</p>
    {checkedAt && <p className="text-xs text-muted-foreground">{copy.lastRead}: <bdi>{checkedAt}</bdi></p>}
    <RuntimeLoginNotice evidence={evidence} />
  </section>;
}
