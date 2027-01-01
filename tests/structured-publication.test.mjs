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
  "src/lib/messages/structured-message-compose.ts", "src/lib/queries/token.ts",
  "src/lib/queries/instance/scoped-request.ts", "src/lib/queries/instance/runtime-state.ts",
  "src/lib/queries/chat/structured-publication.ts",
];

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

test("structured publication: current synthetic target, explicit one POST, and unresolved latch", async () => {
  const directory = mkdtempSync(join(root, ".structured-publication-smoke-"));
  const old = Object.fromEntries(["window", "localStorage", "fetch"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const oldZone = process.env.TZ;
  try {
    writeFileSync(join(directory, "package.json"), '{"type":"commonjs"}\n');
    for (const source of modules) transpile(directory, source);
    const policy = require(join(directory, "src/lib/messages/structured-message-compose.js"));
    const adapter = require(join(directory, "src/lib/queries/chat/structured-publication.js"));
    const values = new Map([
      ["apiUrl", "https://synthetic.invalid/evolution"], ["token", "SYNTHETIC_ACCOUNT_KEY"],
      ["provider", "api"], ["campaign.draftCredentialScope", "synthetic-login-epoch"],
    ]);
    const windowFixture = { location: { pathname: "/manager/instance/test-instance/chat/12025550123@s.whatsapp.net" } };
    Object.defineProperty(globalThis, "window", { value: windowFixture, configurable: true });
    Object.defineProperty(globalThis, "localStorage", { value: { getItem: (key) => values.get(key) ?? null }, configurable: true });
    const instance = { id: "test-instance", name: "Synthetic Sender", token: "SYNTHETIC_INSTANCE_KEY", integration: "WHATSAPP-BAILEYS" };
    const capabilities = { checkedTextPoll: true, checkedEvent: true, pollAddOption: true };
    const route = { instance, routeInstanceId: instance.id, remoteJid: "12025550123@s.whatsapp.net",
      pathname: windowFixture.location.pathname, runtimeScope: "synthetic-runtime" };
    let ready = true;
    let readinessEvidence = true;
    let publishedCapabilities = capabilities;
    let changedChat = false;
    let chatName = "Synthetic contact";
    let selectedRemoteJid = route.remoteJid;
    let nonminimized = false;
    const posts = [];
    const result = (json, status = 200) => new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
    Object.defineProperty(globalThis, "fetch", { configurable: true, value: async (urlValue, init) => {
      const url = new URL(urlValue);
      assert.strictEqual(url.origin, "https://synthetic.invalid");
      assert.ok(url.pathname.startsWith("/evolution/"));
      assert.strictEqual(init.redirect, "error");
      assert.strictEqual(init.credentials, "omit");
      assert.strictEqual(init.cache, "no-store");
      if (url.pathname === "/evolution/instance/fetchInstances") {
        assert.strictEqual(init.method, "GET");
        assert.strictEqual(init.headers.apikey, "SYNTHETIC_ACCOUNT_KEY");
        assert.strictEqual(url.searchParams.get("instanceId"), instance.id);
        return result([instance]);
      }
      assert.strictEqual(init.headers.apikey, "SYNTHETIC_INSTANCE_KEY");
      if (url.pathname === "/evolution/instance/connectionState/Synthetic%20Sender") {
        assert.strictEqual(init.method, "GET");
        return result({ instance: { instanceName: instance.name, state: "open",
          ...(readinessEvidence ? { baileys: { version: "7.4.0", nativeSocketStatus: "open", sendReady: ready, authStore: null, nativeLifecycleEnabled: null,
            loginFailure: null, passkeyRequired: null } } : {}),
          ...(publishedCapabilities ? { baileysPublications: publishedCapabilities } : {}),
        } });
      }
      if (url.pathname === "/evolution/chat/findChatByRemoteJid/Synthetic%20Sender") {
        assert.strictEqual(init.method, "GET");
        assert.strictEqual(url.searchParams.get("remoteJid"), selectedRemoteJid);
        return result({ id: changedChat ? "new-chat" : "exact-chat", instanceId: instance.id, remoteJid: selectedRemoteJid, name: chatName });
      }
      assert.ok(url.pathname === "/evolution/message/sendTypedPoll/Synthetic%20Sender" ||
        url.pathname === "/evolution/message/sendEvent/Synthetic%20Sender");
      assert.strictEqual(init.method, "POST");
      assert.strictEqual(url.search, "");
      assert.strictEqual(init.headers["content-type"], "application/json");
      const body = JSON.parse(init.body);
      posts.push({ path: url.pathname, body });
      return result({ key: { id: "SYNTHETIC-KEY", remoteJid: route.remoteJid, fromMe: true },
        accepted: true, deliveryVerified: false, ...(nonminimized ? { message: { secret: "SYNTHETIC_RAW" } } : {}) }, 201);
    } });

    assert.strictEqual(policy.parsePublicationCapabilities(null), null);
    assert.strictEqual(policy.parsePublicationCapabilities({ ...capabilities, unknown: true }), null);
    assert.strictEqual(policy.parsePublicationCapabilities({ checkedTextPoll: false, checkedEvent: true, pollAddOption: true }), null);
    assert.strictEqual(policy.isCanonicalPublicationTarget("123@lid"), false);
    assert.strictEqual(policy.isCanonicalPublicationTarget("+12025550123"), false);
    assert.strictEqual(policy.isCanonicalPublicationTarget("12025550123@s.whatsapp.net\n"), false);
    assert.strictEqual(policy.isCanonicalPublicationTarget("12345-67890@g.us"), true);

    const owner = adapter.getPublicationOwner(true);
    assert.ok(owner);
    assert.strictEqual(adapter.isPublicationOwnerCurrent(owner), true);
    assert.strictEqual(adapter.getPublicationOwner(false), null);
    const scope = adapter.capturePublicationScope(owner, route);
    assert.ok(scope);
    const current = () => adapter.isPublicationScopeCurrent(scope, route);
    assert.equal(current(), true);
    assert.strictEqual(adapter.capturePublicationScope(owner, { ...route, routeInstanceId: "another" }), null);
    publishedCapabilities = null;
    assert.deepStrictEqual(await adapter.verifyPublicationTarget(scope, "poll", new AbortController().signal, current), { reason: "unsupported" });
    publishedCapabilities = capabilities;
    ready = false;
    assert.deepStrictEqual(await adapter.verifyPublicationTarget(scope, "poll", new AbortController().signal, current), { reason: "not-ready" });
    ready = true;
    readinessEvidence = false; // Supported route, but no current native evidence.
    assert.deepStrictEqual(await adapter.verifyPublicationTarget(scope, "poll", new AbortController().signal, current), { reason: "not-ready" });
    readinessEvidence = true;
    const proven = await adapter.verifyPublicationTarget(scope, "poll", new AbortController().signal, current);
    assert.ok(proven.target);
    assert.strictEqual(proven.target.chatId, "exact-chat");
    assert.equal(posts.length, 0); // Opening/verification/preview never sends.
    assert.strictEqual(policy.publicationDisplayName("bad\u0001name"), null);
    assert.strictEqual(policy.publicationDisplayName("bad\ud800"), null);
    assert.strictEqual(policy.publicationDisplayName("שלום 😀"), "שלום 😀");
    chatName = "bad\u0001name";
    const pnFallback = await adapter.verifyPublicationTarget(scope, "poll", new AbortController().signal, current);
    assert.strictEqual(pnFallback.target.displayName, null);
    const groupRoute = { ...route, remoteJid: "12345-67890@g.us", pathname: "/manager/instance/test-instance/chat/12345-67890@g.us" };
    windowFixture.location.pathname = groupRoute.pathname;
    selectedRemoteJid = groupRoute.remoteJid;
    const groupScope = adapter.capturePublicationScope(owner, groupRoute);
    assert.ok(groupScope);
    assert.deepStrictEqual(await adapter.verifyPublicationTarget(groupScope, "poll", new AbortController().signal,
      () => adapter.isPublicationScopeCurrent(groupScope, groupRoute)), { reason: "scope" });
    windowFixture.location.pathname = route.pathname;
    selectedRemoteJid = route.remoteJid;
    chatName = "Synthetic contact";
    assert.equal(posts.length, 0);

    const draft = { ...policy.initialStructuredDraft("poll"), name: "Choose an option", values: ["Morning", "Evening"] };
    assert.deepStrictEqual(policy.preparePublicationReview({ ...draft, values: ["A", " A "] }, proven.target), { issue: "poll-duplicate" });
    assert.deepStrictEqual(policy.preparePublicationReview({ ...draft, name: "\ud800" }, proven.target), { issue: "poll-name" });
    const prepared = policy.preparePublicationReview(draft, proven.target);
    assert.ok(prepared.review);
    const review = prepared.review;
    assert.deepStrictEqual(review.request, { number: route.remoteJid, name: draft.name, values: draft.values, selectableCount: 1 });
    assert.ok(Object.isFrozen(review.request));
    assert.deepStrictEqual(policy.preparePublicationReview({ ...draft, allowAddOption: true }, { ...proven.target, capabilities: { ...capabilities, pollAddOption: false } }), { issue: "unsupported" });
    assert.deepStrictEqual(policy.preparePublicationReview({ ...draft, multiple: true, allowAddOption: true }, proven.target).review.request,
      { number: route.remoteJid, name: draft.name, values: draft.values, selectableCount: 0, allowAddOption: true });

    process.env.TZ = "UTC";
    const zone = policy.deviceTimeZone();
    assert.equal(policy.resolveDeviceEventTime("2027-01-02T12:30", zone).iso, "2027-01-02T12:30:00.000Z");
    process.env.TZ = "America/New_York";
    assert.strictEqual(policy.resolveDeviceEventTime("2027-03-14T02:30", policy.deviceTimeZone()), null);
    assert.strictEqual(policy.resolveDeviceEventTime("2027-11-07T01:30", policy.deviceTimeZone()), null);
    process.env.TZ = "UTC";
    const eventDraft = { ...policy.initialStructuredDraft("event"), name: "Meeting", start: "2027-01-02T12:30", end: "2027-01-02T13:00" };
    const eventReview = policy.preparePublicationReview(eventDraft, proven.target).review;
    assert.deepStrictEqual(eventReview.request, { number: route.remoteJid, name: "Meeting",
      startDate: "2027-01-02T12:30:00.000Z", endDate: "2027-01-02T13:00:00.000Z" });
    assert.deepStrictEqual(policy.preparePublicationReview({ ...eventDraft, end: "2027-01-02T12:00" }, proven.target), { issue: "event-end" });

    const key = adapter.publicationTargetKey(owner, instance.id, route.remoteJid);
    assert.ok(!key.includes(instance.token) && !key.includes(values.get("token")) && !key.includes(draft.name));
    const first = owner.latch.begin(key, review);
    assert.ok(first);
    assert.strictEqual(owner.latch.begin(key, review), null); // Physical double-click fence.
    const accepted = await adapter.publishReviewedMessage(scope, first, current);
    assert.deepStrictEqual(accepted, { kind: "accepted", messageId: "SYNTHETIC-KEY" });
    assert.deepStrictEqual(await adapter.publishReviewedMessage(scope, first, current), { kind: "uncertain", reason: "unknown" });
    owner.latch.finish(first, accepted);
    assert.equal(owner.latch.getSnapshot().size, 0);
    assert.strictEqual(owner.latch.begin(key, review), null); // Old reviewed object cannot be sent again after fast acceptance.
    assert.deepStrictEqual(posts, [{ path: "/evolution/message/sendTypedPoll/Synthetic%20Sender", body: review.request }]);

    const eventAttempt = owner.latch.begin(key, eventReview);
    assert.ok(eventAttempt);
    changedChat = true;
    const changed = await adapter.publishReviewedMessage(scope, eventAttempt, current);
    assert.deepStrictEqual(changed, { kind: "rejected", reason: "scope" });
    owner.latch.finish(eventAttempt, changed);
    assert.equal(posts.length, 1); // Fresh final identity mismatch: no POST.
    changedChat = false;

    assert.strictEqual(owner.latch.begin(key, eventReview), null);
    const rereviewedEvent = policy.preparePublicationReview(eventDraft, proven.target).review;
    const ambiguousAttempt = owner.latch.begin(key, rereviewedEvent);
    assert.ok(ambiguousAttempt);
    nonminimized = true;
    const ambiguous = await adapter.publishReviewedMessage(scope, ambiguousAttempt, current);
    assert.deepStrictEqual(ambiguous, { kind: "uncertain", reason: "acknowledgement" });
    owner.latch.finish(ambiguousAttempt, ambiguous);
    assert.equal(posts.length, 2);
    assert.deepStrictEqual(posts[1], { path: "/evolution/message/sendEvent/Synthetic%20Sender", body: eventReview.request });
    assert.strictEqual(owner.latch.getSnapshot().get(key).state, "uncertain");
    assert.strictEqual(adapter.getPublicationOwner(true), owner); // Reopen/navigation same account.
    assert.strictEqual(owner.latch.begin(key, review), null);
    assert.deepStrictEqual(policy.classifyPublicationResponse(201, { key: { id: "x".repeat(101), remoteJid: route.remoteJid, fromMe: true }, accepted: true, deliveryVerified: false }, review), { kind: "uncertain", reason: "acknowledgement" });
    assert.deepStrictEqual(policy.classifyPublicationResponse(201, { key: { id: "bad key", remoteJid: route.remoteJid, fromMe: true }, accepted: true, deliveryVerified: false }, review), { kind: "uncertain", reason: "acknowledgement" });
    assert.deepStrictEqual(policy.classifyPublicationResponse(201, { key: { id: "x".repeat(101), remoteJid: route.remoteJid, fromMe: true }, accepted: true, deliveryVerified: false }, eventReview), { kind: "uncertain", reason: "acknowledgement" });
    const envelope = (status, detail) => ({
      status, error: status === 400 ? "Bad Request" : "Too Many Requests", response: { message: [detail] },
    });
    const groupDetail = { code: "typed_group_unverified", message: "The exact selected recipient or ordinary group membership could not be verified. No message was sent.", retryable: false };
    const safetyDetail = { code: "sender_protection_hold", retryAfterSeconds: 30, message: "Outbound message blocked by the instance automation safety policy." };
    assert.deepStrictEqual(policy.classifyPublicationResponse(400, envelope(400, groupDetail), review), { kind: "rejected", reason: "group" });
    assert.deepStrictEqual(policy.classifyPublicationResponse(400, envelope(400, "Invalid typed poll request"), review), { kind: "rejected", reason: "invalid" });
    assert.deepStrictEqual(policy.classifyPublicationResponse(429, envelope(429, safetyDetail), review), { kind: "rejected", reason: "safety", waitSeconds: 30 });
    assert.deepStrictEqual(policy.classifyPublicationResponse(429, envelope(429, { code: "concurrency_limit", retryAfterSeconds: 1, message: "An earlier WhatsApp send is still in flight" }), review), { kind: "rejected", reason: "safety", waitSeconds: 1 });
    assert.deepStrictEqual(policy.classifyPublicationResponse(400, envelope(400, { code: "post_acceptance_failed", retryable: false, message: "A matching accepted message key could not be verified. Do not retry automatically." }), review),
      { kind: "uncertain", reason: "accepted-processing" });
    for (const [status, body] of [
      [400, { response: { message: [groupDetail] } }],
      [400, envelope(400, { code: "typed_group_unverified" })],
      [400, envelope(400, { ...groupDetail, retryable: true })],
      [400, envelope(400, { ...groupDetail, message: "RAW" })],
      [400, { ...envelope(400, groupDetail), response: { message: [groupDetail, "other"] } }],
      [400, { ...envelope(400, groupDetail), status: 409 }],
      [400, { ...envelope(400, groupDetail), extra: "unexpected" }],
      [429, { response: { message: [safetyDetail] } }],
      [429, envelope(429, { ...safetyDetail, code: "unrecognized" })],
      [429, envelope(429, { ...safetyDetail, message: "RAW" })],
      [429, envelope(429, { ...safetyDetail, retryAfterSeconds: -1 })],
      [429, envelope(429, { ...safetyDetail, retryable: true })],
    ]) assert.deepStrictEqual(policy.classifyPublicationResponse(status, body, review), { kind: "uncertain", reason: "unknown" });

    values.set("token", "DIFFERENT-SYNTHETIC-ACCOUNT");
    values.set("campaign.draftCredentialScope", "new-synthetic-epoch");
    assert.strictEqual(adapter.isPublicationOwnerCurrent(owner), false); // Even before a parent re-render.
    const anotherOwner = adapter.getPublicationOwner(true);
    assert.notStrictEqual(anotherOwner, owner);
    assert.strictEqual(adapter.isPublicationOwnerCurrent(anotherOwner), true);
    assert.equal(anotherOwner.latch.getSnapshot().size, 0);
    assert.strictEqual(current(), false);
    assert.strictEqual(adapter.capturePublicationScope(owner, route), null);
    assert.deepStrictEqual(await adapter.publishReviewedMessage(scope, ambiguousAttempt, current), { kind: "uncertain", reason: "unknown" });
    assert.equal(posts.length, 2); // No stale account request.
  } finally {
    if (oldZone === undefined) delete process.env.TZ; else process.env.TZ = oldZone;
    for (const [key, descriptor] of Object.entries(old)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    rmSync(directory, { recursive: true, force: true });
  }
});
