import { expect, test, type Page } from "@playwright/test";

const labels = {
  en: {
    ui: "en-US", width: 1280, manage: "Manage campaigns", campaign: "Campaign", view: "View campaign settings",
    settings: "Campaign settings", cap: "Daily cap per number", closeSettings: "Close settings",
    edit: "Edit text for future sends", scope: "From now on:", locked: "Only message text and opt-out wording can change here.",
    primary: "Campaign message", inbound: "Automatic reply message", preview: "Message preview", previewRegion: "Message preview",
    save: "Save text for future sends", saved: "Message text saved for future sends only.", optOut: "Separate opt-out wording", move: "Move last line to opt-out wording",
    reload: "Reload saved text", close: "Close text editor",
  },
  he: {
    ui: "he", width: 360, manage: "ניהול קמפיינים", campaign: "קמפיין", view: "הצגת הגדרות הקמפיין",
    settings: "הגדרות קמפיין", cap: "מכסה יומית למספר", closeSettings: "סגירת הגדרות",
    edit: "עריכת נוסח לשליחות עתידיות", scope: "מכאן והלאה:", locked: "כאן ניתן לשנות רק את נוסח ההודעות ואת נוסח שורת ההסרה.",
    primary: "הודעת הקמפיין", inbound: "הודעת תשובה אוטומטית", preview: "תצוגה מקדימה של ההודעה", previewRegion: "תצוגת הודעה",
    save: "שמירת נוסח לשליחות עתידיות", saved: "נוסח ההודעות נשמר לשליחות עתידיות בלבד.", optOut: "נוסח הסרה נפרד", move: "העברת השורה האחרונה לנוסח ההסרה",
    reload: "טעינת הנוסח השמור מחדש", close: "סגירת עורך הנוסח",
  },
  el: {
    ui: "el", width: 768, manage: "Διαχείριση καμπανιών", campaign: "Καμπάνια", view: "Προβολή ρυθμίσεων καμπάνιας",
    settings: "Ρυθμίσεις καμπάνιας", cap: "Ημερήσιο όριο ανά αριθμό", closeSettings: "Κλείσιμο ρυθμίσεων",
    edit: "Επεξεργασία κειμένου για μελλοντικές αποστολές", scope: "Από εδώ και στο εξής:", locked: "Εδώ αλλάζει μόνο το κείμενο του μηνύματος και της γραμμής εξαίρεσης.",
    primary: "Μήνυμα καμπάνιας", inbound: "Μήνυμα αυτόματης απάντησης", preview: "Προεπισκόπηση μηνύματος", previewRegion: "Προεπισκόπηση μηνύματος",
    save: "Αποθήκευση κειμένου για μελλοντικές αποστολές", saved: "Το κείμενο αποθηκεύτηκε μόνο για μελλοντικές αποστολές.", optOut: "Ξεχωριστό κείμενο εξαίρεσης", move: "Μετακίνηση της τελευταίας γραμμής στο κείμενο εξαίρεσης",
    reload: "Επαναφόρτωση αποθηκευμένου κειμένου", close: "Κλείσιμο επεξεργαστή κειμένου",
  },
} as const;

const lines = {
  en: "To stop future messages, reply STOP.",
  he: "כדי להפסיק הודעות עתידיות, השיבו הסר.",
  el: "Για να σταματήσουν τα μελλοντικά μηνύματα, απαντήστε ΔΙΑΚΟΠΗ.",
} as const;
const defaults = {
  en: {text: "To opt out, reply STOP.", keyword: "STOP"},
  he: {text: "להסרה השיבו הסר.", keyword: "הסר"},
  el: {text: "Για εξαίρεση, απαντήστε ΔΙΑΚΟΠΗ.", keyword: "ΔΙΑΚΟΠΗ"},
} as const;
const originalTexts = {
  en: "Synthetic previous text. To STOP future messages — reply STOP! To stop future messages, reply STOP.\nTo opt out, reply STOP.\nKeep this ending.",
  he: "נוסח קודם לדוגמה. כדי להפסיק הודעות עתידיות — השיבו הסר! כדי להפסיק הודעות עתידיות, השיבו הסר.\nלהסרה השיבו הסר.\nהשאירו את הסיום.",
  el: "Προηγούμενο κείμενο. Για να σταματήσουν τα μελλοντικά μηνύματα — απαντήστε ΔΙΑΚΟΠΗ! Για να σταματήσουν τα μελλοντικά μηνύματα, απαντήστε ΔΙΑΚΟΠΗ.\nΓια εξαίρεση, απαντήστε ΔΙΑΚΟΠΗ.\nΚρατήστε το τέλος.",
} as const;
const nextTexts = {en: "Future synthetic message {{name}}", he: "נוסח עתידי לדוגמה {{name}}", el: "Μελλοντικό δοκιμαστικό μήνυμα {{name}}"} as const;
const manual = {en: "No longer relevant? Send STOP to unsubscribe.", he: "לא מתאים? השיבו הסר ולא תקבלו עדכונים.", el: "Δεν σας ενδιαφέρει; Στείλτε ΔΙΑΚΟΠΗ για διαγραφή."};
const id = "synthetic-running-content";
type Locale = keyof typeof labels;
type ContentPatch = {expectedRevision: string | null; templates: Record<Locale, string>; inboundTemplates?: {en: string}; optOutLines?: Partial<Record<Locale, string>>};
type RunningDefinition = ReturnType<typeof definition>;

