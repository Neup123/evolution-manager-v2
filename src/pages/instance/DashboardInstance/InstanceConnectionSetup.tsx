import { Alert, AlertTitle } from "@evoapi/design-system/alert";
import { Button } from "@evoapi/design-system/button";
import { QrCode, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import QRCode from "react-qr-code";

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BaileysRuntime } from "@/lib/queries/instance/runtime-state";

import { instanceRuntimeCopy } from "./instance-runtime-copy";
import { RuntimeLoginNotice } from "./InstanceRuntimeStatus";

type Mode = "qr" | "pairing";
type CodeState =
  | { kind: "pending" | "failed" | "no-code" }
  | { kind: "qr" | "pairing"; value: string };

type Props = {
  instanceName: string;
  showSetup: boolean;
  canConnect: boolean;
  canPair: boolean;
  isBaileys: boolean;
  qrColor: string;
  evidence: BaileysRuntime | null;
  onConnect: (mode: Mode) => Promise<unknown>;
  onRefresh: () => Promise<void>;
};

function responseCode(value: unknown, mode: Mode, expectedName: string, isBaileys: boolean): CodeState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { kind: "no-code" };
  const response = value as Record<string, unknown>;
  if (response.instance && typeof response.instance === "object") {
    const scoped = response.instance as Record<string, unknown>;
    if (scoped.instanceName !== expectedName) return { kind: "no-code" };
  }
  const codeKey = mode === "qr" ? "code" : "pairingCode";
  const code = response[codeKey];
  if (typeof code !== "string" || !code.trim()) return { kind: "no-code" };
  // Other existing integrations keep their response fields; Baileys uses
  // its known linked-device QR and pairing code contract below.
  if (!isBaileys && mode === "qr" && code.length <= 8192) return { kind: "qr", value: code };
  if (!isBaileys && mode === "pairing" && code.length <= 64) return { kind: "pairing", value: code };
  // Both the current official linked-device QR and older comma payloads
  // are supported, but arbitrary error codes/URLs are not QR credentials.
  if (mode === "qr" && code.length <= 8192) {
    const prefix = "https://wa.me/settings/linked_devices#";
    const parts = (code.startsWith(prefix) ? code.slice(prefix.length) : code).split(",");
    if ((parts.length === 4 || parts.length === 5) && parts.every(part => /^[A-Za-z0-9+/_=@.-]+$/.test(part)))
      return { kind: "qr", value: code };
  }
  if (mode === "pairing" && /^[A-Z0-9]{8}$/i.test(code)) return { kind: "pairing", value: code };
  return { kind: "no-code" };
}

/** The existing explicit QR/pairing action, without automatic reconnects or stale code revival. */
export function InstanceConnectionSetup({ instanceName, showSetup, canConnect, canPair, isBaileys, qrColor, evidence, onConnect, onRefresh }: Props) {
  const { t, i18n } = useTranslation();
  const copy = instanceRuntimeCopy(i18n.language);
  const [mode, setMode] = useState<Mode | null>(null);
  const [codeState, setCodeState] = useState<CodeState>({ kind: "pending" });
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  const pendingRequest = useRef(false);
  const attempt = useRef(0);
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      attempt.current += 1;
    };
  }, []);

  const open = async (event: MouseEvent<HTMLButtonElement>, selectedMode: Mode) => {
    if (!canConnect || pendingRequest.current) return;
    opener.current = event.currentTarget;
    const generation = ++attempt.current;
    pendingRequest.current = true;
    setPending(true);
    setCodeState({ kind: "pending" });
    setMode(selectedMode);
    let next: CodeState;
    try {
      next = responseCode(await onConnect(selectedMode), selectedMode, instanceName, isBaileys);
    } catch {
      // Axios/provider errors can include credentials or raw response payloads.
      // The visible diagnostic is fixed; the read-only status endpoint supplies safe reasons.
      next = { kind: "failed" };
    }
    try {
      if (mounted.current) await onRefresh();
    } catch {
      // A failed refresh is not evidence that a connection succeeded or failed.
    } finally {
      pendingRequest.current = false;
      if (mounted.current) {
        setPending(false);
        if (attempt.current === generation) setCodeState(next);
      }
    }
  };

  const dismiss = () => {
    attempt.current += 1;
    setCodeState({ kind: "pending" });
    setMode(null);
    // If a physical request is still in flight, its completion refreshes
    // read-only evidence. Do not release the request latch or start another.
    if (!pendingRequest.current) onRefresh().catch(() => undefined);
  };

  const title = mode === "pairing" ? t("instance.dashboard.button.pairingCode.title") : t("instance.dashboard.button.qrcode.title");
  const failed = codeState.kind === "failed" || codeState.kind === "no-code";

  return <Dialog open={mode !== null} onOpenChange={value => { if (!value) dismiss(); }}>
    {showSetup && <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
      <AlertTitle className="min-w-0 text-lg font-bold tracking-wide">{canConnect ? t("instance.dashboard.alert") : copy.setupTitle}</AlertTitle>
      <div className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto">
        <Button type="button" className="min-h-11 whitespace-normal aria-disabled:opacity-50"
          aria-disabled={!canConnect || pending} onClick={event => open(event, "qr")}>
          <QrCode className="me-2 h-4 w-4 shrink-0" />
          {t("instance.dashboard.button.qrcode.label")}
        </Button>
        {canPair && <Button type="button" variant="outline" className="min-h-11 whitespace-normal aria-disabled:opacity-50"
          aria-disabled={!canConnect || pending} onClick={event => open(event, "pairing")}>
          {t("instance.dashboard.button.pairingCode.label")}
        </Button>}
        {pending && !mode && <p role="status" className="w-full text-sm text-foreground">{copy.previousPending}</p>}
      </div>
    </Alert>}
    <DialogContent dir={i18n.dir()} lang={copy.locale} showCloseButton={false}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      onCloseAutoFocus={event => {
        if (opener.current?.isConnected) {
          event.preventDefault();
          opener.current.focus({ preventScroll: true });
        }
      }}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <DialogHeader className="min-w-0 flex-1 text-start sm:text-start">
          <DialogTitle className="break-words">{title}</DialogTitle>
          <DialogDescription>{copy.noRetry}</DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button type="button" variant="outline" size="icon" className="min-h-11 min-w-11 shrink-0" aria-label={copy.close} data-connection-close>
            <X className="h-4 w-4" />
          </Button>
        </DialogClose>
      </div>
      {codeState.kind === "pending" && <p role="status" className="py-4 text-sm">{copy.requestPending}</p>}
      {codeState.kind === "qr" && <div className="mx-auto w-full max-w-64 py-3">
        <QRCode value={codeState.value} size={256} bgColor="transparent" fgColor={qrColor} className="rounded-sm"
          style={{ width: "100%", height: "auto" }} />
      </div>}
      {codeState.kind === "pairing" && <p className="py-4 text-center text-2xl font-semibold tracking-widest">
        <bdi dir="ltr">{codeState.value.slice(0, 4)}-{codeState.value.slice(4)}</bdi>
      </p>}
      {failed && <div className="space-y-3">
        <p role="alert" className="rounded-md border p-3 text-sm text-foreground" data-connection-error>
          {codeState.kind === "failed" ? copy.requestFailed : copy.noCode}
        </p>
        <RuntimeLoginNotice evidence={evidence} />
      </div>}
      <div className="flex justify-end">
        <DialogClose asChild>
          <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto">{copy.close}</Button>
        </DialogClose>
      </div>
    </DialogContent>
  </Dialog>;
}
