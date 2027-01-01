import { expect, test } from "@playwright/test";

// One grouped synthetic UI journey. No real instance, QR credential,
// passkey action, provider connection, send or configuration mutation.
const cells = [
  { code: "en-US", slug: "en", dir: "ltr", width: 1280, height: 900, title: "Current connection details",
    refresh: "Refresh connection details", notReady: "Connection not ready", ready: "Connection ready", unknown: "Not verified",
    open: "Open", store: "Database", enabled: "Enabled", passkey: "Passkey required", failure: "Could not obtain a connection code.",
    qr: "Get QR Code", pair: "Get Pairing Code" },
  { code: "he", slug: "he", dir: "rtl", width: 390, height: 850, title: "פרטי החיבור הנוכחי",
    refresh: "רענון פרטי החיבור", notReady: "החיבור עדיין לא מוכן", ready: "החיבור מוכן", unknown: "לא אומת",
    open: "פתוח", store: "מסד נתונים", enabled: "מופעל", passkey: "נדרש מפתח גישה", failure: "לא ניתן לקבל קוד התחברות.",
    qr: "הצגת קוד QR", pair: "הצגת קוד צימוד" },
  { code: "el", slug: "el", dir: "ltr", width: 768, height: 900, title: "Στοιχεία τρέχουσας σύνδεσης",
    refresh: "Ανανέωση στοιχείων σύνδεσης", notReady: "Η σύνδεση δεν είναι έτοιμη", ready: "Η σύνδεση είναι έτοιμη", unknown: "Δεν έχει επαληθευτεί",
    open: "Ανοικτή", store: "Βάση δεδομένων", enabled: "Ενεργός", passkey: "Απαιτείται κλειδί πρόσβασης", failure: "Δεν ήταν δυνατή η λήψη κωδικού σύνδεσης.",
    qr: "Εμφάνιση κωδικού QR", pair: "Εμφάνιση κωδικού σύζευξης" },
] as const;

