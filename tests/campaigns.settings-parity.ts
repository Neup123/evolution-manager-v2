import { test, expect, type Page, type Locator } from "@playwright/test";

const text = {
  en: {
    manage: "Manage campaigns", campaign: "Campaign", edit: "Edit draft", view: "View campaign settings",
    close: "Close settings", settings: "Campaign settings", name: "Campaign name", message: "Template (en)",
    audience: "Campaign audience", senders: "Campaign sending numbers", routing: "Message routing",
    outcomes: "Reply outcome setup", preview: "Message preview (en)", insert: "Insert a variable (en)",
    secret: "Signing secret is configured but never displayed.", sealed: "Read-only: only drafts can be edited.",
    regionValue: "Recipient value", schedule: "Sending schedule", inbound: "Inbound trigger",
    previewRegion: "Message preview", variables: "Campaign variables", numberSetup: "Number setup", lang: "en-US",
  },
  he: {
    manage: "ניהול קמפיינים", campaign: "קמפיין", edit: "עריכת טיוטה", view: "הצגת הגדרות הקמפיין",
    close: "סגירת הגדרות", settings: "הגדרות קמפיין", name: "שם הקמפיין", message: "תבנית (en)",
    audience: "קהל היעד של הקמפיין", senders: "מספרי השליחה של הקמפיין", routing: "ניתוב הודעות",
    outcomes: "הגדרת סטטוסים לתשובות", preview: "תצוגה מקדימה של ההודעה (en)", insert: "הוספת משתנה (en)",
    secret: "מפתח החתימה מוגדר אך לא מוצג.", sealed: "לצפייה בלבד: ניתן לערוך רק טיוטות.",
    regionValue: "ערך הנמען", schedule: "לוח זמנים לשליחה", inbound: "תגובה לפנייה נכנסת",
    previewRegion: "תצוגת הודעה", variables: "משתני קמפיין", numberSetup: "הגדרת מספר", lang: "he",
  },
  el: {
    manage: "Διαχείριση καμπανιών", campaign: "Καμπάνια", edit: "Επεξεργασία πρόχειρου", view: "Προβολή ρυθμίσεων καμπάνιας",
    close: "Κλείσιμο ρυθμίσεων", settings: "Ρυθμίσεις καμπάνιας", name: "Όνομα καμπάνιας", message: "Πρότυπο (en)",
    audience: "Κοινό καμπάνιας", senders: "Αριθμοί αποστολής καμπάνιας", routing: "Δρομολόγηση μηνυμάτων",
    outcomes: "Ρύθμιση καταστάσεων απαντήσεων", preview: "Προεπισκόπηση μηνύματος (en)", insert: "Εισαγωγή μεταβλητής (en)",
    secret: "Το μυστικό υπογραφής έχει οριστεί αλλά δεν εμφανίζεται ποτέ.", sealed: "Μόνο για ανάγνωση: μπορείτε να επεξεργαστείτε μόνο πρόχειρα.",
    regionValue: "Τιμή παραλήπτη", schedule: "Πρόγραμμα αποστολής", inbound: "Ενεργοποίηση από εισερχόμενο",
    previewRegion: "Προεπισκόπηση μηνύματος", variables: "Μεταβλητές καμπάνιας", numberSetup: "Ρύθμιση αριθμού", lang: "el",
  },
} as const;

