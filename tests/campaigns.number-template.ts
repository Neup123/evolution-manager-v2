import { expect, test, type Locator, type Page } from "@playwright/test";

// These are synthetic browser contract journeys: real form, mock API and
// readback; no transport, live provider, or production mutation.
const locales = [
  { code: "en-US", slug: "en", dir: "ltr", new: "New template", edit: "Edit template", editButton: "Edit", name: "Template name", policy: "Configure campaign number policy", allowed: "Allow campaigns to use this number", region: "Campaign routing region", languages: "Campaign routing languages", cap: "Number cold-opening cap (optional)", save: "Save template", cancel: "Cancel", ttl: "Default TTL (seconds)", cumulative: "Cumulative mistakes mode", assignment: "Settings template assignments", templateLabel: "Settings template", scopeLabel: "Assignment scope", scopeText: "Instance default", assign: "Assign template", unassign: "Unassign" },
  { code: "he", slug: "he", dir: "rtl", new: "תבנית חדשה", edit: "עריכת תבנית", editButton: "עריכה", name: "שם התבנית", policy: "הגדרת מדיניות קמפיין למספר", allowed: "אפשר שימוש במספר בקמפיינים", region: "אזור ניתוב קמפיינים", languages: "שפות ניתוב קמפיינים", cap: "מכסת פניות חדשות למספר (רשות)", save: "שמירת תבנית", cancel: "ביטול", ttl: "זמן שמירה כברירת מחדל (שניות)", cumulative: "מצב שגיאות מצטברות", assignment: "שיוכי תבניות הגדרות", templateLabel: "תבנית הגדרות", scopeLabel: "סוג השיוך", scopeText: "ברירת המחדל של המספר", assign: "שיוך תבנית", unassign: "הסרת שיוך" },
  { code: "el", slug: "el", dir: "ltr", new: "Νέο πρότυπο", edit: "Επεξεργασία προτύπου", editButton: "Επεξεργασία", name: "Όνομα προτύπου", policy: "Ρύθμιση πολιτικής καμπανιών για τον αριθμό", allowed: "Να επιτρέπεται η χρήση του αριθμού σε καμπάνιες", region: "Περιοχή δρομολόγησης καμπάνιας", languages: "Γλώσσες δρομολόγησης καμπάνιας", cap: "Όριο νέων επαφών αριθμού (προαιρετικό)", save: "Αποθήκευση προτύπου", cancel: "Ακύρωση", ttl: "Προεπιλεγμένη διάρκεια cache (δευτερόλεπτα)", cumulative: "Λειτουργία σωρευτικών λαθών", assignment: "Αναθέσεις προτύπων ρυθμίσεων", templateLabel: "Πρότυπο ρυθμίσεων", scopeLabel: "Πεδίο ανάθεσης", scopeText: "Προεπιλογή αριθμού", assign: "Ανάθεση προτύπου", unassign: "Κατάργηση ανάθεσης" },
] as const;
const focusedSettings = process.env.EVOLUTION_FOCUSED_SETTINGS === "1";
const widths = focusedSettings ? [360,1280] : [360,768,1280];
const iso = "2026-12-29T00:00:00Z";
const policy = { allowed: true, region: " +30 ", languages: ["he", " x-private ", "he"], dailyCap: 20, optOutPausePercent: 8, warmup: { startedAt: iso, dailyCaps: [5, 10, 20] } };
const safety = { rateLimit: { instancePerMinute: 4, instancePerHour: 12, instancePerDay: 200, recipientPerMinute: 2, recipientPerDay: 8, maxConcurrentSends: 1, minimumIntervalMs: 900 }, outreach: { enabled: true, newOrDormantRecipientsPerDay: 22, dormantAfterDays: 180 }, suppression: { recipients: ["fixture,opaque@s.whatsapp.net"], allowlistEnabled: false, allowedRecipients: [] } };
const mistakes = { enabled: true, mode: "cumulative", charactersPerMistake: 250, minLetters: 1, maxLetters: 2, probability: 5 };
const inherited = { localReadTtlSeconds: null, localReadTtlOverrides: null, automationSafety: null, mistakesGenerator: null };
const initial = { campaigns: policy, localReadTtlSeconds: null, localReadTtlOverrides: { groupMetadata: 3600 }, automationSafety: safety, mistakesGenerator: mistakes };
type Fixture = { id: string; name: string; settings: Record<string, unknown>; createdAt: string; updatedAt: string };
async function initialize(page: Page, locale: string) {
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(30000);
  await page.addInitScript(language => {
    for (const [k,v] of Object.entries({apiUrl:location.origin,token:"synthetic-number-fixture",version:"2.4.0",provider:"api",i18nextLng:language})) localStorage.setItem(k,v);
  }, locale);
}
async function routingEvidence(dialog: Locator, region: Locator, languages: Locator, width: number) {
  await expect(region).toHaveAttribute("dir", "ltr");
  await expect(languages).toHaveAttribute("dir", "ltr");
  for (const field of [region, languages]) {
    await field.scrollIntoViewIfNeeded();
    await expect.poll(async () => {
      const b = await field.boundingBox();
      return !!b && b.width >= 44 && b.height >= 44 && b.x >= -1 && b.x + b.width <= width + 1;
    }).toBe(true);
  }
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
}
for (const locale of locales) test("number template create/edit routing parity and preserved settings: " + locale.slug, async ({page}) => {
  test.setTimeout(focusedSettings ? 90000 : 150000);
  await initialize(page, locale.code);
  const rows: Fixture[] = [
    { id:"existing", name:"Existing routing policy", settings:structuredClone(initial), createdAt:iso, updatedAt:iso },
    { id:"inherited", name:"Inherited settings", settings:structuredClone(inherited), createdAt:iso, updatedAt:iso },
  ];
  const writes: Array<{ endpoint: "create" | "edit"; body: { templateId?: string; name: string; settings?: Record<string, unknown> } }> = [];
  await page.route(url => url.pathname === "/instance/fetchInstances", r => r.fulfill({json:[]}));
  await page.route("**/settings-template/list", r => r.fulfill({json:rows}));
  await page.route("**/settings-template/create", async r => {
    const body = r.request().postDataJSON();
    writes.push({endpoint:"create",body});
    const row = { id:"created",name:body.name,settings:body.settings,createdAt:iso,updatedAt:iso };
    rows.push(row);
    await r.fulfill({json:row});
  });
  await page.route("**/settings-template/edit", async r => {
    const body = r.request().postDataJSON();
    writes.push({endpoint:"edit",body});
    const row = rows.find(item => item.id === body.templateId)!;
    row.name = body.name;
    if (body.settings !== undefined) row.settings = body.settings;
    await r.fulfill({json:row});
  });
  await test.step("Open authenticated settings templates", () => page.goto("/manager/settings-templates"));
  const openNew = page.getByRole("button",{name:locale.new, exact:true});
  const edit = (name:string) => page.locator("article").filter({has:page.getByRole("heading",{name,exact:true})}).getByRole("button",{name:locale.editButton,exact:true});
  const save = async (dialog:Locator) => {
    await dialog.getByRole("button",{name:locale.save,exact:true}).click();
    await expect(dialog).toBeHidden();
  };
  const cancel = async (dialog:Locator) => {
    await dialog.getByRole("button",{name:locale.cancel,exact:true}).click();
    await expect(dialog).toBeHidden();
  };
  for (const width of widths) {
    await page.setViewportSize({width,height:900});
    await test.step(`Create number template routing at ${width}px`, async () => {
    // Wait for the previous save notification to clear the top-right action.
    await expect(page.locator(".Toastify__toast")).toHaveCount(0, { timeout: 15000 });
    await openNew.click();
    const createDialog = page.getByRole("dialog",{name:locale.new});
    await expect(createDialog).toHaveAttribute("dir",locale.dir);
    await createDialog.getByRole("switch",{name:locale.policy,exact:true}).click();
    // A draft number-policy definition can be configured before authorizing it for campaigns.
    await createDialog.getByRole("switch",{name:locale.allowed,exact:true}).click();
    const createRegion = createDialog.getByLabel(locale.region,{exact:true});
    const createLanguages = createDialog.getByLabel(locale.languages,{exact:true});
    await expect(createRegion).toHaveValue("");
    await expect(createLanguages).toHaveValue("");
    await createRegion.fill("+30");
    await createLanguages.fill("he\nel");
    await routingEvidence(createDialog,createRegion,createLanguages,width);
    await page.screenshot({path:`screenshots/number-template-create-routing-${locale.slug}-${width}.png`,fullPage:true});
    if (width === 360) {
      await createDialog.getByLabel(locale.name,{exact:true}).fill("Created routing policy");
      await save(createDialog);
      expect(writes.at(-1)).toMatchObject({endpoint:"create",body:{settings:{campaigns:{allowed:false,region:"+30",languages:["he","el"]},localReadTtlSeconds:300,automationSafety:{rateLimit:{maxConcurrentSends:1}}}}});
      await edit("Created routing policy").click();
      const readback=page.getByRole("dialog",{name:locale.edit});
      await expect(readback.getByLabel(locale.region,{exact:true})).toHaveValue("+30");
      await expect(readback.getByLabel(locale.languages,{exact:true})).toHaveValue("he\nel");
      await cancel(readback);
    } else await cancel(createDialog);
    });

    await test.step(`Edit and verify preserved number policy at ${width}px`, async () => {
    await edit("Existing routing policy").click();
    const dialog = page.getByRole("dialog",{name:locale.edit});
    await expect(dialog).toHaveAttribute("dir",locale.dir);
    await expect(dialog.getByText(locale.cumulative,{exact:true})).toBeVisible();
    await expect(dialog.getByLabel(locale.ttl,{exact:true})).toHaveValue("");
    const region=dialog.getByLabel(locale.region,{exact:true}), languages=dialog.getByLabel(locale.languages,{exact:true});
    await expect(region).toHaveValue(policy.region);
    await expect(languages).toHaveValue(policy.languages.join("\n"));
    await routingEvidence(dialog,region,languages,width);
    await page.screenshot({path:`screenshots/number-template-edit-routing-${locale.slug}-${width}.png`,fullPage:true});
    if (width === 360) {
      // Changing only one policy field must not trim existing routing codes,
      // rewrite safety, or erase API-managed cumulative mistake settings.
      await dialog.getByLabel(locale.cap,{exact:true}).fill("19");
      await save(dialog);
      expect(rows.find(item=>item.id==="existing")!.settings).toEqual({...initial,campaigns:{...policy,dailyCap:19}});
    } else if (width === 1280) {
      await region.fill("+972");
      await languages.fill("en\nhe");
      await save(dialog);
      expect(rows.find(item=>item.id==="existing")!.settings).toEqual({...initial,campaigns:{...policy,dailyCap:19,region:"+972",languages:["en","he"]}});
      await edit("Existing routing policy").click();
      await expect(dialog.getByLabel(locale.region,{exact:true})).toHaveValue("+972");
      await expect(dialog.getByLabel(locale.languages,{exact:true})).toHaveValue("en\nhe");
      await expect(dialog.getByLabel(locale.cap,{exact:true})).toHaveValue("19");
      await cancel(dialog);
    } else await cancel(dialog);
    });
  }
  expect(writes).toHaveLength(3);
  // One grouped inheritance/rename check suffices: the same shared form and
  // API action are used in each locale.
  if (locale.slug === "en") await test.step("Rename, inherit or clear cache and campaign override", async () => {
    await edit("Inherited settings").click();
    const dialog = page.getByRole("dialog",{name:locale.edit});
    await expect(dialog.getByLabel(locale.ttl,{exact:true})).toHaveValue("");
    await dialog.getByLabel(locale.name,{exact:true}).fill("Renamed inherited settings");
    await save(dialog);
    expect(writes.at(-1)).toEqual({endpoint:"edit",body:{templateId:"inherited",name:"Renamed inherited settings"}});
    expect(rows.find(item=>item.id==="inherited")!.settings).toEqual(inherited);
    await edit("Renamed inherited settings").click();
    const cacheInheritance=dialog.getByRole("switch",{name:"Use instance cache overrides",exact:true});
    await expect(cacheInheritance).toHaveAttribute("aria-checked","true");
    await cacheInheritance.scrollIntoViewIfNeeded();
    await page.screenshot({path:"screenshots/number-template-cache-inherited-en.png",fullPage:true});
    await cacheInheritance.click();
    await save(dialog);
    expect(rows.find(item=>item.id==="inherited")!.settings).toEqual({...inherited,localReadTtlOverrides:{}});
    await edit("Renamed inherited settings").click();
    await expect(cacheInheritance).toHaveAttribute("aria-checked","false");
    await cacheInheritance.scrollIntoViewIfNeeded();
    await page.screenshot({path:"screenshots/number-template-cache-explicit-empty-en.png",fullPage:true});
    await cacheInheritance.click();
    await save(dialog);
    expect(rows.find(item=>item.id==="inherited")!.settings).toEqual(inherited);
    await edit("Renamed inherited settings").click();
    await dialog.getByRole("switch",{name:locale.policy,exact:true}).click();
    await dialog.getByRole("switch",{name:locale.allowed,exact:true}).click();
    await dialog.getByLabel(locale.region,{exact:true}).fill("+30");
    await dialog.getByLabel(locale.languages,{exact:true}).fill("el");
    await save(dialog);
    expect(rows.find(item=>item.id==="inherited")!.settings).toEqual({...inherited,campaigns:{allowed:false,region:"+30",languages:["el"]}});
    await edit("Renamed inherited settings").click();
    await dialog.getByRole("switch",{name:locale.policy,exact:true}).click();
    await save(dialog);
    expect(rows.find(item=>item.id==="inherited")!.settings).toEqual(inherited);
  });

  // The actual instance edit surface uses the same localized shared
  // generator fields. Capture only that changed panel in this same matrix.
  const instanceSettings = {
    rejectCall:false,msgCall:"",groupsIgnore:false,alwaysOnline:false,readMessages:false,readStatus:false,syncFullHistory:false,
    localReadTtlSeconds:420,localReadTtlOverrides:{groupMetadata:3600},automationSafety:safety,mistakesGenerator:mistakes,
  };
  await page.route(url => url.pathname === "/instance/fetchInstances",r=>r.fulfill({json:[{id:"fixture-number",name:"FixtureNumber",profileName:"Synthetic Number",connectionStatus:"open",integration:"WHATSAPP-BAILEYS",token:"fixture-only",Setting:instanceSettings}]}));
  await page.route("**/settings/find/FixtureNumber",r=>r.fulfill({json:instanceSettings}));
  await page.route("**/settings-template/bindings/FixtureNumber",r=>r.fulfill({json:[{id:"fixture-binding",instanceId:"fixture-number",templateId:"existing",scope:"instance",target:"",Template:rows[0]}]}));
  await page.route("**/chat/findContacts/FixtureNumber",r=>r.fulfill({json:[]}));
  await test.step("Open real instance settings view with synthetic data", () => page.goto("/manager/instance/fixture-number/settings"));
  const modeCard=page.getByText(locale.cumulative,{exact:true}).locator("..");
  await expect(modeCard).toContainText("250");
  const assignment=page.getByRole("region",{name:locale.assignment});
  const templateSelect=assignment.getByRole("combobox",{name:locale.templateLabel,exact:true});
  const scopeSelect=assignment.getByRole("combobox",{name:locale.scopeLabel,exact:true});
  await expect(scopeSelect.locator("option:checked")).toHaveText(locale.scopeText);
  await expect(assignment.locator("bdi").filter({hasText:"Existing routing policy"}).first().locator("..").locator("..")).toContainText(locale.scopeText);
  for (const width of widths) await test.step(`Instance assignment and cumulative mode at ${width}px`, async () => {
    await page.setViewportSize({width,height:900});
    await assignment.scrollIntoViewIfNeeded();
    for (const control of [templateSelect,scopeSelect,assignment.getByRole("button",{name:locale.assign,exact:true}),assignment.getByRole("button",{name:locale.unassign,exact:true})]) {
      await expect.poll(async()=>{const b=await control.boundingBox();return !!b&&b.height>=44&&b.width>=44&&b.x>=-1&&b.x+b.width<=width+1;}).toBe(true);
    }
    await page.screenshot({path:`screenshots/number-instance-assignments-${locale.slug}-${width}.png`,fullPage:true});
    await modeCard.scrollIntoViewIfNeeded();
    const bounds=await modeCard.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(-1);
    expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width+1);
    await page.screenshot({path:`screenshots/number-instance-mistakes-${locale.slug}-${width}.png`,fullPage:true});
  });
});

