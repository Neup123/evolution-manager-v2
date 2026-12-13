import assert from "node:assert/strict";
import { test } from "node:test";
import { filterTemplateTargets, targetScope, targetLabel, targetDisplayLabel, isTemplateTimeZone, templateTargetOptions, templateTimeZones } from "../src/lib/template-targets.ts";
test("saved target options are scoped, deduplicated and retain exact identifiers", () => {
  const options = templateTargetOptions([
    { instanceId: "a", remoteJid: "123@s.whatsapp.net", pushName: "" },
    { instanceId: "a", remoteJid: "123@s.whatsapp.net", pushName: "Alice" },
    { instanceId: "a", remoteJid: "456@lid", pushName: "Alice" },
    { instanceId: "a", remoteJid: "789@g.us", pushName: "Community" },
    { instanceId: "b", remoteJid: "999@s.whatsapp.net", pushName: "Foreign" },
    { instanceId: "a", remoteJid: "status@broadcast", pushName: "Status" },
  ], "a");
  assert.equal(options.length, 3);
  assert.deepEqual(filterTemplateTargets(options, "contact", "Alice").map(x => x.id).sort(), ["123@s.whatsapp.net", "456@lid"]);
  assert.deepEqual(filterTemplateTargets(options, "contact", "+1 23").map(x => x.id), ["123@s.whatsapp.net"]);
  assert.deepEqual(filterTemplateTargets(options, "group", "comm").map(x => x.id), ["789@g.us"]);
  assert.deepEqual(filterTemplateTargets(options, "contact", "foreign"), []);
  assert.equal(targetLabel("456@lid"), "Unknown contact");
  assert.equal(targetLabel("123@s.whatsapp.net"), "+123");
  assert.equal(targetDisplayLabel("123@s.whatsapp.net", options), "Alice · +123");
  assert.equal(targetDisplayLabel("456@lid", options), "Alice · 456@lid");
  assert.equal(targetDisplayLabel("789@g.us", options), "Community");
  assert.equal(targetDisplayLabel("987@lid", options), "Unknown contact · 987@lid");
  assert.equal(targetDisplayLabel("987@s.whatsapp.net", options), "+987");
  assert.equal(targetDisplayLabel("789@g.us", [...options, { id: "987@g.us", scope: "group", name: "Community", label: "Community" }]), "Community · 789@g.us");
  assert.equal(targetScope("789@g.us"), "group");
  assert.equal(targetScope("456@lid"), "contact");
  assert.equal(targetScope("not-a-jid"), undefined);
  assert.throws(() => templateTargetOptions({}, "a"), /Invalid/);
});
test("time zone suggestions preserve UTC and current legacy aliases", () => {
  const zones = templateTimeZones("US/Eastern");
  assert.ok(zones.includes("UTC"));
  assert.ok(zones.includes("US/Eastern"));
  assert.equal(new Set(zones).size, zones.length);
  assert.ok(!templateTimeZones("not/a-zone").includes("not/a-zone"));
  for (const value of ["UTC", "Europe/Athens", "US/Eastern"]) assert.equal(isTemplateTimeZone(value), true);
  for (const value of ["", "not/a-zone", "+01:00", " UTC "]) assert.equal(isTemplateTimeZone(value), false);
});
