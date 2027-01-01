/* eslint-disable react-hooks/exhaustive-deps */
import { Alert, AlertTitle } from "@evoapi/design-system/alert";
import { Avatar, AvatarImage } from "@evoapi/design-system/avatar";
import { Button } from "@evoapi/design-system/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@evoapi/design-system/card";
import { CircleUser, LogOut, MessageCircle, Power, QrCode, RefreshCw, Send, UsersRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";

import { BaseHeader } from "@/components/base-header";
import { InstanceStatus } from "@/components/instance-status";
import { InstanceToken } from "@/components/instance-token";
import { useTheme } from "@/components/theme-provider";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

import { useInstance } from "@/contexts/InstanceContext";

import { useManageInstance } from "@/lib/queries/instance/manageInstance";
import { useInstanceRuntime } from "@/lib/queries/instance/runtime-state";
import { getProvider, getToken, TOKEN_ID } from "@/lib/queries/token";

import { GoQrCodeModal } from "./GoQrCodeModal";
import { GoSendMessageModal } from "./GoSendMessageModal";
import { InstanceConnectionSetup } from "./InstanceConnectionSetup";
import { InstanceProvisioning } from "./InstanceProvisioning";
import { InstanceRuntimeStatus } from "./InstanceRuntimeStatus";
import { instanceRuntimeCopy } from "./instance-runtime-copy";

function DashboardInstance() {
  const { t, i18n } = useTranslation();
  const numberFormatter = new Intl.NumberFormat(i18n.language);
  const [goQrOpen, setGoQrOpen] = useState(false);
  const [goSendOpen, setGoSendOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<"refresh" | "restart" | "disconnect" | null>(null);
  const token = getToken(TOKEN_ID.TOKEN);
  const apiUrl = getToken(TOKEN_ID.API_URL);
  const isGo = getProvider() === "go";
  const { theme } = useTheme();

  const { connect, logout, restart } = useManageInstance();
  const { instance, reloadInstance } = useInstance();
  const { instanceId } = useParams<{ instanceId: string }>();
  const currentInstance = !!instance && instance.id === instanceId;
  const isBaileys = !isGo && instance?.integration === "WHATSAPP-BAILEYS";
  const runtimeRequested = currentInstance && isBaileys && !!instance?.token;
  const runtime = useInstanceRuntime({
    instanceId: currentInstance ? instance?.id : undefined,
    instanceName: currentInstance ? instance?.name : undefined,
    instanceToken: currentInstance ? instance?.token : undefined,
    enabled: runtimeRequested,
  });
  const canReadRuntime = runtime.canRead;
  // Last verified active socket also keeps the setup action closed while a
  // refresh is pending; a stale stored "closed" must not start another setup.
  const nativeStatus = runtime.data?.snapshot.baileys?.nativeSocketStatus;
  const setupBlocked = isBaileys && canReadRuntime && !!nativeStatus &&
    ["open", "connecting", "reconnecting", "closing"].includes(nativeStatus);
  const runtimeSnapshot = runtime.identityVerified ? runtime.data?.snapshot ?? null : null;
  const runtimeCopy = instanceRuntimeCopy(i18n.language);

  const refreshConnection = async () => {
    const reads: Promise<unknown>[] = [reloadInstance()];
    if (canReadRuntime) reads.push(runtime.refetch());
    const [instanceRead] = await Promise.allSettled(reads);
    if (instanceRead.status === "rejected") throw instanceRead.reason;
  };

  useEffect(() => {
    if (instance && currentInstance) {
      localStorage.setItem(TOKEN_ID.INSTANCE_ID, instance.id);
      localStorage.setItem(TOKEN_ID.INSTANCE_NAME, instance.name);
      localStorage.setItem(TOKEN_ID.INSTANCE_TOKEN, instance.token);
    }
  }, [instance, currentInstance]);

  const handleReload = async () => {
    try {
      setActiveAction("refresh");
      await refreshConnection();
      toast.success("Instance status refreshed");
    } catch {
      toast.error("Could not refresh the instance status");
    } finally {
      setActiveAction(null);
    }
  };

  const handleRestart = async (instanceName: string) => {
    try {
      setActiveAction("restart");
      await restart(instanceName);
      await refreshConnection();
      toast.success("Instance restart completed");
    } catch (error) {
      console.error("Error:", error);
      toast.error("Instance restart failed");
    } finally {
      setActiveAction(null);
    }
  };

  const handleLogout = async (instanceName: string) => {
    try {
      setActiveAction("disconnect");
      await logout(instanceName);
      await refreshConnection();
      toast.success("Instance disconnected");
    } catch (error) {
      console.error("Error:", error);
      toast.error("Could not disconnect the instance");
    } finally {
      setActiveAction(null);
    }
  };

  const connectExisting = async (mode: "qr" | "pairing") => {
    if (!instance || !currentInstance || !runtime.scope || !token || !apiUrl || setupBlocked ||
        (isBaileys && !runtime.identityVerified) ||
        instance.connectionStatus === "open" || getToken(TOKEN_ID.API_URL) !== apiUrl ||
        getToken(TOKEN_ID.TOKEN) !== token || getProvider() !== "api") throw new Error("Connection setup unavailable");
    return connect({ instanceName: instance.name, token, ...(mode === "pairing" ? { number: instance.number } : {}) });
  };

  const stats = useMemo(
    () => ({
      contacts: instance?._count?.Contact || 0,
      chats: instance?._count?.Chat || 0,
      messages: instance?._count?.Message || 0,
    }),
    [instance],
  );

  const qrCodeColor = useMemo(() => (theme === "dark" ? "#fff" : theme === "light" ? "#000" : "#189d68"), [theme]);

  if (!instance || !currentInstance) return <LoadingSpinner />;

  const connected = instance.connectionStatus === "open";

  return (
    <div className="flex flex-col">
      <BaseHeader
        title={instance.name}
        subtitle={instance.profileName || t("instance.dashboard.subtitle", { defaultValue: "Manage your instance" })}
        secondaryActions={[
          {
            label: activeAction === "refresh" ? "Refreshing…" : t("button.refresh", { defaultValue: "Refresh" }),
            icon: <RefreshCw className={`h-4 w-4 ${activeAction === "refresh" ? "animate-spin" : ""}`} />,
            onClick: handleReload,
            disabled: activeAction !== null,
          },
          {
            label: activeAction === "restart" ? "Restarting…" : t("instance.dashboard.button.restart", { defaultValue: "Restart" }),
            icon: <Power className="h-4 w-4" />,
            onClick: () => handleRestart(instance.name),
            disabled: activeAction !== null,
          },
          ...(connected
            ? [
                {
                  label: activeAction === "disconnect" ? "Disconnecting…" : t("instance.dashboard.button.disconnect", { defaultValue: "Disconnect" }),
                  icon: <LogOut className="h-4 w-4" />,
                  onClick: () => handleLogout(instance.name),
                  variant: "destructive" as const,
                  disabled: activeAction !== null,
                },
              ]
            : []),
          ...(isGo && connected
            ? [
                {
                  label: t("instance.dashboard.button.sendMessage", { defaultValue: "Send message" }),
                  icon: <Send className="h-4 w-4" />,
                  onClick: () => setGoSendOpen(true),
                  variant: "default" as const,
                },
              ]
            : []),
        ]}
      />

      <div className="flex flex-col gap-6">
        <Card className="border-sidebar-border bg-sidebar">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {instance.profilePicUrl && (
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={instance.profilePicUrl} alt={instance.name} />
                  </Avatar>
                )}
                <div>
                  <CardTitle className="break-all">{instance.profileName || instance.name}</CardTitle>
                  {instance.ownerJid && (
                    <p className="mt-1 break-all text-xs text-muted-foreground">{instance.ownerJid.split("@")[0]}</p>
                  )}
                </div>
              </div>
              <div className="shrink-0 space-y-1">
                {isBaileys && <p className="text-xs text-muted-foreground">{runtimeCopy.storedState}</p>}
                {isBaileys && !["open", "connecting", "close", "closed"].includes(instance.connectionStatus)
                  ? <span className="text-sm">{runtimeCopy.unknown}</span>
                  : <InstanceStatus status={instance.connectionStatus} />}
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-start space-y-4">
            <div className="w-full">
              <InstanceToken token={instance.token} />
            </div>
            <InstanceProvisioning instance={instance} hasToken={!!instance.token} isGo={isGo} />

            {isBaileys && currentInstance && <InstanceRuntimeStatus snapshot={runtimeSnapshot}
              reading={canReadRuntime && runtime.isFetching} canRead={canReadRuntime}
              readAt={runtimeSnapshot ? runtime.dataUpdatedAt : null}
              onRefresh={() => { runtime.refetch().catch(() => undefined); }} />}

            {isGo && !connected && (
              <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
                <AlertTitle className="text-lg font-bold tracking-wide">{t("instance.dashboard.alert")}</AlertTitle>
                <Button onClick={() => setGoQrOpen(true)}>
                  <QrCode className="mr-2 h-4 w-4" />
                  {t("instance.dashboard.button.qrcode.label")}
                </Button>
                <GoQrCodeModal open={goQrOpen} onOpenChange={setGoQrOpen} />
              </Alert>
            )}
            {!isGo && !connected && currentInstance && (setupBlocked || !runtime.scope || (isBaileys && !runtime.identityVerified)) &&
              <p className="w-full rounded-md border p-3 text-sm text-foreground" role="status" data-runtime-setup-blocked>
                {setupBlocked ? runtimeCopy.setupBlocked : !runtime.scope ? runtimeCopy.setupUnavailable : runtimeCopy.setupIdentityUnknown}
              </p>}
            {!isGo && currentInstance && <InstanceConnectionSetup key={instance.id + ":" + instance.name + ":" + runtime.scope}
              instanceName={instance.name} showSetup={!connected}
              canConnect={!connected && !setupBlocked && !!runtime.scope && (!isBaileys || runtime.identityVerified)}
              canPair={!!instance.number} isBaileys={isBaileys}
              qrColor={qrCodeColor} evidence={runtimeSnapshot?.baileys ?? null}
              onConnect={connectExisting} onRefresh={refreshConnection} />}
          </CardContent>
          <CardFooter />
        </Card>

        {isGo && <GoSendMessageModal open={goSendOpen} onOpenChange={setGoSendOpen} />}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="border-sidebar-border bg-sidebar">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <CircleUser size="18" />
                {t("instance.dashboard.contacts")}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{numberFormatter.format(stats.contacts)}</CardContent>
          </Card>
          <Card className="border-sidebar-border bg-sidebar">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <UsersRound size="18" />
                {t("instance.dashboard.chats")}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{numberFormatter.format(stats.chats)}</CardContent>
          </Card>
          <Card className="border-sidebar-border bg-sidebar">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <MessageCircle size="18" />
                {t("instance.dashboard.messages")}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{numberFormatter.format(stats.messages)}</CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}

export { DashboardInstance };