function definition() {
  return {
    id, name: "Synthetic active campaign", contentRevision: null as string | null,
    editability: {editable: false, contentEditable: true, reason: "sealed-after-start", lockedOutcomeStatusIds: []},
    startDate: "2027-01-05", sendingWindow: {startHour: 10, endHour: 20},
    defaultDailyCap: 24, hourlyCap: 5, cooldownDays: 14, optOutPausePercent: 12,
    audience: {sources: ["imported"], combine: "OR"}, participatingInstances: ["synthetic-sender"],
    fallbackLanguage: "en", routingRules: [], optOutKeywords: {}, optOutLines: {...lines} as Record<Locale, string>,
    templates: {en: {text: String(originalTexts.en), linkPreview: false}, he: {text: String(originalTexts.he)}, el: {text: String(originalTexts.el)}},
    variableDefaults: {name: "Guest"},
    inboundTrigger: {delayMinutes: 45, existing: true, newRecipients: false, messageMode: "different",
      templates: {en: {text: "Existing synthetic automatic text", buttons: [{id: "synthetic-button", label: "Existing button"}]}}},
  };
}

async function setup(page: Page, locale: Locale, handle: (patch: ContentPatch, state: RunningDefinition) => {
  status?: number; json: unknown;
}, readbackStatus?: () => number | undefined) {
  const ui = labels[locale];
  const state = definition();
  const writes: ContentPatch[] = [];
  const unexpectedWrites: string[] = [];
  let readAfterWrite = 0;
  await page.setViewportSize({width: ui.width, height: 900});
  page.setDefaultTimeout(10_000);
  await page.addInitScript(lang => {
    localStorage.setItem("apiUrl", location.origin);
    localStorage.setItem("token", "test-only");
    localStorage.setItem("version", "2.4.0");
    localStorage.setItem("provider", "api");
    localStorage.setItem("i18nextLng", lang);
  }, ui.ui);
  await page.route(url => url.pathname === "/instance/fetchInstances", route => route.fulfill({json: []}));
  await page.route(url => url.pathname === "/campaigns/" || url.pathname.startsWith("/campaigns/"), async route => {
    const {pathname} = new URL(route.request().url());
    const method = route.request().method();
    if (method === "PATCH" && pathname === "/campaigns/" + id + "/content") {
      const patch = route.request().postDataJSON() as ContentPatch;
      writes.push(patch);
      return route.fulfill(handle(patch, state));
    }
    if (method !== "GET") {
      unexpectedWrites.push(method + " " + pathname);
      return route.fulfill({status: 405, json: {message: "No effects other than synthetic text edits"}});
    }
    if (pathname === "/campaigns/") return route.fulfill({json: {campaigns: [
      {id, name: state.name, state: locale === "el" ? "paused" : "running"},
      {id: "synthetic-sealed", name: "Synthetic completed campaign", state: "completed"},
      {id: "synthetic-legacy", name: "Synthetic active older API", state: "running"},
    ]}});
    if (pathname === "/campaigns/" + id) {
      if (writes.length) {
        readAfterWrite++;
        const status = readbackStatus?.();
        if (status !== undefined) return route.fulfill({status, json: {message: "Synthetic readback unavailable"}});
      }
      return route.fulfill({json: state});
    }
    if (pathname === "/campaigns/synthetic-sealed")
      return route.fulfill({json: {...state, id: "synthetic-sealed", editability: {...state.editability, contentEditable: false}}});
    if (pathname === "/campaigns/synthetic-legacy")
      return route.fulfill({json: {...state, id: "synthetic-legacy", contentRevision: undefined,
        editability: {...state.editability, contentEditable: undefined}}});
    if (pathname.endsWith("/senders")) return route.fulfill({json: {senders: [
      {id: "synthetic-sender", name: "Synthetic number", selected: true, enrolled: true, ready: true},
    ]}});
    if (pathname.endsWith("/replies")) return route.fulfill({json: {conversations: [], hasMore: false}});
    if (pathname.endsWith("/variable-fields")) return route.fulfill({json: {fields: []}});
    if (pathname.endsWith("/opt-out-line-defaults")) return route.fulfill({json: defaults});
    return route.fulfill({json: []});
  });
  await page.goto("/manager/campaigns");
  await page.getByRole("button", {name: ui.manage, exact: true}).click();
  const management = page.getByRole("region", {name: ui.manage, exact: true});
  await management.getByRole("combobox", {name: ui.campaign, exact: true}).selectOption(id);
  return {management, writes, unexpectedWrites, state, readAfterWrite: () => readAfterWrite};
}

