import "@evoapi/design-system/styles";
import "../../src/index.css";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { SettingsTemplateForm } from "../../src/pages/SettingsTemplates/SettingsTemplateForm";
import type { SettingsTemplate, TemplateSettings } from "../../src/lib/queries/settingsTemplates";
import { templateTargetOptions } from "../../src/lib/template-targets";

const template: SettingsTemplate = {
  id: "fixture-only",
  name: "Synthetic template",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  settings: {
    mistakesGenerator: { enabled: false, minLetters: 2, maxLetters: 3, probability: 0 },
    automationSafety: { enabled: false, typing: { enabled: false, minMs: 1200, maxMs: 1800 }, rateLimit: { instancePerHour: 7, minimumIntervalMs: 900 } },
  },
};
function Fixture() {
  const [saved, setSaved] = useState<{ name: string; settings: TemplateSettings } | null>(null);
  const [instanceId, setInstanceId] = useState("");
  const targets = templateTargetOptions([
    { instanceId: "a", remoteJid: "123@s.whatsapp.net", pushName: "Alice" },
    { instanceId: "a", remoteJid: "789@g.us", pushName: "Community" },
    { instanceId: "b", remoteJid: "999@lid", pushName: "Other instance" },
  ], instanceId);
  return (
    <main className="mx-auto max-w-5xl p-4">
      <SettingsTemplateForm template={template} busy={false} onCancel={() => {}} onSave={async (value) => { setSaved(value); }}
        lookup={{ instances: [{id:"a", name:"Fixture A"},{id:"b",name:"Fixture B"}], instanceId,
          onInstanceChange: setInstanceId, targets, loading:false, failed:false,
          methods: instanceId === "a" ? ["groupMetadata","onWhatsApp"] : instanceId === "b" ? ["onWhatsApp"] : [] }} />
      <pre data-testid="saved">{saved ? JSON.stringify(saved) : ""}</pre>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
