import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const modules = [
  "src/lib/events/event-catalog.ts", "src/lib/events/event-settings.ts", "src/lib/queries/token.ts",
  "src/lib/queries/instance/scoped-request.ts", "src/lib/queries/instance/event-settings.ts",
];

// Exact admitted post-create EventController.events / Events enum at API
// 6d59d799; no dynamic provider reads, producer or integration execution.
const expectedIds = `
APPLICATION_STARTUP QRCODE_UPDATED MESSAGES_SET MESSAGES_UPSERT MESSAGES_EDITED MESSAGES_UPDATE MESSAGES_DELETE
SEND_MESSAGE SEND_MESSAGE_UPDATE CONTACTS_SET CONTACTS_UPSERT CONTACTS_UPDATE PRESENCE_UPDATE CHATS_SET CHATS_UPSERT
CHATS_UPDATE CHATS_DELETE GROUPS_UPSERT GROUPS_UPDATE GROUP_PARTICIPANTS_UPDATE CONNECTION_UPDATE LABELS_EDIT
LABELS_ASSOCIATION CALL TYPEBOT_START TYPEBOT_CHANGE_STATUS REMOVE_INSTANCE LOGOUT_INSTANCE INSTANCE_CREATE
INSTANCE_DELETE STATUS_INSTANCE CREDS_UPDATE MESSAGING_HISTORY_SET MESSAGING_HISTORY_STATUS LID_MAPPING_UPDATE
MESSAGES_MEDIA_UPDATE MESSAGES_REACTION MESSAGE_RECEIPT_UPDATE GROUP_JOIN_REQUEST GROUP_MEMBER_TAG_UPDATE BLOCKLIST_SET
BLOCKLIST_UPDATE NEWSLETTER_REACTION NEWSLETTER_VIEW NEWSLETTER_PARTICIPANTS_UPDATE NEWSLETTER_SETTINGS_UPDATE
MESSAGE_CAPPING_UPDATE CHATS_LOCK SETTINGS_UPDATE
`.trim().split(/\s+/);

function transpile(directory, source) {
  const path = join(root, source);
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), {
    fileName: path, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
      moduleResolution: ts.ModuleResolutionKind.Node10, esModuleInterop: true, isolatedModules: true },
  });
  assert.deepStrictEqual((compiled.diagnostics || []).filter((d) => d.category === ts.DiagnosticCategory.Error)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n")), [], source);
  const target = join(directory, source.replace(/\.ts$/, ".js"));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, compiled.outputText);
}