for (const locale of ["en", "he", "el"] as const) {
  test("running campaign content: text-only edit, verified readback and localized evidence " + locale, async ({page}) => {
    test.setTimeout(60_000);
    const ui = labels[locale];
    const {management, writes, unexpectedWrites, state, readAfterWrite} = await setup(page, locale, (patch, data) => {
      for (const language of Object.keys(patch.templates) as Locale[]) data.templates[language].text = patch.templates[language];
      if (patch.inboundTemplates) data.inboundTrigger.templates.en.text = patch.inboundTemplates.en;
      if (patch.optOutLines) Object.assign(data.optOutLines, patch.optOutLines);
      data.contentRevision = "synthetic-revision-one";
      return {json: data};
    });
    const suffix = locale + "-" + ui.width + ".png";
    const view = management.getByRole("button", {name: ui.view, exact: true});
    await view.click();
    const settings = management.getByRole("group", {name: ui.settings, exact: true});
    const cap = settings.getByRole("spinbutton", {name: ui.cap, exact: true});
    await expect(cap).toBeDisabled();
    await expect(cap).toHaveValue("24");
    await cap.scrollIntoViewIfNeeded();
    await page.screenshot({path: "screenshots/running-content-sealed-" + suffix});
    await management.getByRole("button", {name: ui.closeSettings, exact: true}).click();

    await management.getByRole("button", {name: ui.edit, exact: true}).click();
    const editor = management.getByRole("region", {name: ui.edit, exact: true});
    await expect(editor.getByText(ui.scope, {exact: false})).toBeVisible();
    await expect(editor.getByText(ui.locked, {exact: false})).toBeVisible();
    await expect(editor.getByRole("spinbutton")).toHaveCount(0);
    await expect(editor).toHaveCSS("direction", locale === "he" ? "rtl" : "ltr");
    const primary = editor.getByRole("group", {name: ui.primary, exact: true});
    const text = primary.getByRole("textbox", {name: ui.primary + " (" + locale + ")", exact: true});
    await expect(text).toBeEditable();
    await expect(text).toHaveValue(originalTexts[locale]);
    const optOut = primary.getByRole("textbox", {name: ui.optOut, exact: true});
    await expect(optOut).toHaveValue(lines[locale]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ui.width + 1);
    await editor.getByText(ui.scope, {exact: false}).scrollIntoViewIfNeeded();
    await page.screenshot({path: "screenshots/running-content-future-" + suffix});

    await primary.getByText(ui.preview + " (" + locale + ")", {exact: true}).click();
    const preview = primary.getByRole("complementary", {name: ui.previewRegion, exact: true});
    await expect(preview.getByText(lines[locale], {exact: true})).toHaveCount(1);
    await expect(preview).not.toContainText(defaults[locale].text);
    await expect(preview).not.toContainText(originalTexts[locale].split("\n")[0]);
    const ending = originalTexts[locale].split("\n")[2];
    await expect(preview).toContainText(ending);
    expect((await preview.textContent())?.includes("\n" + ending)).toBe(true);
    // A real differently worded instruction must remain visible until the operator explicitly moves it.
    await text.fill(nextTexts[locale] + "\n" + manual[locale]);
    await expect(preview).toContainText(manual[locale]);
    await expect(preview.getByText(lines[locale], {exact: true})).toHaveCount(1);
    const move = primary.getByRole("button", {name: ui.move, exact: true});
    await expect(move).toBeVisible();
    await move.click();
    await expect(text).toHaveValue(nextTexts[locale]);
    await expect(optOut).toHaveValue(manual[locale]);
    await expect(preview.getByText(manual[locale], {exact: true})).toHaveCount(1);
    expect((await preview.textContent())?.split(manual[locale]).length).toBe(2);
    await expect(preview).not.toContainText(lines[locale]);
    await preview.scrollIntoViewIfNeeded();
    await page.screenshot({path: "screenshots/running-content-single-opt-out-" + suffix});
    await optOut.fill("");
    await expect(editor.getByRole("button", {name: ui.save, exact: true})).toBeDisabled();
    await optOut.fill(manual[locale]);
    const alternate = editor.getByRole("textbox", {name: ui.inbound + " (en)", exact: true});
    if (locale === "en") await alternate.fill("Future synthetic automatic text");
    await editor.getByRole("button", {name: ui.save, exact: true}).click();
    await expect(editor.getByText(ui.saved, {exact: true})).toBeVisible();
    expect(readAfterWrite()).toBeGreaterThan(0);
    expect(writes).toEqual([{expectedRevision: null, templates: {...originalTexts, [locale]: nextTexts[locale]},
      ...(locale === "en" ? {inboundTemplates: {en: "Future synthetic automatic text"}} : {}),
      optOutLines: {[locale]: manual[locale]}}]);
    expect(unexpectedWrites).toEqual([]);
    expect(state.defaultDailyCap).toBe(24);
    expect(state.optOutLines).toEqual({...lines, [locale]: manual[locale]});
    expect(state.templates.en.linkPreview).toBe(false);
    expect(state.inboundTrigger.templates.en.buttons).toEqual([{id: "synthetic-button", label: "Existing button"}]);
    await editor.getByRole("button", {name: ui.close, exact: true}).click();
    await management.getByRole("button", {name: ui.edit, exact: true}).click();
    await expect(text).toHaveValue(nextTexts[locale]);
    await expect(optOut).toHaveValue(manual[locale]);
    if (locale === "en") await expect(alternate).toHaveValue("Future synthetic automatic text");
  });
}

