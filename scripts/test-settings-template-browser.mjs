import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";

const root = process.env.PLAYWRIGHT_FIXTURE_ROOT;
assert(root, "Set PLAYWRIGHT_FIXTURE_ROOT to the directory containing the disposable Playwright install");
const { chromium } = createRequire(resolve(root, "package.json"))("playwright");
const base = "http://127.0.0.1:4173";
const url = base + "/scripts/fixtures/settings-template-browser.html";

test("actual settings form preserves saved values and instance fallback", { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByText("The server allows one send at a time per instance.", { exact: false }).waitFor();
    assert.equal(await page.getByText("Concurrent sends", { exact: true }).count(), 0);
    const input = name => page.locator('input[name="' + name + '"]');
    assert.equal(await input("mistakesMinLetters").inputValue(), "2");
    assert.equal(await input("mistakesMaxLetters").inputValue(), "3");
    await input("name").fill("Updated template");
    await page.getByRole("button", { name: "Save template" }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="saved"]')?.textContent?.includes("Updated template"));
    const read = async () => JSON.parse(await page.getByTestId("saved").textContent());
    const first = await read();
    assert.deepEqual(first.settings.mistakesGenerator, { enabled: false, minLetters: 2, maxLetters: 3, probability: 0 });
    assert.equal(Object.hasOwn(first.settings.automationSafety, "enabled"), false);
    assert.deepEqual([first.settings.automationSafety.typing.enabled, first.settings.automationSafety.typing.minMs, first.settings.automationSafety.typing.maxMs], [true, 1200, 1800]);
    assert.equal(first.settings.automationSafety.rateLimit.instancePerHour, 7);
    assert.equal(first.settings.automationSafety.rateLimit.minimumIntervalMs, 900);
    assert.equal(first.settings.automationSafety.rateLimit.maxConcurrentSends, 1);
    await input("quietHoursTimeZone").fill("not/a-zone");
    await page.getByRole("button", { name: "Save template" }).click();
    await page.getByText("Choose a valid IANA time zone", { exact: true }).waitFor();
    assert.deepEqual(await read(), first);
    await input("quietHoursTimeZone").fill("Europe/Athens");
    await input("mistakesMinLetters").fill("4");
    await page.getByRole("button", { name: "Save template" }).click();
    await page.getByText("Maximum must be at least minimum", { exact: true }).waitFor();
    assert.deepEqual(await read(), first);
    await input("mistakesMinLetters").fill("2");
    await page.getByRole("switch", { name: "Use template-specific settings" }).click();
    await input("name").fill("Fallback template");
    await page.getByRole("button", { name: "Save template" }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="saved"]')?.textContent?.includes("Fallback template"));
    assert.equal(Object.hasOwn((await read()).settings, "mistakesGenerator"), false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("lookup controls persist exact recipient IDs and cache keys, without crossing instance scope", { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
    await page.goto(url, { waitUntil: "networkidle" });
    const instance = page.getByLabel("Find recipients and cache methods in an instance");
    await instance.selectOption("a");
    const blocked = page.getByRole("group", { name: "Blocked recipients" });
    const allowed = page.getByRole("group", { name: "Allowed recipients" });
    await blocked.getByRole("searchbox", { name: "Search saved contacts" }).fill("Alice");
    await blocked.getByRole("combobox", { name: "Choose contact" }).selectOption("123@s.whatsapp.net");
    await blocked.getByRole("button", { name: "Add recipient" }).click();
    assert.equal(await blocked.locator('span[title="123@s.whatsapp.net"]').textContent(), "Alice · +123");
    await allowed.getByLabel("Recipient type").selectOption("group");
    await allowed.getByRole("combobox", { name: "Choose group" }).selectOption("789@g.us");
    await allowed.getByRole("button", { name: "Add recipient" }).click();
    assert.equal(await allowed.locator('span[title="789@g.us"]').textContent(), "Community");
    const cache = page.getByRole("group", { name: "Custom cache times" });
    await cache.getByLabel("Cached operation").selectOption("groupMetadata");
    await cache.getByLabel("Cache time in seconds").fill("120");
    await cache.getByRole("button", { name: "Add rule" }).click();
    await cache.getByText("group Metadata · 120 s", { exact: true }).waitFor();
    await instance.selectOption("b");
    assert.equal(await blocked.getByRole("combobox", { name: "Choose contact" }).locator('option[value="123@s.whatsapp.net"]').count(), 0);
    assert.equal(await blocked.getByRole("combobox", { name: "Choose contact" }).locator('option[value="999@lid"]').count(), 1);
    assert.equal(await cache.getByLabel("Cached operation").locator('option[value="groupMetadata"]').count(), 0);
    await page.getByRole("button", { name: "Save template" }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="saved"]')?.textContent?.includes("groupMetadata"));
    const saved = JSON.parse(await page.getByTestId("saved").textContent());
    assert.deepEqual(saved.settings.automationSafety.suppression.recipients, ["123@s.whatsapp.net"]);
    assert.deepEqual(saved.settings.automationSafety.suppression.allowedRecipients, ["789@g.us"]);
    assert.deepEqual(saved.settings.localReadTtlOverrides, { groupMetadata: 120 });
    await blocked.getByRole("button", { name: "Remove 123@s.whatsapp.net" }).click();
    await cache.getByRole("button", { name: "Remove groupMetadata" }).click();
    await page.getByRole("button", { name: "Save template" }).click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="saved"]')?.textContent?.includes("groupMetadata"));
    const changed = JSON.parse(await page.getByTestId("saved").textContent());
    assert.deepEqual(changed.settings.automationSafety.suppression.recipients, []);
    assert.deepEqual(changed.settings.localReadTtlOverrides, {});
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
