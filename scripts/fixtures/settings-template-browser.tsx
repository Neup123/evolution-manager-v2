import "@evoapi/design-system/styles";
import "../../src/index.css";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { SettingsTemplateForm } from "../../src/pages/SettingsTemplates/SettingsTemplateForm";
import type { SettingsTemplate, TemplateSettings } from "../../src/lib/queries/settingsTemplates";

const template: SettingsTemplate = {
  id: "fixture-only",
  name: "Synthetic template",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  settings: {
    mistakesGenerator: { enabled: false, minLetters: 2, maxLetters: 3, probability: 0 },
    automationSafety: { enabled: true },
  },
};
function Fixture() {
  const [saved, setSaved] = useState<{ name: string; settings: TemplateSettings } | null>(null);
  return (
    <main className="mx-auto max-w-5xl p-4">
      <SettingsTemplateForm template={template} busy={false} onCancel={() => {}} onSave={async (value) => { setSaved(value); }} />
      <pre data-testid="saved">{saved ? JSON.stringify(saved) : ""}</pre>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
