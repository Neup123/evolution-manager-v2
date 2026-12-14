export type TemplateTargetScope = "group" | "contact";
export type TemplateTargetOption = { id: string; name: string; label: string; scope: TemplateTargetScope };

export function targetScope(value: string): TemplateTargetScope | undefined {
  const id = value.trim().toLowerCase();
  if (/^[^@\s]+@g\.us$/.test(id)) return "group";
  if (/^[^@\s]+@(s\.whatsapp\.net|lid|hosted|hosted\.lid|c\.us)$/.test(id)) return "contact";
  return undefined;
}

export function targetLabel(id: string, name = "") {
  const clean = name.trim();
  if (clean && clean.toLowerCase() !== id.toLowerCase()) return clean;
  if (/^\d+@(s\.whatsapp\.net|c\.us)$/.test(id)) return "+" + id.split("@")[0];
  return targetScope(id) === "group" ? "Unnamed group" : "Unknown contact";
}

export function templateTargetOptions(rows: unknown, instanceId: string): TemplateTargetOption[] {
  if (!Array.isArray(rows)) throw new Error("Invalid saved contact list");
  const unique = new Map<string, TemplateTargetOption>();
  for (const row of rows) {
    if (!row || row.instanceId !== instanceId || typeof row.remoteJid !== "string") continue;
    const id = row.remoteJid.trim().toLowerCase();
    const scope = targetScope(id);
    if (!scope) continue;
    const name = typeof row.pushName === "string" ? row.pushName.trim() : "";
    const old = unique.get(id);
    if (!old || (!old.name && name)) unique.set(id, { id, name, label: targetLabel(id, name), scope });
  }
  return [...unique.values()].sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

export function filterTemplateTargets(options: TemplateTargetOption[], scope: TemplateTargetScope, query: string) {
  const text = query.trim().toLocaleLowerCase();
  const phone = /^[+\d\s().-]+$/.test(text) ? text.replace(/\D/g, "") : "";
  return options.filter(option => option.scope === scope && (
    !text || option.label.toLocaleLowerCase().includes(text) || option.id.includes(text) ||
    (!!phone && /^\d+@(s\.whatsapp\.net|c\.us)$/.test(option.id) && option.id.split("@")[0].includes(phone))
  ));
}

// Prefer a human label. Show the real phone where available and the exact
// technical identity only when it is the only way to distinguish a target.
export function targetDisplayLabel(id: string, options: TemplateTargetOption[]) {
  const cleanId = id.trim().toLowerCase();
  const option = options.find(item => item.id === cleanId);
  const label = option?.label ?? targetLabel(cleanId);
  if (/^\d+@(s\.whatsapp\.net|c\.us)$/.test(cleanId)) {
    const phone = targetLabel(cleanId);
    return label === phone ? phone : label + " · " + phone;
  }
  const knownName = option?.name && option.name.toLowerCase() !== cleanId;
  const ambiguous = options.some(item => item.id !== cleanId && item.scope === targetScope(cleanId) && item.label.toLocaleLowerCase() === label.toLocaleLowerCase());
  return knownName && !ambiguous ? label : label + " · " + cleanId;
}

export function isTemplateTimeZone(value: string) {
  if (!value || value !== value.trim() || /^[+-]/.test(value)) return false;
  try {
    return !!new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return false;
  }
}

// Keep the browser's real IANA list and any existing valid alias; never guess a zone.
export function templateTimeZones(current: string) {
  const supported = (Intl as typeof Intl & { supportedValuesOf?: (key: "timeZone") => string[] }).supportedValuesOf?.("timeZone") ?? [];
  const alias = isTemplateTimeZone(current) ? current : "";
  return [...new Set(["UTC", Intl.DateTimeFormat().resolvedOptions().timeZone, ...supported, alias].filter(Boolean))].sort();
}