const writeOnlySecret = "synthetic-webhook-secret-should-not-appear";
function fixtureCampaign(id: string) {
  return {
    id, name: "  Synthetic community newsletter  ", startDate: "2027-01-05", endDate: "2027-01-15",
    sendingWindow: {startHour: 10, endHour: 20}, defaultDailyCap: 24, hourlyCap: 5, cooldownDays: 14,
    optOutPausePercent: 12, audience: {sources: ["imported"], combine: "OR", preserved: {example: true}},
    participatingInstances: ["unlisted-synthetic-sender"], fallbackLanguage: "en",
    routingRules: [
      {dimension: "language", recipientValue: "en", senderValue: "en", enforcement: "prefer", preserved: {example: true}},
      {dimension: "region", recipientValue: "+30", senderValue: "+30", enforcement: "mandatory"},
    ],
    optOutKeywords: {en: ["STOP"], he: ["הסר"], el: ["ΔΙΑΚΟΠΗ"], fr: ["NE PAS\nENVOYER"]},
    optOutLines: {en: "Please reply STOP to opt out here.", he: "להסרה השיבו הסר.", el: "Για εξαίρεση, απαντήστε ΔΙΑΚΟΠΗ."},
    templates: {en: {text: "Hello {{name}}", linkPreview: false}, he: {text: "שלום"}, el: {text: "Γεια σας"}},
    variableDefaults: {name: "Guest"},
    inboundTrigger: {delayMinutes: 45, existing: true, newRecipients: false, messageMode: "different", templates: {
      en: {text: "Thanks for writing", buttons: [{id:"read_more",label:"Read more"}]},
    }},
    outcomeStatuses: [{id: "qualified", name: "Qualified", color: "#15803d", countsAsSuccess: true, labelId: "retained-label"}],
    webhook: {targetUrl: "https://example.test/synthetic", signingSecret: writeOnlySecret},
  };
}

async function setup(page: Page, locale: string) {
  const draft: Record<string, unknown> = fixtureCampaign("settings-draft");
  const sealed = fixtureCampaign("settings-sealed");
  const priorSend = fixtureCampaign("settings-prior-send");
  const writes: Record<string, unknown>[] = [];
  const unexpectedWrites: string[] = [];
  const detail = (row: Record<string, unknown>, reason: null | "sealed-after-start" | "has-send-records") => {
    const {webhook, ...fields} = row;
    const target = webhook as {targetUrl: string} | undefined;
    return {
      ...fields, ...(target ? {webhook: {targetUrl: target.targetUrl, configured: true}} : {}),
      editability: {editable: reason === null, reason, lockedOutcomeStatusIds: ["qualified"]},
    };
  };
  await page.addInitScript(lang => {
    localStorage.setItem("apiUrl", location.origin);
    localStorage.setItem("token", "test-only");
    localStorage.setItem("version", "2.4.0");
    localStorage.setItem("provider", "api");
    localStorage.setItem("i18nextLng", lang);
  }, locale);
  await page.route(url => url.pathname === "/instance/fetchInstances", route => route.fulfill({json: [{
    id:"synthetic-settings-number", name:"Synthetic Business Connection", integration:"WHATSAPP-BUSINESS",
    connectionStatus:"open", ownerJid:"12025550144@s.whatsapp.net", number:"12025550144",
    businessId:"synthetic-business-id", token:"synthetic-instance-credential", _count:{Chat:0,Contact:0,Message:0},
  }]}));
  await page.route(url => url.pathname === "/campaigns/" || url.pathname.startsWith("/campaigns/"), async route => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (method === "PATCH" && path === "/campaigns/settings-draft") {
      const patch = route.request().postDataJSON() as Record<string, unknown>;
      writes.push(patch);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) delete draft[key]; else draft[key] = value;
      }
      return route.fulfill({json: detail(draft, null)});
    }
    if (method !== "GET") {
      unexpectedWrites.push(method+" "+path);
      return route.fulfill({status: 405, json: {message: "No non-draft writes in this fixture"}});
    }
    if (path === "/campaigns/") return route.fulfill({json:{campaigns: [
      {id: "settings-draft", name: draft.name, state: "draft"},
      {id: "settings-sealed", name: sealed.name, state: "completed"},
      {id: "settings-prior-send", name: priorSend.name, state: "draft"},
    ]}});
    if (path === "/campaigns/settings-draft") return route.fulfill({json: detail(draft, null)});
    if (path === "/campaigns/settings-sealed") return route.fulfill({json: detail(sealed, "sealed-after-start")});
    if (path === "/campaigns/settings-prior-send") return route.fulfill({json: detail(priorSend, "has-send-records")});
    if (path.endsWith("/senders")) return route.fulfill({json: {senders:[
      {id: "synthetic-athens", name: "Synthetic Athens", selected: false, enrolled: false, ready: true},
      {id: "synthetic-piraeus", name: "Synthetic Piraeus", selected: false, enrolled: false, ready: true},
    ]}});
    if (path.endsWith("/opt-out-line-defaults")) return route.fulfill({json: {
      en:{text:"To opt out, reply STOP.", keyword:"STOP"},
      he:{text:"להסרה השיבו הסר.", keyword:"הסר"},
      el:{text:"Για εξαίρεση, απαντήστε ΔΙΑΚΟΠΗ.", keyword:"ΔΙΑΚΟΠΗ"},
    }});
    if (path.endsWith("/variable-fields")) return route.fulfill({json: {fields: []}});
    if (path.endsWith("/replies")) return route.fulfill({json: {conversations: [], hasMore: false}});
    return route.fulfill({json: []});
  });
  return {writes, unexpectedWrites};
}

