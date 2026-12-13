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
    assert.equal(first.settings.automationSafety.enabled, true);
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
