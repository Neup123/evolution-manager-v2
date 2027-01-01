import { zodResolver } from "@hookform/resolvers/zod";
import { Separator } from "@radix-ui/react-dropdown-menu";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { z } from "zod";

import { Button } from "@evoapi/design-system/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@evoapi/design-system/collapsible";
import { Switch } from "@evoapi/design-system/switch";
import { Form, FormControl, FormField, FormInput, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useInstance } from "@/contexts/InstanceContext";
import { getProvider } from "@/lib/queries/token";
import { useFetchWebhook } from "@/lib/queries/webhook/fetchWebhook";
import { GO_WEBHOOK_EVENTS } from "@/lib/events/event-catalog";

import { EventSettingsEditor } from "../EventSettingsEditor";
import { useManageWebhook } from "@/lib/queries/webhook/manageWebhook";
import { cn } from "@/lib/utils";
import { Webhook as WebhookType } from "@/types/evolution.types";

const WebhookSchema = z.object({
  name: z.string().trim().min(1, "Enter a webhook name").max(100),
  enabled: z.boolean(),
  url: z.string().url("Enter a valid HTTP or HTTPS URL"),
  events: z.array(z.string()),
  base64: z.boolean(),
  byEvents: z.boolean(),
});
const FormSchema = z.object({ webhooks: z.array(WebhookSchema).min(1) });
type FormSchemaType = z.infer<typeof FormSchema>;

const emptyWebhook = (number = 1): z.infer<typeof WebhookSchema> => ({ name: `Webhook ${number}`, enabled: true, url: "", events: [], base64: false, byEvents: false });

const GO_EVENTS = [...GO_WEBHOOK_EVENTS];

// Separate Go contract intentionally retained, including its legacy event IDs.
function GoWebhook() {
  const { t } = useTranslation();
  const { instance } = useInstance();
  const [loading, setLoading] = useState(false);
  const [openWebhook, setOpenWebhook] = useState<number | null>(null);
  const { createWebhook } = useManageWebhook();
  const { data: legacyWebhook } = useFetchWebhook({ instanceName: instance?.name, token: instance?.token, enabled: true });
  const form = useForm<z.input<typeof FormSchema>, unknown, z.output<typeof FormSchema>>({ resolver: zodResolver(FormSchema), defaultValues: { webhooks: [emptyWebhook()] } });
  const destinations = useFieldArray({ control: form.control, name: "webhooks" });
  const webhookValues = form.watch("webhooks");

  useEffect(() => {
    const values = legacyWebhook ? [legacyWebhook] : [];
    if (!values.length) return;
    form.reset({ webhooks: values.map((webhook, index) => ({
      name: webhook.name?.trim() || `Webhook ${index + 1}`,
      enabled: webhook.enabled,
      url: webhook.url,
      events: webhook.events ?? [],
      base64: webhook.webhookBase64,
      byEvents: webhook.webhookByEvents,
    })) });
  }, [form, legacyWebhook]);

  const onSubmit = async ({ webhooks: values }: FormSchemaType) => {
    if (!instance) return;
    setLoading(true);
    try {
      const data: WebhookType[] = values.map((webhook) => ({ ...webhook }));
      await createWebhook({ instanceName: instance.name, token: instance.token, data: data[0] });
      toast.success(t("webhook.toast.success"));
    } catch {
      toast.error(t("webhook.toast.error"));
    } finally {
      setLoading(false);
    }
  };

  const events = GO_EVENTS;
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="w-full space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="mb-1 text-lg font-medium">{t("webhook.title")}</h3>
          </div>
        </div>
        <Separator className="my-4" />
        <div className="space-y-6">
          {destinations.fields.map((destination, index) => {
            const value = webhookValues[index];
            return (
            <Collapsible key={destination.id} open={openWebhook === index} onOpenChange={(open) => setOpenWebhook(open ? index : null)}>
              <section className="rounded-lg border shadow-sm">
                <div className="flex items-center gap-2 p-4">
                  <CollapsibleTrigger asChild>
                    <button type="button" className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{value?.name || `Webhook ${index + 1}`}</span>
                        <span className="block truncate text-xs text-muted-foreground">{value?.enabled ? t("webhook.status.enabled") : t("webhook.status.disabled")} · {value?.events.length ?? 0} {t("webhook.status.events")}</span>
                      </span>
                      <ChevronDown className={cn("size-4 shrink-0 transition-transform", openWebhook === index && "rotate-180")} />
                    </button>
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent>
                  <div className="space-y-3 border-t p-4">
                <FormInput name={`webhooks.${index}.url`} label={t("webhook.form.url.label")}><Input placeholder="https://automation.example/webhook/whatsapp" /></FormInput>
                {value?.url.includes("/webhook-test/") && <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">{t("webhook.form.url.n8nTestWarning")}</div>}
                <div className="flex flex-wrap justify-between gap-2 pt-3">
                  <Button variant="outline" type="button" onClick={() => form.setValue(`webhooks.${index}.events`, events)}>{t("button.markAll")}</Button>
                  <Button variant="outline" type="button" onClick={() => form.setValue(`webhooks.${index}.events`, [])}>{t("button.unMarkAll")}</Button>
                </div>
                <FormField control={form.control} name={`webhooks.${index}.events`} render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel className="my-2 text-lg">{t("webhook.form.events.label")} ({field.value.length} selected)</FormLabel>
                    <FormControl>
                      <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
                        {events.map((event) => (
                          <div key={event} className="flex items-center justify-between gap-3 border-t pt-3">
                            <FormLabel className={cn("break-all text-xs", field.value.includes(event) ? "text-foreground" : "text-muted-foreground")}>{event}</FormLabel>
                            <Switch checked={field.value.includes(event)} onCheckedChange={(checked) => field.onChange(checked ? [...field.value, event] : field.value.filter((item) => item !== event))} />
                          </div>
                        ))}
                      </div>
                    </FormControl>
                  </FormItem>
                )} />
                  </div>
                </CollapsibleContent>
              </section>
            </Collapsible>
          )})}
        </div>
        <div className="flex justify-end pt-2"><Button type="submit" disabled={loading}>{loading ? t("webhook.button.saving") : t("webhook.button.save")}</Button></div>
      </form>
    </Form>
  );
}

function Webhook() {
  return getProvider() === "go" ? <GoWebhook /> : <EventSettingsEditor kind="webhook" />;
}

export { Webhook };