test("structured draft edit preserves legacy config and confirms persisted values without unlocking tracked status fields", async ({page}) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(10_000);
  const {writes, unexpectedWrites} = await setup(page, "en-US");
  await page.goto("/manager/campaigns");
  await page.getByRole("button", {name: "Manage campaigns", exact: true}).click();
  const view = page.getByRole("region", {name: "Manage campaigns", exact: true});
  const picker = view.getByRole("combobox", {name: "Campaign", exact: true});
  await picker.selectOption("settings-draft");
  await view.getByRole("button", {name: "Edit draft"}).click();
  const settings = view.getByRole("group", {name: "Campaign settings"});
  const audience = settings.getByRole("group", {name: "Campaign audience"});
  const scope = settings.getByRole("group", {name: "Campaign sending numbers"});
  const routing = settings.getByRole("group", {name: "Message routing"});
  const outcomes = settings.getByRole("group", {name: "Reply outcome setup"});
  await expect(settings.getByLabel("Campaign name")).toHaveValue("  Synthetic community newsletter  ");
  await settings.getByLabel("Daily cap per number").fill("23");
  await audience.getByRole("checkbox", {name: "Existing contacts and chats"}).check();
  await audience.getByLabel("Combine sources").selectOption("AND");
  await scope.getByRole("checkbox", {name: "Synthetic Athens"}).check();
  const region = routing.getByRole("group", {name: "Rule 2", exact: true});
  await region.getByLabel("Sending number value").fill("+3021");
  await expect(outcomes.getByLabel("Status ID")).toBeDisabled();
  await expect(outcomes.getByLabel("Counts as success")).toBeDisabled();
  await expect(outcomes.getByLabel("Contact label ID (optional)")).toBeDisabled();
  await expect(outcomes.getByRole("button", {name: "Remove status"})).toBeDisabled();
  await outcomes.getByLabel("Display name").fill("Qualified for follow-up");
  await expect(settings.getByLabel("Current webhook URL")).toHaveValue("https://example.test/synthetic");
  await expect(settings.getByText("Signing secret is configured but never displayed.",{exact:false})).toBeVisible();

  await expect(settings.getByLabel("Opt-out line (en)")).toHaveValue("Please reply STOP to opt out here.");
  await settings.getByRole("button",{name:"Use default opt-out line (en)"}).click();
  await expect(settings.getByLabel("Opt-out line (en)")).toHaveValue("To opt out, reply STOP.");
  await expect(settings.getByLabel("Opt-out keywords (en)")).toHaveValue("STOP");
  await settings.getByLabel("Opt-out keywords (en)").fill("STOP\nPAUSE");
  await expect(settings.getByLabel("Opt-out keywords (fr)")).toHaveValue("NE PAS ENVOYER");

  const editor = settings.getByRole("textbox", {name: "Template (en)", exact: true});
  await expect(editor).toHaveValue("Hello {{name}}");
  await editor.press("End");
  // This fixture deliberately includes an alternate inbound English
  // message too. Anchor the picker and preview to the actual list template.
  const composer = editor.locator("xpath=../..");
  await composer.getByText("Insert a variable (en)", {exact: true}).click();
  const variables = composer.getByRole("region", {name: "Campaign variables"});
  await variables.getByLabel("Variable name").fill("community");
  await variables.getByLabel("Default value").fill("Athens");
  await variables.getByRole("button", {name: "Insert variable", exact: true}).click();
  await expect(editor).toHaveValue("Hello {{name}}{{community}}");
  await composer.getByText("Message preview (en)", {exact:true}).click();
  await expect(composer.getByText("Hello GuestAthens", {exact:true})).toBeVisible();
  await view.getByRole("button", {name: "Save changes", exact:true}).click();
  await expect(view.getByRole("status").filter({hasText: "Draft saved."})).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    defaultDailyCap: 23,
    audience: {sources: ["imported","contacts"], combine:"AND", preserved:{example:true}},
    participatingInstances: ["unlisted-synthetic-sender","synthetic-athens"],
    routingRules: [
      {dimension:"language", preserved:{example:true}},
      {dimension:"region", senderValue:"+3021", enforcement:"mandatory"},
    ],
    variableDefaults: {name: "Guest", community: "Athens"},
    outcomeStatuses: [{id:"qualified", name:"Qualified for follow-up", countsAsSuccess:true, labelId:"retained-label"}],
    optOutLines: {he:"להסרה השיבו הסר.",el:"Για εξαίρεση, απαντήστε ΔΙΑΚΟΠΗ."},
    optOutKeywords: {en:["STOP","PAUSE"],fr:["NE PAS\nENVOYER"]},
  });
  expect(writes[0].optOutLines).not.toHaveProperty("en");
  for (const field of ["name","webhook","inboundTrigger","hourlyCap"]) {
    expect(writes[0]).not.toHaveProperty(field);
  }
  await view.getByRole("button", {name: "Edit draft"}).click();
  await expect(settings.getByLabel("Campaign name")).toHaveValue("  Synthetic community newsletter  ");
  await expect(settings.getByLabel("Daily cap per number")).toHaveValue("23");
  await expect(settings.getByLabel("Combine sources")).toHaveValue("AND");
  await expect(scope.getByRole("checkbox",{name:"unlisted-synthetic-sender"})).toBeChecked();
  await expect(scope.getByRole("checkbox",{name:"Synthetic Athens"})).toBeChecked();
  await expect(region.getByLabel("Sending number value")).toHaveValue("+3021");
  await expect(outcomes.getByLabel("Display name")).toHaveValue("Qualified for follow-up");
  await expect(editor).toHaveValue("Hello {{name}}{{community}}");
  await expect(settings.getByLabel("Opt-out line (en)")).toHaveValue("To opt out, reply STOP.");
  await expect(settings.getByRole("button",{name:"Use default opt-out line (en)"})).toHaveCount(0);
  await expect(settings.getByLabel("Opt-out keywords (en)")).toHaveValue("STOP\nPAUSE");
  await expect(settings.getByLabel("Opt-out keywords (fr)")).toHaveValue("NE PAS ENVOYER");
  await expect(settings.getByLabel("Inbound message (en)")).toHaveValue("Thanks for writing");
  await view.getByRole("button", {name:"Cancel edit"}).click();
  await picker.selectOption("settings-prior-send");
  await expect(view.getByText("Read-only: this campaign already has send records.",{exact:false})).toBeVisible();
  await expect(view.getByRole("button", {name:"Edit draft"})).toHaveCount(0);
  await expect(view.getByRole("button", {name:"Delete draft"})).toHaveCount(0);
  expect(unexpectedWrites).toEqual([]);
});