test("Baileys 7.4 instance readiness: scoped status and connection dialog evidence", async ({ browser, baseURL }) => {
  test.setTimeout(90000);
  const origin = baseURL ?? process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://127.0.0.1:4173";
  const name = "synthetic-readiness-number", id = "synthetic-readiness-id";
  const rawProviderError = "SYNTHETIC_RAW_PROVIDER_ERROR";
  for (const cell of cells) {
    await test.step(cell.slug, async () => {
      const context = await browser.newContext({ baseURL: origin, viewport: { width: cell.width, height: cell.height }, deviceScaleFactor: 2 });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      let storedState = "open";
      let state: "not-ready" | "ready" | "legacy" | "foreign" | "login-failed" | "passkey" = "not-ready";
      let reads = 0, connectRequests = 0, identityMismatch = false;
      const unexpected: string[] = [];
      const externalRuntime: string[] = [];
      let releaseFirst!: () => void;
      const firstPending = new Promise<void>(resolve => { releaseFirst = resolve; });
      const instance = () => ({
        id, name, integration: "WHATSAPP-BAILEYS", connectionStatus: storedState, token: "synthetic-instance-credential",
        profileName: "Synthetic readiness fixture", ownerJid: "", profilePicUrl: "", number: "12025550144", businessId: "",
        clientName: "synthetic", createdAt: "2026-12-29T00:00:00Z", updatedAt: "2026-12-29T00:00:00Z",
        Setting: {}, _count: { Contact: 0, Chat: 0, Message: 0 },
      });
      const evidence = () => {
        if (state === "legacy") return { instance: { instanceName: name, state: "open" } };
        if (state === "foreign") return { instance: { instanceName: "another-fixture", state: "open", baileys: { version: "9.9.9", sendReady: true } } };
        const disconnected = state === "login-failed" || state === "passkey";
        return { instance: { instanceName: name, state: disconnected ? "close" : "open", baileys: {
          version: "7.4.0", nativeSocketStatus: disconnected ? "closed" : "open", sendReady: state === "ready",
          authStore: disconnected ? null : "database", nativeLifecycleEnabled: disconnected ? null : true,
          loginFailure: state === "login-failed" ? { kind: "temporarily-banned", reason: 403, expiresAt: "2027-01-02T10:00:00.000Z" } : null,
          passkeyRequired: state === "passkey" ? true : null,
        } } };
      };
      try {
        await page.addInitScript(locale => {
          for (const [k,v] of Object.entries({apiUrl:location.origin,token:"synthetic-global-key",version:"2.4.0",provider:"api",i18nextLng:locale})) localStorage.setItem(k,v);
        }, cell.code);
        await page.route("**/*", route => {
          const request = route.request(), url = new URL(request.url());
          if (url.origin !== new URL(origin).origin) {
            if (url.pathname.startsWith("/instance/")) externalRuntime.push(url.pathname);
            return route.abort();
          }
          if (request.method() !== "GET" || url.pathname.startsWith("/instance/") || url.pathname.startsWith("/license/") ||
              url.pathname.startsWith("/verify-")) { unexpected.push(request.method() + " " + url.pathname); return route.abort(); }
          return route.continue();
        });
        await page.route(url => url.pathname === "/instance/fetchInstances", route => {
          expect(route.request().method()).toBe("GET");
          expect(new URL(route.request().url()).searchParams.get("instanceId")).toBe(id);
          expect(route.request().headers().apikey).toBe("synthetic-global-key");
          return route.fulfill({ json: [{ ...instance(), token: identityMismatch ? "different-synthetic-token" : instance().token }] });
        });
        await page.route(url => url.pathname.startsWith("/instance/connectionState/"), route => {
          expect(route.request().method()).toBe("GET");
          expect(new URL(route.request().url()).pathname).toBe("/instance/connectionState/" + name);
          expect(route.request().headers().apikey).toBe("synthetic-instance-credential");
          reads++;
          return route.fulfill({ json: evidence() });
        });
        await page.route(url => url.pathname.startsWith("/instance/connect/"), async route => {
          expect(route.request().method()).toBe("GET");
          expect(new URL(route.request().url()).pathname).toBe("/instance/connect/" + name);
          connectRequests++;
          if (cell.slug === "en" && connectRequests === 1) {
            // Keep the synthetic response pending across dismissal. No real QR is issued.
            await firstPending;
            return route.fulfill({ json: { code: "https://wa.me/settings/linked_devices#fixture,fixture,fixture,fixture,1" } });
          }
          return route.fulfill({ status: 400, json: { message: rawProviderError, code: rawProviderError } });
        });

        await page.goto("/manager/instance/" + id + "/dashboard");
        const card = page.getByRole("region", { name: cell.title, exact: true });
        const value = (key: string) => card.locator(`[data-runtime-value="${key}"]`);
        await expect(card).toHaveAttribute("dir", cell.dir);
        await expect(value("socket")).toHaveText(cell.open);
        await expect(value("readiness")).toHaveText(cell.notReady);
        await expect(value("version")).toHaveText("7.4.0");
        await expect(value("store")).toHaveText(cell.store);
        await expect(value("lifecycle")).toHaveText(cell.enabled);
        const refresh = card.getByRole("button", { name: cell.refresh, exact: true });
        await refresh.scrollIntoViewIfNeeded();
        const touch = await refresh.boundingBox();
        expect(touch?.height).toBeGreaterThanOrEqual(44);
        expect(await card.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({path:`screenshots/instance-readiness-${cell.slug}-${cell.width}.png`});
        expect(connectRequests).toBe(0);

        if (cell.slug === "en") {
          state = "ready";
          await refresh.click();
          await expect(value("readiness")).toHaveText(cell.ready);
          state = "legacy";
          await refresh.click();
          await expect(value("readiness")).toHaveText(cell.unknown);
          await expect(value("version")).toHaveText(cell.unknown);
          await expect(card.locator("[data-runtime-unavailable]")).toBeVisible();
          state = "foreign";
          await refresh.click();
          await expect(refresh).toBeEnabled();
          await expect(value("service")).toHaveText(cell.unknown);
          await expect(card.getByText("9.9.9", {exact:true})).toHaveCount(0);
          state = "login-failed";
          await refresh.click();
          await expect(card.locator("[data-runtime-login-failure]")).toContainText("temporary restriction");
          await expect(card.getByText("2027-01-02T10:00:00.000Z",{exact:false})).toHaveCount(0);
          await expect(card.getByText(rawProviderError,{exact:false})).toHaveCount(0);
        }

        // Stale stored closed status must not initiate login while the real
        // native socket is known open. Once verified closed, the old explicit action remains.
        storedState = "close";
        state = "not-ready";
        await page.reload();
        await expect(value("socket")).toHaveText(cell.open);
        await expect(page.locator("[data-runtime-setup-blocked]")).toBeVisible();
        const setupQr = page.getByRole("button", {name: cell.qr, exact:true});
        await expect(setupQr).toHaveAttribute("aria-disabled","true");
        await setupQr.evaluate(node => (node as HTMLButtonElement).click());
        expect(connectRequests).toBe(0);
        state = "passkey";
        if (cell.slug === "en") {
          const beforeIdentityFailure = reads;
          identityMismatch = true;
          await refresh.click();
          await expect(card.locator("[data-runtime-unavailable]")).toBeVisible();
          await expect(refresh).toBeEnabled();
          await expect(value("readiness")).toHaveText(cell.unknown);
          await expect(setupQr).toHaveAttribute("aria-disabled","true");
          await setupQr.evaluate(node => (node as HTMLButtonElement).click());
          expect(connectRequests).toBe(0);
          expect(reads).toBe(beforeIdentityFailure);
          identityMismatch = false;
        }
        await refresh.click();
        await expect(card.locator("[data-runtime-passkey]")).toContainText(cell.passkey);
        await expect(setupQr).toHaveAttribute("aria-disabled","false");
        await expect(value("readiness")).toHaveText(cell.notReady);
        await expect(value("store")).toHaveText(cell.unknown);
        await card.locator("[data-runtime-passkey]").scrollIntoViewIfNeeded();
        await page.screenshot({path:`screenshots/instance-passkey-${cell.slug}-${cell.width}.png`});
        expect(connectRequests).toBe(0); // Status observation alone cannot initiate login or passkey.

        if (cell.slug === "en") {
          const qr = page.getByRole("button", {name: cell.qr, exact:true});
          await qr.click();
          const dialog = page.getByRole("dialog");
          await expect(dialog).toBeVisible();
          await expect.poll(() => connectRequests).toBe(1);
          await page.keyboard.press("Escape");
          await expect(dialog).toBeHidden();
          await expect(qr).toBeFocused();
          await expect(qr).toHaveAttribute("aria-disabled","true");
          await qr.press("Enter");
          expect(connectRequests).toBe(1);
          releaseFirst();
          await expect(qr).toHaveAttribute("aria-disabled","false");
          await expect(dialog).toBeHidden();
        }
        const opener = page.getByRole("button", {name: cell.slug === "he" ? cell.qr : cell.pair, exact:true});
        await opener.click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toHaveAttribute("dir",cell.dir);
        await expect(dialog.locator("[data-connection-error]")).toContainText(cell.failure);
        await expect(dialog.getByText(rawProviderError,{exact:false})).toHaveCount(0);
        await expect(dialog.locator("[data-runtime-passkey]")).toContainText(cell.passkey);
        const close = dialog.locator("[data-connection-close]");
        const bounds = await close.boundingBox();
        expect(bounds?.width).toBeGreaterThanOrEqual(44);
        expect(bounds?.height).toBeGreaterThanOrEqual(44);
        expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
        await page.screenshot({path:`screenshots/instance-connection-error-${cell.slug}-${cell.width}.png`});
        if (cell.slug === "he") await page.keyboard.press("Escape");
        else await close.click();
        await expect(dialog).toBeHidden();
        await expect(opener).toBeFocused();
        expect(connectRequests).toBe(cell.slug === "en" ? 2 : 1);
        expect(reads).toBeGreaterThan(0);
        if (cell.slug === "en") {
          // A cross-tab server/account change must not reuse a captured
          // instance credential against the newly selected origin.
          await expect(refresh).toBeEnabled();
          const beforeScopeChange = reads;
          await page.evaluate(() => localStorage.setItem("apiUrl", "https://invalid.example"));
          // Simulate the click even if a concurrent render already disabled it.
          // Native button.click() is a no-op on a disabled button.
          await refresh.evaluate(node => (node as HTMLButtonElement).click());
          await expect(value("readiness")).toHaveText(cell.unknown);
          await expect(refresh).toBeDisabled();
          expect(reads).toBe(beforeScopeChange);
          await page.evaluate(currentOrigin => localStorage.setItem("apiUrl", currentOrigin), new URL(origin).origin);
          await expect(refresh).toBeDisabled(); // This mounted scope stays invalid.
        }
        expect(externalRuntime).toEqual([]);
        expect(unexpected).toEqual([]);
      } finally {
        releaseFirst();
        await context.close();
      }
    });
  }
});
