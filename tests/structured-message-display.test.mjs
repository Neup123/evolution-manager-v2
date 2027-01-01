import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

// A single ordinary Node process, without Playwright, a browser or an app
// server. Transpile only the actual two production TS/TSX modules under test
// using the repository's existing locked TypeScript and React dependencies.
// The temporary CommonJS tree is isolated and removed even on assertion failure.
const project = dirname(dirname(fileURLToPath(import.meta.url)));

function transpileSource(directory, source, target) {
  const input = join(project, source);
  const output = join(directory, target);
  const compiled = ts.transpileModule(readFileSync(input, "utf8"), {
    fileName: input,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      moduleResolution: ts.ModuleResolutionKind.Node10,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      isolatedModules: true,
      sourceMap: false,
    },
  });
  const errors = (compiled.diagnostics || [])
    .filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error)
    .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
  assert.deepStrictEqual(errors, [], `Transpile failed for ${source}`);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, compiled.outputText);
}

test("safe structured message cards: closed archived poll and event read-only display", () => {
  const directory = mkdtempSync(join(project, ".structured-message-smoke-"));
  try {
    writeFileSync(join(directory, "package.json"), '{"type":"commonjs"}\n');
    transpileSource(directory, "src/lib/messages/structured-message-display.ts", "src/lib/messages/structured-message-display.js");
    transpileSource(directory, "src/components/structured-message-card.tsx", "src/components/structured-message-card.js");

    const { formatStructuredEventTime, projectLegacyConversationText, projectQuotedMessageText, projectStructuredMessage, structuredMessageCopy, structuredMessageSummary } =
      require(join(directory, "src/lib/messages/structured-message-display.js"));
    const { StructuredMessageCard } = require(join(directory, "src/components/structured-message-card.js"));

    const hidden = "SYNTHETIC_INTERNAL_VALUE";
    const privateLink = "https://internal.invalid/secret-metadata";
    const pollBody = {
      name: "Which session?",
      options: [{ optionName: "Morning", optionHash: hidden }, { optionName: "Evening", secret: hidden }],
      selectableOptionsCount: 1,
      encKey: hidden,
      correctAnswer: { optionName: hidden },
      contextInfo: { stanzaId: hidden, forwardingScore: 4 },
      hideParticipantName: true,
    };
    const expectedPoll = { kind: "poll", name: "Which session?", options: ["Morning", "Evening"], selectableCount: 1 };
    const pollTypes = ["pollCreationMessage", "pollCreationMessageV2", "pollCreationMessageV3", "pollCreationMessageV5", "pollCreationMessageV6"];
    for (const type of pollTypes) {
      const payload = { [type]: pollBody, messageContextInfo: { messageSecret: hidden } };
      assert.deepStrictEqual(projectStructuredMessage(type, payload), expectedPoll);
    }
    assert.deepStrictEqual(projectStructuredMessage("pollCreationMessage", { pollCreationMessage: { ...pollBody, selectableOptionsCount: 0 } }), { ...expectedPoll, selectableCount: 0 });
    assert.deepStrictEqual(projectStructuredMessage("pollCreationMessage", { pollCreationMessage: { ...pollBody, selectableOptionsCount: null } }), { ...expectedPoll, selectableCount: null });
    assert.deepStrictEqual(projectStructuredMessage("pollCreationMessage", { pollCreationMessage: { ...pollBody, selectableOptionsCount: 3 } }), { kind: "poll-unavailable" });
    assert.deepStrictEqual(projectStructuredMessage("pollCreationMessage", { pollCreationMessage: { ...pollBody, options: [{ optionName: "Only one" }] } }), { kind: "poll-unavailable" });
    assert.deepStrictEqual(projectStructuredMessage("pollCreationMessage", { pollCreationMessage: pollBody, pollCreationMessageV3: pollBody }), { kind: "poll-unavailable" });
    assert.deepStrictEqual(projectStructuredMessage("pollCreationMessageV4", { pollCreationMessageV4: pollBody }), { kind: "unsupported" });
    assert.deepStrictEqual(projectStructuredMessage("pollCreationMessage", { viewOnceMessage: { message: { pollCreationMessage: pollBody } } }), { kind: "poll-unavailable" });

    const startSeconds = 1798804800;
    const endSeconds = startSeconds + 3600;
    const description = "<img src=x onerror=alert(1)> https://example.invalid/inert";
    const eventBody = {
      name: "Synthetic meeting",
      description,
      startTime: { low: startSeconds, high: 0, unsigned: true },
      endTime: String(endSeconds),
      isCanceled: true,
      joinLink: privateLink,
      location: { degreesLatitude: 30, degreesLongitude: 32, name: hidden },
      contextInfo: { quotedMessage: { conversation: hidden } },
    };
    const eventPayload = { eventMessage: eventBody, messageContextInfo: { messageSecret: hidden }, key: { id: hidden } };
    const expectedEvent = { kind: "event", name: eventBody.name, description, startMs: startSeconds * 1000, endMs: endSeconds * 1000, cancelled: true };
    assert.deepStrictEqual(projectStructuredMessage("eventMessage", eventPayload), expectedEvent);
    assert.deepStrictEqual(projectStructuredMessage("eventMessage", { eventMessage: { ...eventBody, startTime: startSeconds, endTime: null, isCanceled: null } }), { ...expectedEvent, endMs: null, cancelled: false });
    // Long low may be negative even though the full value is positive.
    assert.deepStrictEqual(projectStructuredMessage("eventMessage", {
      eventMessage: { name: "Future meeting", startTime: { low: -1, high: 1, unsigned: true } },
    }), { kind: "event", name: "Future meeting", description: null, startMs: 8589934591000, endMs: null, cancelled: false });
    for (const startTime of [null, 0, -1, 1.5, Infinity, "2027-01-01T12:00:00Z", String(startSeconds) + "\n", { low: startSeconds }, { low: 0, high: 2147483647 }]) {
      assert.deepStrictEqual(projectStructuredMessage("eventMessage", { eventMessage: { ...eventBody, startTime } }), { kind: "event-unavailable" });
    }
    assert.deepStrictEqual(projectStructuredMessage("eventMessage", { eventMessage: { ...eventBody, endTime: startSeconds - 1 } }), { kind: "event-unavailable" });
    assert.deepStrictEqual(projectStructuredMessage("eventMessage", { eventMessage: { ...eventBody, isCanceled: "true" } }), { kind: "event-unavailable" });
    assert.deepStrictEqual(projectStructuredMessage("eventMessage", { eventMessage: { ...eventBody, description: "x".repeat(2049) } }), { kind: "event-unavailable" });
    assert.deepStrictEqual(projectStructuredMessage("pollUpdateMessage", { pollUpdateMessage: { vote: { selectedOptions: [hidden] }, pollCreationMessageKey: hidden } }), { kind: "poll-response" });
    assert.deepStrictEqual(projectStructuredMessage("eventResponseMessage", { eventResponseMessage: { response: hidden, eventMessageKey: hidden } }), { kind: "event-response" });
    assert.deepStrictEqual(projectStructuredMessage("encEventResponseMessage", { encEventResponseMessage: { encPayload: hidden, eventMessageKey: hidden } }), { kind: "event-response" });
    assert.deepStrictEqual(projectStructuredMessage(hidden, { messageSecret: hidden, mediaUrl: privateLink }), { kind: "unsupported" });
    assert.strictEqual(projectLegacyConversationText("ordinary message"), "ordinary message");
    assert.strictEqual(projectLegacyConversationText('{"conversation":"legacy text","messageSecret":"hidden"}'), "legacy text");
    assert.strictEqual(projectLegacyConversationText({ text: "legacy text", messageSecret: hidden }), "legacy text");
    assert.strictEqual(projectLegacyConversationText(JSON.stringify({ messageSecret: hidden })), null);
    assert.strictEqual(projectLegacyConversationText({ conversation: { messageSecret: hidden } }), null);
    assert.strictEqual(projectLegacyConversationText('{"messageSecret":"truncated'), null);
    assert.strictEqual(projectLegacyConversationText('[{"messageSecret":"truncated'), null);
    assert.strictEqual(projectLegacyConversationText('[1,"truncated'), null);
    assert.strictEqual(projectLegacyConversationText("[Reminder] See you soon"), "[Reminder] See you soon");
    assert.strictEqual(projectLegacyConversationText("[{"), "[{");
    assert.strictEqual(projectLegacyConversationText({ conversation: '{"messageSecret":"literal user text' }), '{"messageSecret":"literal user text');
    const interactiveQuote = { viewOnceMessage: { message: { interactiveMessage: { body: { text: "Earlier interactive message" } } } } };
    assert.strictEqual(projectQuotedMessageText("conversation", { conversation: "Earlier text" }), "Earlier text");
    assert.strictEqual(projectQuotedMessageText("viewOnceMessage", interactiveQuote), "Earlier interactive message");
    assert.strictEqual(projectQuotedMessageText("pollCreationMessageV6", { pollCreationMessageV6: pollBody }), null);
    assert.strictEqual(projectQuotedMessageText("eventMessage", eventPayload), null);
    assert.strictEqual(projectQuotedMessageText(hidden, interactiveQuote), null);
    assert.strictEqual(projectQuotedMessageText("viewOnceMessage", { viewOnceMessage: {} }), null);
    assert.strictEqual(projectQuotedMessageText("conversation", null), null);
    assert.deepStrictEqual(structuredMessageSummary("pollCreationMessageV6", "he"), { label: "סקר", dir: "rtl", lang: "he" });
    assert.deepStrictEqual(structuredMessageSummary("encEventResponseMessage", "el"), { label: "Απάντηση σε εκδήλωση", dir: "ltr", lang: "el" });
    assert.deepStrictEqual(structuredMessageSummary(hidden, "xx"), { label: "Unsupported message", dir: "ltr", lang: "en" });

    // Exercise the real read-only component (no browser/server/network, no
    // provider actions). Localized text and actual scalar values must stay inert.
    for (const [language, direction, title] of [
      ["en", "ltr", "Poll"], ["he-IL", "rtl", "סקר"], ["el-GR", "ltr", "Δημοσκόπηση"], ["xx", "ltr", "Poll"],
    ]) {
      const copy = structuredMessageCopy(language);
      assert.strictEqual(copy.dir, direction);
      assert.strictEqual(copy.poll, title);
      const pollHtml = renderToStaticMarkup(createElement(StructuredMessageCard, {
        messageType: "pollCreationMessageV6", payload: { pollCreationMessageV6: pollBody, messageContextInfo: { messageSecret: hidden } }, language,
      }));
      assert.ok((pollHtml).includes(`dir="${direction}"`));
      assert.ok((pollHtml).includes(title));
      assert.ok((pollHtml).includes("Which session?"));
      assert.ok((pollHtml).includes("Morning"));
      assert.ok((pollHtml).includes("Evening"));
      assert.ok((pollHtml).includes(copy.selectionLimit(1)));
      assert.ok(!(pollHtml).includes(hidden));
      assert.doesNotMatch(pollHtml, /<(?:a|button|input|img)\b|\bhref=/i);

      const eventHtml = renderToStaticMarkup(createElement(StructuredMessageCard, {
        messageType: "eventMessage", payload: eventPayload, language,
      }));
      assert.ok((eventHtml).includes(copy.event));
      assert.ok((eventHtml).includes(copy.cancelled));
      assert.ok((eventHtml).includes(copy.deviceTime));
      assert.ok((eventHtml).includes("Synthetic meeting"));
      assert.ok((eventHtml).includes("&lt;img"));
      assert.ok(!(eventHtml).includes(hidden));
      assert.ok(!(eventHtml).includes(privateLink));
      assert.doesNotMatch(eventHtml, /<(?:a|button|input|img)\b|\bhref=/i);
      const unknownHtml = renderToStaticMarkup(createElement(StructuredMessageCard, {
        messageType: hidden, payload: { messageSecret: hidden, url: privateLink }, language,
      }));
      assert.ok((unknownHtml).includes(copy.unsupported));
      assert.ok(!(unknownHtml).includes(hidden));
      assert.ok(!(unknownHtml).includes(privateLink));
    }
    const time = formatStructuredEventTime(startSeconds * 1000, "en", "UTC");
    assert.strictEqual(time, new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" }).format(startSeconds * 1000));
    assert.notStrictEqual(formatStructuredEventTime(startSeconds * 1000, "el", "Europe/Athens"), time);
    assert.strictEqual(formatStructuredEventTime(NaN, "he"), null);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