// Targeted acceptance may exercise one representative viewport per language.
// Normal CI retains all nine viewport/language combinations.
const focusedViewport = {en: 1280, he: 360, el: 768};
for (const locale of ["en", "he", "el"] as const) {
  const widths = process.env.CAMPAIGN_SETTINGS_FOCUSED === "1" ? [focusedViewport[locale]] : [360, 768, 1280];
  for (const width of widths) {
    test("campaign settings edit and sealed readback evidence: "+locale+" "+width, async ({page}) => {
      test.setTimeout(60_000);
      page.setDefaultTimeout(10_000);
      await page.setViewportSize({width, height: 900});
      const t=text[locale];
      const {writes, unexpectedWrites}=await setup(page,t.lang);
      await page.goto("/manager/campaigns");
      await page.getByRole("button",{name:t.manage,exact:true}).click();
      const view=page.getByRole("region",{name:t.manage,exact:true});
      const campaign=view.getByRole("combobox",{name:t.campaign,exact:true});
      await campaign.selectOption("settings-draft");
      await view.getByRole("button",{name:t.edit}).click();
      const settings=view.getByRole("group",{name:t.settings});
      await expect(settings.getByLabel(t.name,{exact:true})).toBeEditable();
      for(const field of [t.audience,t.senders,t.routing,t.outcomes]) await expect(settings.getByRole("group",{name:field,exact:true})).toBeVisible();
      const capture=async (step:string,target:Locator)=>{
        await target.scrollIntoViewIfNeeded();
        await expect(target).toBeInViewport();
        await page.screenshot({path:"screenshots/campaign-settings-"+step+"-"+locale+"-"+width+".png"});
      };
      // Capture each verified pane before moving to the next independent pane.
      // Route names and duplicated English inbound composers remain explicitly scoped.
      await capture("edit-schedule",settings.getByRole("group",{name:t.schedule,exact:true}));
      await capture("edit-audience",settings.getByRole("group",{name:t.audience,exact:true}));
      await capture("edit-senders",settings.getByRole("group",{name:t.senders,exact:true}));
      const routing=settings.getByRole("group",{name:t.routing,exact:true});
      const regionValue=routing.getByRole("textbox",{name:t.regionValue,exact:true}).nth(1);
      await expect(regionValue).toHaveValue("+30");
      await expect(regionValue).toHaveAttribute("dir","ltr");
      await capture("edit-routing",regionValue);
      await capture("edit-outcomes",settings.getByRole("group",{name:t.outcomes,exact:true}));
      const editor=settings.getByRole("textbox",{name:t.message,exact:true});
      await expect(editor).toHaveValue("Hello {{name}}");
      const composer=editor.locator("xpath=../..");
      const preview=composer.locator("aside[aria-label]");
      await test.step("Open the primary template preview",async()=>{
        await composer.getByText(t.preview,{exact:true}).click();
        await expect(preview).toHaveAttribute("aria-label",t.previewRegion);
        await capture("edit-template-preview",preview);
      });
      await test.step("Open the primary template variable picker",async()=>{
        await composer.getByText(t.insert,{exact:true}).click();
        await capture("edit-template-variables",composer.getByRole("region",{name:t.variables,exact:true}));
      });
      await capture("edit-inbound",settings.getByRole("group",{name:t.inbound,exact:true}));
      const webhook=settings.getByRole("group",{name:"Webhook",exact:true});
      await expect(webhook.getByText(t.secret,{exact:false})).toBeVisible();
      await capture("edit-webhook",webhook);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
      await campaign.selectOption("settings-sealed");
      await expect(view.getByText(t.sealed,{exact:false})).toBeVisible();
      await view.getByRole("button",{name:t.view,exact:true}).click();
      await expect(settings.getByLabel(t.name,{exact:true})).toHaveValue("  Synthetic community newsletter  ");
      await expect(settings.getByLabel(t.name,{exact:true})).toBeDisabled();
      await expect(editor).toHaveValue("Hello {{name}}");
      await expect(editor).toBeDisabled();
      await expect(view.getByRole("button",{name:t.edit,exact:true})).toHaveCount(0);
      await composer.getByText(t.preview,{exact:true}).click();
      await expect(webhook.getByText(t.secret,{exact:false})).toBeVisible();
      await expect(page.getByText(writeOnlySecret,{exact:false})).toHaveCount(0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
      await capture("readonly-reason",view.getByText(t.sealed,{exact:false}));
      await expect(preview).toHaveAttribute("aria-label",t.previewRegion);
      await capture("readonly-template",preview);
      await view.getByRole("button",{name:t.close,exact:true}).click();
      await expect(settings).toHaveCount(0);
      await page.goto("/manager/instance/synthetic-settings-number/dashboard");
      const provisioning=page.getByRole("region",{name:t.numberSetup,exact:true});
      await expect(provisioning.getByText("Synthetic Business Connection",{exact:true})).toBeVisible();
      await expect(provisioning.getByText("12025550144",{exact:true})).toBeVisible();
      await expect(provisioning.getByText("synthetic-business-id",{exact:true})).toBeVisible();
      await expect(provisioning.getByText("synthetic-instance-credential",{exact:false})).toHaveCount(0);
      await expect(provisioning.getByRole("textbox")).toHaveCount(0);
      await capture("number-readonly",provisioning);
      expect(writes).toEqual([]);
      expect(unexpectedWrites).toEqual([]);
    });
  }
}