test("number settings do not erase API-managed cumulative mistakes or unrelated settings",async({page})=>{
  test.setTimeout(60000);
  await initialize(page,"en-US");
  const original = {
    rejectCall:false,msgCall:"",groupsIgnore:false,alwaysOnline:false,readMessages:false,readStatus:false,syncFullHistory:false,
    localReadTtlSeconds:420,localReadTtlOverrides:{groupMetadata:3600},automationSafety:safety,mistakesGenerator:mistakes,
  };
  let saved:Record<string,unknown> = structuredClone(original);
  let settingsAvailable=false;
  const writes:Record<string,unknown>[]=[];
  const instance = {id:"fixture-number",name:"FixtureNumber",profileName:"Synthetic Number",connectionStatus:"open",integration:"WHATSAPP-BAILEYS",token:"fixture-only",Setting:original};
  await page.route(url => url.pathname === "/instance/fetchInstances",r=>r.fulfill({json:[instance]}));
  await page.route("**/settings/find/FixtureNumber",r=>settingsAvailable?r.fulfill({json:saved}):r.fulfill({status:503,json:{message:"Synthetic settings unavailable"}}));
  await page.route("**/settings/set/FixtureNumber",async r=>{
    const body=r.request().postDataJSON();
    writes.push(body);
    saved={...saved,...body};
    await r.fulfill({json:{settings:saved}});
  });
  await page.route("**/settings-template/list",r=>r.fulfill({json:[]}));
  await page.route("**/settings-template/bindings/FixtureNumber",r=>r.fulfill({json:[]}));
  await page.route("**/chat/findContacts/FixtureNumber",r=>r.fulfill({json:[]}));
  await test.step("Open instance with failed settings GET", () => page.goto("/manager/instance/fixture-number/settings"));
  const always=page.getByRole("switch",{name:"Always Online",exact:true});
  const generator=page.getByRole("switch",{name:"Enable mistakes generator",exact:true});
  const form=page.locator("form").filter({has:always});
  await test.step("Failed GET leaves no writable form and no POST", async () => {
    await expect(page.getByText("Current settings could not be loaded. Nothing can be saved until they are available.",{exact:true})).toBeVisible({timeout:20000});
    await expect(always).toHaveCount(0);
    await expect(form).toHaveCount(0);
    expect(writes).toHaveLength(0);
    await page.screenshot({path:"screenshots/number-instance-settings-unavailable-en.png",fullPage:true});
  });
  await test.step("Retry loads persisted cumulative mode", async () => {
    settingsAvailable=true;
    await page.getByRole("button",{name:"Retry loading settings",exact:true}).click();
    await expect(form.getByText("Cumulative mistakes mode",{exact:true})).toBeVisible();
  });
  await expect(form.getByText("Characters per mistake:",{exact:false})).toContainText("250");
  await expect(form.getByLabel("Chance (%)",{exact:true})).toHaveCount(0);
  await expect(generator).toHaveAttribute("aria-checked","true");
  await test.step("Unrelated settings save omits preserved policies", async () => {
  await always.click();
  await form.getByRole("button",{name:"Save",exact:true}).click();
  await expect.poll(()=>writes.length).toBe(1);
  expect(writes[0]).not.toHaveProperty("mistakesGenerator");
  expect(writes[0]).not.toHaveProperty("automationSafety");
  expect(writes[0]).not.toHaveProperty("localReadTtlSeconds");
  expect(writes[0]).not.toHaveProperty("localReadTtlOverrides");
  expect(saved).toEqual({...original,alwaysOnline:true});
  await expect(form.getByRole("button",{name:"Save",exact:true})).toBeEnabled();
  });
  await test.step("Cumulative toggle preserves mode and interval through readback", async () => {
  await page.reload();
  await expect(always).toHaveAttribute("aria-checked","true");
  await expect(generator).toHaveAttribute("aria-checked","true");
  await generator.click();
  await form.getByRole("button",{name:"Save",exact:true}).click();
  await expect.poll(()=>writes.length).toBe(2);
  expect(writes[1].mistakesGenerator).toEqual({...mistakes,enabled:false});
  expect(saved).toEqual({...original,alwaysOnline:true,mistakesGenerator:{...mistakes,enabled:false}});
  await page.reload();
  await expect(form.getByText("Cumulative mistakes mode",{exact:true})).toBeVisible();
  await expect(generator).toHaveAttribute("aria-checked","false");
  });
});