test("running campaign content: stale or unverified saves lock retry and older API stays read-only", async ({page}) => {
  test.setTimeout(45_000);
  const ui = labels.en;
  let attempts = 0;
  let failReadback = false;
  const {management, writes, unexpectedWrites} = await setup(page, "en", (patch, data) => {
    attempts++;
    if (attempts === 1) {
      data.contentRevision = "synthetic-concurrent-revision";
      data.templates.en.text = "Saved by another operator";
      return {status: 409, json: {message: "Campaign content changed"}};
    }
    if (attempts === 2) return {json: {...data, contentRevision: "synthetic-unverified-revision"}};
    // This PATCH actually commits; only the distinct, immediate GET fails.
    data.templates.en.text = patch.templates.en;
    data.contentRevision = "synthetic-accepted-before-get-400";
    failReadback = true;
    return {json: data};
  }, () => {
    if (!failReadback) return undefined;
    failReadback = false;
    return 400;
  });
  const button = management.getByRole("button", {name: ui.edit, exact: true});
  await button.click();
  const editor = management.getByRole("region", {name: ui.edit, exact: true});
  const text = editor.getByRole("textbox", {name: ui.primary + " (en)", exact: true});
  await text.fill("Retain my currently unsaved text");
  const save = editor.getByRole("button", {name: ui.save, exact: true});
  await save.click();
  await expect(editor.getByRole("alert")).toContainText("The campaign changed.");
  await expect(text).toHaveValue("Retain my currently unsaved text");
  await expect(save).toHaveCount(0);
  expect(writes).toHaveLength(1);
  await editor.getByRole("button", {name: ui.reload, exact: true}).click();
  await expect(text).toHaveValue("Saved by another operator");
  await text.fill("Keep the unverified draft");
  await save.click();
  await expect(editor.getByRole("alert")).toContainText("Could not confirm the save.");
  await expect(text).toHaveValue("Keep the unverified draft");
  await expect(save).toHaveCount(0);
  expect(writes).toHaveLength(2);
  expect(writes[1].expectedRevision).toBe("synthetic-concurrent-revision");

  await editor.getByRole("button", {name: ui.reload, exact: true}).click();
  await expect(text).toHaveValue("Saved by another operator");
  await text.fill("Committed but GET failed");
  await save.click();
  await expect(editor.getByRole("alert")).toContainText("Could not confirm the save.");
  await expect(text).toHaveValue("Committed but GET failed");
  await expect(save).toHaveCount(0);
  expect(writes).toHaveLength(3);
  await editor.getByRole("button", {name: ui.reload, exact: true}).click();
  await expect(text).toHaveValue("Committed but GET failed");
  await expect(editor.getByRole("alert")).toHaveCount(0);
  await expect(save).toBeDisabled();
  expect(writes).toHaveLength(3);

  const picker = management.getByRole("combobox", {name: ui.campaign, exact: true});
  for (const sealed of ["synthetic-sealed", "synthetic-legacy"]) {
    await picker.selectOption(sealed);
    await expect(management.getByRole("button", {name: ui.view, exact: true})).toBeEnabled();
    await expect(button).toHaveCount(0);
  }
  expect(unexpectedWrites).toEqual([]);
});
