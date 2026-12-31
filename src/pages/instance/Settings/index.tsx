import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { z } from "zod";

import { Button } from "@evoapi/design-system/button";
import { Form, FormInput, FormSwitch } from "@/components/ui/form";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Separator } from "@evoapi/design-system/separator";
import { Textarea } from "@/components/ui/textarea";
import { ArchiveSettings } from "./ArchiveSettings";
import { TemplateAssignments } from "./TemplateAssignments";

import { useInstance } from "@/contexts/InstanceContext";

import { useManageInstance } from "@/lib/queries/instance/manageInstance";
import { useFetchSettings } from "@/lib/queries/instance/settingsFind";

import { Settings as SettingsType } from "@/types/evolution.types";

import { MistakesGeneratorFields } from "@/components/settings/MistakesGeneratorFields";
import { mistakesFields, mistakesBounds, mistakesBoundsError, mistakesFieldsChanged, readMistakesFields, serializeMistakesFields } from "@/lib/mistakes-settings";

const FormSchema = z.object({
  rejectCall: z.boolean(),
  msgCall: z.string().optional(),
  groupsIgnore: z.boolean(),
  alwaysOnline: z.boolean(),
  readMessages: z.boolean(),
  syncFullHistory: z.boolean(),
  readStatus: z.boolean(),
  ...mistakesFields,
}).refine(mistakesBounds, mistakesBoundsError);

function Settings() {
  const { t, i18n } = useTranslation();
  const language = i18n.language.toLowerCase().split("-")[0];
  const tr = (en: string, he: string, el: string) => language === "he" ? he : language === "el" ? el : en;
  const [updating, setUpdating] = useState(false);

  const { instance } = useInstance();
  const { updateSettings } = useManageInstance();
  const { data: settings, isLoading: loading, isError: settingsError, isFetching: fetching, refetch } = useFetchSettings({
    instanceName: instance?.name,
    token: instance?.token,
  });
  const hasSettings = settings != null && [settings.rejectCall, settings.groupsIgnore, settings.alwaysOnline, settings.readMessages, settings.readStatus, settings.syncFullHistory].every(value => typeof value === "boolean");

  const form = useForm<z.input<typeof FormSchema>, unknown, z.output<typeof FormSchema>>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      rejectCall: false,
      msgCall: "",
      groupsIgnore: false,
      alwaysOnline: false,
      readMessages: false,
      syncFullHistory: false,
      readStatus: false,
      ...readMistakesFields(),
    },
  });

  useEffect(() => {
    if (settings && hasSettings && !settingsError) {
      form.reset({
        rejectCall: settings.rejectCall,
        msgCall: settings.msgCall || "",
        groupsIgnore: settings.groupsIgnore,
        alwaysOnline: settings.alwaysOnline,
        readMessages: settings.readMessages,
        syncFullHistory: settings.syncFullHistory,
        readStatus: settings.readStatus,
        ...readMistakesFields(settings.mistakesGenerator),
      });
    }
  }, [form, settings, hasSettings, settingsError]);

  const onSubmit = async (data: z.infer<typeof FormSchema>) => {
    try {
      if (!instance || !instance.name || !settings || !hasSettings || settingsError) {
        throw new Error("Current instance settings are unavailable");
      }

      setUpdating(true);
      const settingData: SettingsType = {
        rejectCall: data.rejectCall,
        msgCall: data.msgCall,
        groupsIgnore: data.groupsIgnore,
        alwaysOnline: data.alwaysOnline,
        readMessages: data.readMessages,
        syncFullHistory: data.syncFullHistory,
        readStatus: data.readStatus,
        // Unedited cache/safety and mistakes settings are omitted: the API
        // preserves omitted fields and refreshes the runtime from the persisted row.
        ...(mistakesFieldsChanged(data, settings?.mistakesGenerator)
          ? { mistakesGenerator: serializeMistakesFields(data, settings?.mistakesGenerator) }
          : {}),
      };
      await updateSettings({
        instanceName: instance.name,
        token: instance.token,
        data: settingData,
      });
      toast.success(t("settings.toast.success"));
    } catch (error) {
      console.error(t("settings.toast.success"), error);
      toast.error(t("settings.toast.error"));
    } finally {
      setUpdating(false);
    }
  };

  const fields = [
    {
      name: "groupsIgnore",
      label: t("settings.form.groupsIgnore.label"),
      description: t("settings.form.groupsIgnore.description"),
    },
    {
      name: "alwaysOnline",
      label: t("settings.form.alwaysOnline.label"),
      description: t("settings.form.alwaysOnline.description"),
    },
    {
      name: "readMessages",
      label: t("settings.form.readMessages.label"),
      description: t("settings.form.readMessages.description"),
    },
    {
      name: "syncFullHistory",
      label: t("settings.form.syncFullHistory.label"),
      description: t("settings.form.syncFullHistory.description"),
    },
    {
      name: "readStatus",
      label: t("settings.form.readStatus.label"),
      description: t("settings.form.readStatus.description"),
    },
  ];

  const isRejectCall = form.watch("rejectCall");

  if (loading || !instance) {
    return <LoadingSpinner />;
  }
  if (!hasSettings || settingsError) {
    return <>
      <TemplateAssignments />
      <div className="my-6 space-y-3 rounded-md border p-4">
        <p role="alert">{tr("Current settings could not be loaded. Nothing can be saved until they are available.", "לא ניתן לטעון את ההגדרות הנוכחיות. לא ניתן לשמור שינויים עד שהן יהיו זמינות.", "Δεν ήταν δυνατή η φόρτωση των τρεχουσών ρυθμίσεων. Δεν μπορούν να αποθηκευτούν αλλαγές μέχρι να είναι διαθέσιμες.")}</p>
        <Button type="button" className="min-h-11" disabled={fetching} onClick={() => void refetch()}>{tr("Retry loading settings", "ניסיון נוסף לטעינת ההגדרות", "Νέα προσπάθεια φόρτωσης ρυθμίσεων")}</Button>
      </div>
      {instance.name && <ArchiveSettings instanceName={instance.name} />}
    </>;
  }

  return (
    <>
      <TemplateAssignments />
      <div className="h-6" />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="w-full space-y-6">
          <div>
            <h3 className="mb-1 text-lg font-medium">{t("settings.title")}</h3>
            <Separator className="my-4" />
            <div className="mx-4 space-y-2 divide-y">
              <div className="flex flex-col p-4">
                <FormSwitch name="rejectCall" label={t("settings.form.rejectCall.label")} className="w-full justify-between" helper={t("settings.form.rejectCall.description")} />
                {isRejectCall && (
                  <div className="mr-16 mt-2">
                    <FormInput name="msgCall">
                      <Textarea placeholder={t("settings.form.msgCall.description")} />
                    </FormInput>
                  </div>
                )}
              </div>
              {fields.map((field) => (
                <div className="flex p-4" key={field.name}>
                  <FormSwitch name={field.name} label={field.label} className="w-full justify-between" helper={field.description} />
                </div>
              ))}
              <div className="space-y-4 p-4">
                <h4 className="font-medium">{tr("Mistakes generator", "מחולל שגיאות הקלדה", "Γεννήτρια λαθών πληκτρολόγησης")}</h4>
                <MistakesGeneratorFields settings={settings?.mistakesGenerator} />
              </div>
              <div className="flex justify-end pt-6">
                <Button type="submit" disabled={updating || !hasSettings || settingsError}>
                  {updating ? t("settings.button.saving") : t("settings.button.save")}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </Form>
      {instance?.name && <ArchiveSettings instanceName={instance.name} />}
    </>
  );
}

export { Settings };