test("event subscription parity: exact catalog, deliberate selection and verified scoped saves", async () => {
  const directory = mkdtempSync(join(root, ".event-subscription-smoke-"));
  const oldFetch = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  try {
    writeFileSync(join(directory, "package.json"), '{"type":"commonjs"}\n');
    for (const source of modules) transpile(directory, source);
    const catalog = require(join(directory, "src/lib/events/event-catalog.js"));
    const model = require(join(directory, "src/lib/events/event-settings.js"));
    const adapter = require(join(directory, "src/lib/queries/instance/event-settings.js"));

    assert.equal(catalog.EVENT_CATALOG.length, 49);
    assert.deepEqual(catalog.EVENT_CATALOG.map((item) => item.id).sort(), [...expectedIds].sort());
    assert.equal(catalog.eventDescriptor("GROUP_UPDATE"), undefined);
    assert.equal(catalog.visibleLegacyId("GROUP_UPDATE"), "GROUP_UPDATE");
    assert.equal(catalog.visibleLegacyId("SYNTHETIC_UNKNOWN_VALUE"), null);
    assert.equal(catalog.GO_WEBHOOK_EVENTS.length, 14);
    for (const item of catalog.EVENT_CATALOG) {
      for (const lang of ["en", "he", "el"]) assert.ok(item.labels[lang].trim());
    }
    assert.equal(catalog.eventLocale("he-IL"), "he");
    assert.equal(catalog.eventLocale("el-GR"), "el");
    assert.deepEqual(catalog.eventSettingsCopy("unrecognized"), catalog.eventSettingsCopy("en"));
    for (const id of ["QRCODE_UPDATED", "MESSAGING_HISTORY_SET", "SETTINGS_UPDATE", "LID_MAPPING_UPDATE", "BLOCKLIST_UPDATE"]) {
      assert.equal(catalog.eventDescriptor(id).tier, "restricted");
      assert.deepEqual(catalog.chooseEvent([], id, true, true), []);
    }
    for (const id of ["CREDS_UPDATE", "MESSAGES_UPSERT", "GROUPS_UPDATE"]) {
      assert.equal(catalog.eventDescriptor(id).tier, "explicit");
      assert.deepEqual(catalog.chooseEvent([], id, true, false), []);
      assert.deepEqual(catalog.chooseEvent([], id, true, true), [id]);
    }
    const originalEvents = ["QRCODE_UPDATED", "GROUP_UPDATE", "MESSAGES_UPSERT"];
    const bulk = catalog.setRoutineEvents(originalEvents, true);
    assert.deepEqual(bulk.slice(0, originalEvents.length), originalEvents);
    assert.deepEqual(bulk.slice(originalEvents.length).sort(), ["INSTANCE_CREATE", "INSTANCE_DELETE", "LOGOUT_INSTANCE", "REMOVE_INSTANCE"]);
    assert.deepEqual(catalog.setRoutineEvents(bulk, false), originalEvents);
    assert.deepEqual(catalog.removeStoredEvent(originalEvents, "GROUP_UPDATE", false), originalEvents);
    assert.deepEqual(catalog.removeStoredEvent(originalEvents, "GROUP_UPDATE", true), ["QRCODE_UPDATED", "MESSAGES_UPSERT"]);
    assert.deepEqual(catalog.removeStoredEvent(originalEvents, "QRCODE_UPDATED", false), originalEvents);
    const blank = { enabled: false, events: [] };
    const active = { enabled: true, events: ["MESSAGES_UPSERT"] };
    assert.equal(catalog.selectionIssue({ enabled: true, events: [] }, blank, false), "allWarning");
    assert.equal(catalog.selectionIssue({ enabled: false, events: [] }, active, false), "confirmClear");
    assert.deepEqual(catalog.eventPayload({ enabled: false, events: [] }, active, true), blank);
    assert.equal(catalog.selectionIssue(active, blank, false), "sensitiveWarning");
    assert.deepEqual(catalog.eventPayload(active, blank, false, ["MESSAGES_UPSERT"]), active);
    assert.equal(catalog.selectionIssue({ enabled: true, events: ["QRCODE_UPDATED"] }, blank, false), "restrictedWarning");

    const scope = {
      marker: Symbol("synthetic-owner"), integration: "WHATSAPP-BAILEYS",
      identity: { baseURL: "https://synthetic.invalid/evolution/", accountToken: "SYNTHETIC_ACCOUNT_KEY",
        instanceId: "synthetic-instance", instanceName: "Synthetic Sender", instanceToken: "SYNTHETIC_INSTANCE_KEY" },
    };
    const signal = new AbortController().signal;
    const instanceId = scope.identity.instanceId;
    const headers = { Authorization: "SYNTHETIC_OPAQUE_HEADER_VALUE", jwt_key: "SYNTHETIC_OPAQUE_JWT" };
    const savedRows = [
      { id: "stored-a", instanceId, name: null, enabled: true, url: "https://destination.invalid/one",
        events: [...originalEvents], webhookBase64: true, webhookByEvents: true, headers },
      { id: "stored-b", instanceId, name: "Second destination", enabled: false, url: "https://destination.invalid/two",
        events: [], webhookBase64: false, webhookByEvents: false, headers: null },
    ];
    const legacyRow = { ...savedRows[0], id: "legacy-first" };
    delete legacyRow.name;
    const stored = model.withLegacyWebhookMirror(model.parseEventSettings("webhook", instanceId, savedRows), instanceId, legacyRow);
    assert.ok(stored);
    const projection = model.publicEventSettings(stored);
    assert.equal(projection.destinations[0].name, "");
    assert.equal(projection.destinations[0].hasHeaders, true);
    assert.ok(!JSON.stringify(projection).includes("SYNTHETIC_OPAQUE"));
    assert.ok(!JSON.stringify(projection).includes("Authorization"));
    assert.equal(model.parseEventSettings("webhook", "foreign", savedRows), null);
    const originalDraft = { kind: "webhook", destinations: projection.destinations.map((row) => ({
      draft: row, clearConfirmed: false, reviewedEvents: [], destinationReviewed: false,
    })) };
    assert.equal(model.planEventSave("webhook", stored, originalDraft).issue, "legacyWarning");
    const reviewed = catalog.chooseEvent(catalog.removeStoredEvent(originalEvents, "GROUP_UPDATE", true), "GROUPS_UPDATE", true, true);
    const plannedDraft = { kind: "webhook", destinations: [
      { draft: { ...projection.destinations[0], events: reviewed }, clearConfirmed: false, reviewedEvents: ["GROUPS_UPDATE"], destinationReviewed: false },
      originalDraft.destinations[1],
    ] };
    const plan = model.planEventSave("webhook", stored, plannedDraft);
    assert.equal(plan.issue, null);
    assert.deepEqual(plan.body.webhooks[0].headers, headers);
    assert.equal(Object.hasOwn(plan.body.webhooks[0], "name"), false);
    assert.equal(Object.hasOwn(plan.body.webhooks[1], "headers"), false);
    assert.deepEqual(plan.body.webhooks[0].events, ["QRCODE_UPDATED", "MESSAGES_UPSERT", "GROUPS_UPDATE"]);
    assert.equal(plan.body.webhooks[0].base64, true);
    assert.equal(plan.body.webhooks[0].byEvents, true);
    assert.equal(model.planEventSave("webhook", stored, { kind: "webhook", destinations: [plannedDraft.destinations[1]] }).issue, "mirrorUnavailable");
    const withFirst = (patch, destinationReviewed = true) => ({ kind: "webhook", destinations: [
      { ...plannedDraft.destinations[0], draft: { ...plannedDraft.destinations[0].draft, ...patch }, destinationReviewed },
      plannedDraft.destinations[1],
    ] });
    assert.equal(model.planEventSave("webhook", stored, withFirst({ url: "https://different.invalid/webhook" })).issue, "headerTargetWarning");
    assert.equal(model.planEventSave("webhook", stored, withFirst({ byEvents: false })).issue, "headerTargetWarning");
    const noHeaderRows = [{ ...savedRows[0], headers: null, webhookBase64: false, events: ["MESSAGES_UPSERT"] }, savedRows[1]];
    const noHeader = model.withLegacyWebhookMirror(model.parseEventSettings("webhook", instanceId, noHeaderRows), instanceId,
      { ...legacyRow, headers: null, webhookBase64: false, events: ["MESSAGES_UPSERT"] });
    assert.equal(model.planEventSave("webhook", noHeader, withFirst({
      url: "https://different.invalid/webhook", events: ["MESSAGES_UPSERT"], base64: false,
    })).issue, "destinationSensitive");
    assert.equal(model.planEventSave("webhook", noHeader, withFirst({ events: ["MESSAGES_UPSERT"], base64: true })).issue, "destinationSensitive");
    const routine = { ...withFirst({ events: ["INSTANCE_CREATE"], base64: false }, false), destinations: [
      { ...plannedDraft.destinations[0], draft: { ...plannedDraft.destinations[0].draft, events: ["INSTANCE_CREATE"], base64: false }, destinationReviewed: false },
      { ...plannedDraft.destinations[1], draft: { ...plannedDraft.destinations[1].draft, enabled: true, events: ["INSTANCE_CREATE"] }, destinationReviewed: false },
    ] };
    assert.equal(model.planEventSave("webhook", noHeader, routine).issue, "destinationReviewWarning");
    routine.destinations[1].destinationReviewed = true;
    assert.equal(model.planEventSave("webhook", noHeader, routine).issue, null);
    assert.equal(model.planEventSave("webhook", model.parseEventSettings("webhook", instanceId, savedRows), plannedDraft).issue, "mirrorUnavailable");
    const mismatchedMirror = model.withLegacyWebhookMirror(model.parseEventSettings("webhook", instanceId, savedRows), instanceId,
      { ...legacyRow, url: "https://old-mirror.invalid" });
    assert.equal(model.planEventSave("webhook", mismatchedMirror, plannedDraft).issue, "mirrorUnavailable");
    const staleHeaderMirror = model.withLegacyWebhookMirror(model.parseEventSettings("webhook", instanceId, noHeaderRows), instanceId,
      { ...legacyRow, webhookBase64: false, events: ["MESSAGES_UPSERT"] });
    assert.equal(model.planEventSave("webhook", staleHeaderMirror, withFirst({
      url: "https://different.invalid/webhook", events: ["INSTANCE_CREATE"], base64: false,
    })).issue, "mirrorUnavailable");
    const { headers: omitted, ...missingHeader } = savedRows[0];
    assert.deepEqual(omitted, headers);
    const incomplete = model.parseEventSettings("webhook", instanceId, [missingHeader, savedRows[1]]);
    assert.equal(model.planEventSave("webhook", incomplete, plannedDraft).issue, "headerUnavailable");
    const blankNameRows = [{ ...savedRows[0], name: "", events: reviewed }, savedRows[1]];
    const blankName = model.parseEventSettings("webhook", instanceId, blankNameRows);
    assert.equal(model.planEventSave("webhook", blankName, plannedDraft).issue, "invalidDestination");
    for (const kind of ["websocket", "rabbitmq", "sqs"]) {
      const row = model.parseEventSettings(kind, instanceId, { id: "synthetic-settings", instanceId, ...active });
      const result = model.planEventSave(kind, row, { kind: "single", subscription: active, clearConfirmed: false, reviewedEvents: [] });
      assert.deepEqual(result.body, { [kind]: active });
      assert.equal(model.planEventSave(kind, row, { kind: "single", subscription: blank, clearConfirmed: false, reviewedEvents: [] }).issue, "confirmClear");
    }

    let current = true;
    let identityMatches = true;
    let liveRows = structuredClone(savedRows);
    let liveMirror = structuredClone(legacyRow);
    let inconsistentReadback = false;
    const writes = [];
    const reads = [];
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    Object.defineProperty(globalThis, "fetch", { configurable: true, value: async (target, init) => {
      const url = new URL(target);
      assert.equal(url.origin, "https://synthetic.invalid");
      assert.ok(url.pathname.startsWith("/evolution/"));
      assert.equal(init.redirect, "error");
      assert.equal(init.credentials, "omit");
      assert.equal(init.cache, "no-store");
      if (url.pathname === "/evolution/instance/fetchInstances") {
        assert.equal(init.method, "GET");
        assert.equal(init.headers.apikey, scope.identity.accountToken);
        assert.equal(url.searchParams.get("instanceId"), instanceId);
        return json([{ id: identityMatches ? instanceId : "foreign", name: scope.identity.instanceName,
          token: scope.identity.instanceToken, integration: scope.integration }]);
      }
      assert.equal(init.headers.apikey, scope.identity.instanceToken);
      assert.equal(url.search, "");
      if (init.method === "GET") {
        reads.push(url.pathname);
        if (url.pathname === "/evolution/webhook/find-all/Synthetic%20Sender") return json(liveRows);
        if (url.pathname === "/evolution/webhook/find/Synthetic%20Sender") return json(liveMirror);
        assert.ok(["websocket", "rabbitmq", "sqs"].some((kind) => url.pathname === `/evolution/${kind}/find/Synthetic%20Sender`));
        return json({ id: "synthetic-settings", instanceId, ...active });
      }
      assert.equal(init.method, "POST");
      assert.equal(url.pathname, "/evolution/webhook/set-many/Synthetic%20Sender");
      const body = JSON.parse(init.body);
      writes.push(body);
      liveRows = body.webhooks.map((row, index) => ({
        id: `replacement-${writes.length}-${index}`, instanceId, name: row.name ?? null, enabled: row.enabled,
        url: row.url, events: row.enabled ? row.events.length ? row.events : expectedIds : [],
        webhookBase64: row.base64, webhookByEvents: row.byEvents,
        headers: inconsistentReadback && index === 0 ? null : row.headers ?? null,
      }));
      const first = body.webhooks[0];
      liveMirror = { id: liveMirror?.id ?? "legacy-new", instanceId, enabled: first.enabled,
        url: first.url, events: first.enabled ? first.events : [], webhookBase64: first.base64, webhookByEvents: first.byEvents,
        headers: Object.hasOwn(first, "headers") ? first.headers : liveMirror?.headers ?? null };
      return json(liveRows, 201);
    } });
    const isCurrent = () => current;
    for (const kind of ["websocket", "rabbitmq", "sqs"]) {
      const read = await adapter.readCurrentEventSettings(kind, scope, signal, isCurrent);
      assert.deepEqual(model.publicEventSettings(read).subscription, active);
    }
    const baseline = await adapter.readCurrentEventSettings("webhook", scope, signal, isCurrent);
    assert.ok(model.sameEventSettings(stored, baseline, true));
    assert.equal(writes.length, 0);
    assert.equal((await adapter.saveCurrentEventSettings("webhook", scope, baseline, originalDraft, signal, isCurrent)).status, "held");
    identityMatches = false;
    assert.equal((await adapter.saveCurrentEventSettings("webhook", scope, baseline, plannedDraft, signal, isCurrent)).status, "unavailable");
    identityMatches = true;
    liveRows[1].url = "https://destination.invalid/someone-else-changed-it";
    assert.equal((await adapter.saveCurrentEventSettings("webhook", scope, baseline, plannedDraft, signal, isCurrent)).status, "changed");
    liveRows = structuredClone(savedRows);
    liveMirror.url = "https://legacy-changed.invalid";
    assert.equal((await adapter.saveCurrentEventSettings("webhook", scope, baseline, plannedDraft, signal, isCurrent)).status, "changed");
    liveMirror = structuredClone(legacyRow);
    current = false;
    assert.equal((await adapter.saveCurrentEventSettings("webhook", scope, baseline, plannedDraft, signal, isCurrent)).status, "unavailable");
    assert.equal(writes.length, 0);
    current = true;
    const accepted = await adapter.saveCurrentEventSettings("webhook", scope, baseline, plannedDraft, signal, isCurrent);
    assert.equal(accepted.status, "saved");
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0], plan.body);
    assert.ok(model.sameEventSettings(plan.expected, accepted.settings, false));
    assert.equal(model.sameEventSettings(baseline, accepted.settings, true), false);
    assert.ok(!JSON.stringify(model.publicEventSettings(accepted.settings)).includes("SYNTHETIC_OPAQUE"));
    const reread = model.publicEventSettings(accepted.settings);
    const nextDraft = { kind: "webhook", destinations: reread.destinations.map((row) => ({
      draft: { ...row, ...(row.sourceIndex === 0 ? { name: "Reviewed name" } : {}) }, clearConfirmed: false, reviewedEvents: [], destinationReviewed: false,
    })) };
    inconsistentReadback = true;
    assert.equal((await adapter.saveCurrentEventSettings("webhook", scope, accepted.settings, nextDraft, signal, isCurrent)).status, "unknown");
    assert.equal(writes.length, 2); // one additional explicit attempt, no automatic retry
    assert.ok(reads.includes("/evolution/webhook/find-all/Synthetic%20Sender"));
    assert.ok(reads.includes("/evolution/webhook/find/Synthetic%20Sender"));
  } finally {
    if (oldFetch) Object.defineProperty(globalThis, "fetch", oldFetch);
    else delete globalThis.fetch;
    rmSync(directory, { recursive: true, force: true });
  }
});
