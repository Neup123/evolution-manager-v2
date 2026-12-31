import { expect, test, type Locator, type Page } from "@playwright/test";

const sizes = [360, 768, 1280];
const locales = [
  { code: "en-US", missingTemplate: "No template for the recipient language", totals: "Campaign totals", capacity: "Sending number capacity", capacityTable: "Capacity table", manualLookup: "Enter ID manually", dir: "ltr", navigation: "Campaign views", stats: "Campaign statistics", byNumber: "By sending number", successful: "Successful", optedOut: "Opted out", export: "Results exports", planning: "Planning preview", recipients: "Recipient assignments", reason: "Reason unavailable", create: "Campaign creation draft", template: "Message template", preview: "Message preview", picker: "Campaign variables", advanced: "Advanced", insert: "Insert variable", name: "Template name", newTemplate: "New template", safety: "Automation safety & pacing", protection: "Configure campaign number policy", warmup: "Warm-up start (UTC)", caps: "Warm-up daily caps", cancel: "Cancel", close: "Close", save: "Save template" },
  { code: "he", missingTemplate: "אין תבנית לשפת הנמען", totals: "סיכום קמפיין", capacity: "קיבולת מספרים שולחים", capacityTable: "טבלת קיבולת", manualLookup: "הזנת מזהה ידנית", dir: "rtl", navigation: "תצוגות קמפיין", stats: "סטטיסטיקת קמפיין", byNumber: "לפי מספר שולח", successful: "הצלחות", optedOut: "הוסרו", export: "ייצוא תוצאות", planning: "תצוגה מקדימה של התכנון", recipients: "שיוכי נמענים", reason: "הסיבה אינה זמינה", create: "טיוטת קמפיין", template: "תבנית הודעה", preview: "תצוגת הודעה", picker: "משתני קמפיין", advanced: "מתקדם", insert: "הוספת משתנה", name: "שם התבנית", newTemplate: "תבנית חדשה", safety: "בטיחות וקצב שליחה", protection: "הגדרת מדיניות קמפיין למספר", warmup: "תחילת חימום (UTC)", caps: "מכסות חימום יומיות", cancel: "ביטול", close: "סגירה", save: "שמירת תבנית" },
  { code: "el", missingTemplate: "Δεν υπάρχει πρότυπο για τη γλώσσα του παραλήπτη", totals: "Σύνολα καμπάνιας", capacity: "Χωρητικότητα αριθμών αποστολής", capacityTable: "Πίνακας χωρητικότητας", manualLookup: "Χειροκίνητη εισαγωγή αναγνωριστικού", dir: "ltr", navigation: "Προβολές καμπάνιας", stats: "Στατιστικά καμπάνιας", byNumber: "Ανά αριθμό αποστολής", successful: "Επιτυχίες", optedOut: "Εξαιρέθηκαν", export: "Εξαγωγές αποτελεσμάτων", planning: "Προεπισκόπηση προγραμματισμού", recipients: "Αναθέσεις παραληπτών", reason: "Η αιτία δεν είναι διαθέσιμη", create: "Πρόχειρο καμπάνιας", template: "Πρότυπο μηνύματος", preview: "Προεπισκόπηση μηνύματος", picker: "Μεταβλητές καμπάνιας", advanced: "Για προχωρημένους", insert: "Εισαγωγή μεταβλητής", name: "Όνομα προτύπου", newTemplate: "Νέο πρότυπο", safety: "Ασφάλεια και ρυθμός αποστολής", protection: "Ρύθμιση πολιτικής καμπανιών για τον αριθμό", warmup: "Έναρξη προθέρμανσης (UTC)", caps: "Ημερήσια όρια προθέρμανσης", cancel: "Ακύρωση", close: "Κλείσιμο", save: "Αποθήκευση προτύπου" },
] as const;
const iso = "2026-12-24T10:00:00Z";
const day = "2026-12-24";
const totals = { recipients: 6, sent: 2, failed: 0, replied: 1, optOuts: 1, successes: 1, replyRate: 1/6, optOutRate: 1/6, successRate: 1/6 };
const receipt = { name: "recipient.lastWroteToUs", defaultAllowed: false, contextOnly: true, model: "Recipient", field: "lastWroteToUs", group: "advanced", label: { en: "Last wrote to us", he: "כתב לנו לאחרונה", el: "Τελευταίο μήνυμα" }, example: { en: "24 Dec 2026", he: "24 בדצמ׳ 2026", el: "24 Δεκ 2026" } };

async function initialize(page: Page, locale: string) {
  await page.addInitScript(language=>{
    for (const [key,value] of Object.entries({apiUrl:location.origin,token:"synthetic-audit",version:"2.4.0",provider:"api",i18nextLng:language})) localStorage.setItem(key,value);
  }, locale);
  await page.route("**/instance/fetchInstances", route=>route.fulfill({json:[{id:"sender-a",name:"Number A"}]}));
  await page.route("**/campaigns/", route=>route.fulfill({json:{campaigns:[{id:"demo",name:"Campaign audit",state:"draft"}]}}));
  await page.route("**/campaigns/*/replies", route=>route.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", route=>route.fulfill({status:204}));
  await page.route("**/campaigns/demo", route=>route.fulfill({json:{id:"demo",name:"Campaign audit",state:"draft",templates:{en:{text:"Hello"}},variableDefaults:{},defaultDailyCap:25,sendingWindow:{startHour:9,endHour:22}}}));
  await page.route("**/campaigns/demo/stats", route=>route.fulfill({json:{totals,outcomes:[{statusId:null,name:"Unmarked",color:null,count:1,rate:1/6},{statusId:"custom",name:"Custom appointment",color:"#16804b",count:2,rate:2/6},{statusId:"pending",name:"Pending",color:null,count:3,rate:.5}],byInstance:[{...totals,recipients:2,instanceId:"sender-a"},{...totals,recipients:4,sent:0,failed:0,replied:0,optOuts:0,successes:0,replyRate:0,optOutRate:0,successRate:0,instanceId:""}],byLanguage:[{...totals,language:"he"}],timeSeries:[{date:day,sent:2,replied:1,optOuts:1,successes:1}]}}));
  await page.route("**/campaigns/demo/preview", route=>route.fulfill({json:{
    asOf:iso,recipientCount:2,assignedCount:1,
    assignments:[
      {phone:"+12025550101",instanceId:"sender-a",language:"en",template:{text:"Synthetic planning message"},outreachCategory:"NEW",sendBlockers:["coordinates_missing"]},
      {phone:"+12025550102",excluded:"missing_template",blockers:[{tier:"number",reason:"futureApiReason",instanceId:"sender-a"}],capBlocks:[{instanceId:"sender-a",category:"NEW",tiers:["number"]}]},
    ],
    numbers:[{instanceId:"sender-a",privateDailyCap:50,campaignDailyCap:45,effectiveCap:45,coldOpeningsUsed:6,remaining:39,projectedColdOpenings:0,projectedRemaining:39,plannedRecipients:1,breakdown:[{language:"en",region:"+30",recipients:1}]}],
    variableSources:{"recipient.lastWroteToUs":{custom:0,database:1,default:0,unknownStored:0,missing:0,unassigned:1}},
  }}));
  await page.route("**/campaigns/variable-fields",route=>route.fulfill({json:{fields:[receipt,{name:"recipient.phone",group:"recipient",defaultAllowed:false,contextOnly:true,model:"Recipient",field:"phone",label:{en:"Phone",he:"טלפון",el:"Τηλέφωνο"},example:{en:"+306900000000",he:"+306900000000",el:"+306900000000"}}]}}));
  await page.route("**/campaigns/opt-out-line-defaults",route=>route.fulfill({json:{en:{text:"Reply STOP to leave.",keyword:"STOP"}}}));
}

async function touch(element: Locator, width: number) {
  await expect(element).toBeVisible();
  // Radix scales the dialog while opening. Measure the settled target, not a transient transform.
  await expect.poll(async()=>{
    const bounds=await element.boundingBox();
    return !!bounds && bounds.width >= 44 && bounds.height >= 44;
  }).toBe(true);
  const bounds = await element.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeGreaterThanOrEqual(44);
  expect(bounds!.height).toBeGreaterThanOrEqual(44);
  expect(bounds!.x).toBeGreaterThanOrEqual(-1);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
}

for (const locale of locales) test("issue 185 visual audit: " + locale.code, async ({page})=>{
  test.setTimeout(150000);
  await initialize(page, locale.code);
  await page.goto("/manager/campaigns");
  const shell=page.locator("section[dir]").first();
  const nav=page.getByRole("navigation",{name:locale.navigation});
  const tabs=nav.getByRole("button");
  const preview=page.getByRole("complementary",{name:locale.preview});
  const picker=page.getByRole("region",{name:locale.picker});
  const language=locale.code === "en-US" ? "en" : locale.code;
  for (const width of sizes) {
    await page.setViewportSize({width,height:900});
    await expect(shell).toHaveAttribute("dir",locale.dir);
    const languageTrigger=page.locator("button:has(svg.lucide-languages)");
    const themeTrigger=page.locator("header button:has(svg.lucide-sun)");
    await touch(languageTrigger,width);await touch(themeTrigger,width);
    const signOut=page.locator("header").first().getByRole("button",{name:language==="he"?"התנתקות":language==="el"?"Αποσύνδεση":"Sign out",exact:true});
    const signDialog=page.getByRole("dialog");
    for(const exit of ["close","escape","outside","cancel"]){
      await signOut.focus();await page.keyboard.press("Enter");await expect(signDialog).toBeVisible();await expect(signDialog).toHaveAttribute("dir",locale.dir);
      if(exit==="close")await signDialog.getByRole("button",{name:locale.close,exact:true}).click();
      else if(exit==="escape")await page.keyboard.press("Escape");
      else if(exit==="outside")await page.mouse.click(1,1);
      else await signDialog.getByRole("button",{name:locale.cancel,exact:true}).click();
      await expect(signDialog).toBeHidden();await expect(signOut).toBeFocused();
    }

    await expect(tabs).toHaveCount(6);
    for(const button of await tabs.all()){
      await touch(button,width);
      expect(await button.locator("span").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      await button.click();
      await expect(button).toHaveAttribute("aria-current","page");
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    }
    await tabs.nth(4).click();
    await nav.screenshot({path:"screenshots/185-navigation-"+language+"-"+width+".png"});

    await tabs.nth(2).click();
    const stats=page.getByRole("region",{name:locale.stats});
    const breakdown=stats.getByRole("region",{name:locale.byNumber});
    const unmarked=language==="he"?"טרם סומן":language==="el"?"Χωρίς σήμανση":"Unmarked";
    const percent=new Intl.NumberFormat(locale.code,{style:"percent",maximumFractionDigits:1});
    await expect(stats.getByText(unmarked+": 1 · "+percent.format(1/6),{exact:true})).toBeVisible();
    await expect(stats.getByText("Custom appointment: 2 · "+percent.format(2/6),{exact:true})).toBeVisible();
    await expect(stats).not.toContainText(/16\.666666|33\.333333/);
    const unsent=language==="he"?"לא משויך":language==="el"?"Χωρίς ανάθεση":"Unassigned";
    await expect(breakdown.getByText(unsent,{exact:true}).filter({visible:true})).toBeVisible();
    await expect(breakdown.getByText("Number A",{exact:true}).filter({visible:true})).toBeVisible();
    if(width<1280){
      const known=breakdown.getByRole("article").filter({has:page.getByRole("heading",{name:"Number A",exact:true})});
      const unassigned=breakdown.getByRole("article").filter({has:page.getByRole("heading",{name:unsent,exact:true})});
      await expect(known.getByText(locale.successful,{exact:true})).toBeVisible();
      await expect(unassigned.getByText(locale.successful,{exact:true})).toBeVisible();
      await expect(known.locator("dt").filter({hasText:locale.successful}).locator("..").locator("dd")).toHaveText("1");
      await expect(unassigned.locator("dt").filter({hasText:locale.successful}).locator("..").locator("dd")).toHaveText("0");
    } else await expect(breakdown.getByRole("columnheader",{name:locale.successful,exact:true})).toBeVisible();
    const optOutBar=stats.getByRole("progressbar",{name:new RegExp("^"+locale.optedOut+" · ")});
    await expect(optOutBar).toBeVisible();
    await expect(optOutBar).toHaveAttribute("value","1");
    for(const bar of await stats.getByRole("progressbar").all()){
      const name=(await bar.getAttribute("aria-label")) ?? "";
      expect(name).not.toMatch(/optedOut|\d{4}-\d{2}-\d{2}/);
      await expect(bar).toHaveAttribute("max","2");
    }
    const exports=stats.getByRole("group",{name:locale.export});
    for(const button of await exports.getByRole("button").all()) await touch(button,width);
    await stats.getByLabel(locale.totals,{exact:true}).screenshot({path:"screenshots/185-statistics-totals-"+language+"-"+width+".png"});
    await exports.scrollIntoViewIfNeeded();
    await page.screenshot({path:"screenshots/185-statistics-timeline-exports-"+language+"-"+width+".png"});
    await breakdown.screenshot({path:"screenshots/185-statistics-"+language+"-"+width+".png"});

    await tabs.nth(4).click();
    const plan=page.getByRole("region",{name:locale.planning});
    await touch(plan.getByRole("combobox").first(),width);
    for(const [name,stem] of [[language==="he"?"טבלת מקורות משתנים":language==="el"?"Πίνακας πηγών μεταβλητών":"Variable sources table","variables"],[language==="he"?"טבלת שיוכים למספרים":language==="el"?"Πίνακας αναθέσεων αριθμών":"Sender assignments table","sender-assignment"],[language==="he"?"טבלת שפה ואזור":language==="el"?"Πίνακας γλώσσας και περιοχής":"Language and region table","region"]]){
      const table=plan.getByRole("region",{name,exact:true});await expect(table).toHaveAttribute("tabindex","0");await table.focus();await expect(table).toBeFocused();
      await table.screenshot({path:`screenshots/handoff-planning-${stem}-${language}-${width}.png`});
      if(await table.evaluate(el=>el.scrollWidth>el.clientWidth+1)){await table.evaluate(el=>{el.scrollLeft=getComputedStyle(el).direction==="rtl"?-el.scrollWidth:el.scrollWidth;});expect(await table.evaluate(el=>Math.abs(el.scrollLeft))).toBeGreaterThan(0);await table.screenshot({path:`screenshots/handoff-planning-${stem}-end-${language}-${width}.png`});}
    }
    const capacity=plan.getByRole("region",{name:locale.capacity,exact:true});
    const capacityTable=capacity.getByRole("region",{name:locale.capacityTable,exact:true});
    await expect(capacityTable.getByRole("row")).toHaveCount(2);
    await capacity.screenshot({path:"screenshots/185-planning-capacity-"+language+"-"+width+".png"});
    if(await capacityTable.evaluate(el=>el.scrollWidth>el.clientWidth+1)){
      await capacityTable.evaluate(el=>{el.scrollLeft=getComputedStyle(el).direction==="rtl"?-el.scrollWidth:el.scrollWidth;});
      expect(await capacityTable.evaluate(el=>Math.abs(el.scrollLeft))).toBeGreaterThan(0);
      await capacity.screenshot({path:"screenshots/185-planning-capacity-end-"+language+"-"+width+".png"});
    }
    const assignment=plan.getByRole("region",{name:locale.recipients});
    await expect(assignment.getByText(locale.missingTemplate,{exact:true})).toBeVisible();
    await expect(assignment).toContainText(locale.reason);
    await expect(assignment).not.toContainText("futureApiReason");
    await expect(plan.locator("time")).not.toHaveText(iso);
    await expect(assignment).toHaveAttribute("tabindex","0");
    await assignment.focus();
    await expect(assignment).toBeFocused();
    expect(await assignment.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
    await assignment.screenshot({path:"screenshots/185-planning-"+language+"-"+width+".png"});
    await assignment.evaluate(el=>{el.scrollLeft=getComputedStyle(el).direction==="rtl"?-el.scrollWidth:el.scrollWidth;});
    expect(await assignment.evaluate(el=>Math.abs(el.scrollLeft))).toBeGreaterThan(0);
    await assignment.screenshot({path:"screenshots/185-planning-end-"+language+"-"+width+".png"});
    expect(await plan.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);

    await tabs.nth(3).click();
    const draft=page.getByRole("region",{name:locale.create});
    const sample=language==="he"?"שלום לבדיקה":language==="el"?"Μήνυμα δοκιμής":"Synthetic preview message";
    await draft.getByLabel(locale.template,{exact:true}).fill(sample);
    await expect(preview).toContainText(sample);
    const footer=preview.getByText("Reply STOP to leave.",{exact:true});
    await expect(footer).toHaveCount(1);
    expect(await footer.evaluate(el=>getComputedStyle(el).direction)).toBe("ltr");
    expect(await preview.getByText(sample,{exact:true}).evaluate(el=>getComputedStyle(el).direction)).toBe(language==="he"?"rtl":"ltr");
    await preview.screenshot({path:"screenshots/185-preview-"+language+"-"+width+".png"});
    const phoneOption=picker.locator('option[value="field:recipient.phone"]');await expect(phoneOption).toHaveCount(1);
    expect(await phoneOption.textContent()).toContain(language==="he"?"\u2066+306900000000\u2069":"+306900000000");
    await expect(phoneOption).toHaveAttribute("value","field:recipient.phone");
    const advanced=picker.locator("summary").filter({hasText:locale.advanced});
    await touch(advanced,width);
    await advanced.click();
    const choice=picker.getByRole("button",{name:receipt.label[language as keyof typeof receipt.label]+" · "+receipt.example[language as keyof typeof receipt.example]});
    await touch(choice,width);
    await choice.click();
    const insert=picker.getByRole("button",{name:locale.insert,exact:true});
    await touch(insert,width);
    await picker.screenshot({path:"screenshots/185-variable-picker-"+language+"-"+width+".png"});
    await insert.click();
    await expect(draft.getByLabel(locale.template,{exact:true})).toHaveValue(new RegExp("recipient\\.lastWroteToUs"));
  }

  const saves: unknown[]=[];
  await page.route("**/settings-template/list",route=>route.fulfill({json:[{id:"existing-audit-template",name:"Existing synthetic audit",settings:{},createdAt:iso,updatedAt:iso}]}));
  await page.route("**/settings-template/create",async route=>{
    saves.push(route.request().postDataJSON());
    await route.fulfill({json:{id:"synthetic-audit-template"}});
  });
  await page.goto("/manager/settings-templates");
  const open=page.getByRole("button",{name:locale.newTemplate,exact:true});
  for(const width of sizes){
    await page.setViewportSize({width,height:900});
    const dialog=page.getByRole("dialog",{name:locale.newTemplate});
    await touch(open,width);
    await open.click();
    await expect(dialog).toHaveAttribute("dir",locale.dir);
    const close=dialog.getByRole("button",{name:locale.close,exact:true});
    const formScroller=dialog.locator('[data-slot="settings-template-scroll"]');
    const expectSeparateClose=async()=>{
      await touch(close,width);
      await expect(close).toBeInViewport({ratio:1});
      await expect.poll(()=>dialog.evaluate(el=>el.scrollTop)).toBe(0);
      await expect.poll(async()=>{
        const [button,scroller]=await Promise.all([close.boundingBox(),formScroller.boundingBox()]);
        return !!button && !!scroller && button.y+button.height<=scroller.y;
      }).toBe(true);
    };
    await expectSeparateClose();
    const heading=dialog.getByRole("heading",{name:locale.safety,exact:true});
    await heading.evaluate(el=>el.scrollIntoView({block:"start"}));
    await expect(heading).toBeInViewport();
    await expect(dialog.getByRole("button",{name:locale.manualLookup,exact:true})).toHaveCount(2);
    await page.screenshot({path:"screenshots/185-safety-form-"+language+"-"+width+".png"});
    await expectSeparateClose();
    await close.click();
    await expect(dialog).toBeHidden();await expect(open).toBeFocused();
    await open.focus();await page.keyboard.press("Enter");await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();await expect(open).toBeFocused();
    await open.click(); await expect(dialog).toBeVisible(); await page.mouse.click(1,1); await expect(dialog).toBeHidden(); await expect(open).toBeFocused();
    await open.click();
    const cancel=dialog.getByRole("button",{name:locale.cancel,exact:true});
    const save=dialog.getByRole("button",{name:locale.save,exact:true});
    await cancel.scrollIntoViewIfNeeded();
    await expect.poll(()=>formScroller.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    await expectSeparateClose();
    await touch(cancel,width); await touch(save,width);
    await page.screenshot({path:"screenshots/185-safety-footer-"+language+"-"+width+".png"});
    await save.focus();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await expectSeparateClose();
    if(width!==1280){
      await cancel.click(); await expect(dialog).toBeHidden(); await expect(open).toBeFocused();
    } else {
      await dialog.getByLabel(locale.name,{exact:true}).fill("Synthetic safety audit");
      await dialog.getByRole("switch",{name:locale.protection,exact:true}).click();
      const date=dialog.getByLabel(locale.warmup,{exact:true});
      await expect(date).toHaveAttribute("type","datetime-local");
      await date.fill("2027-01-05T10:00");
      await dialog.getByLabel(locale.caps,{exact:true}).fill("10, 20, 30");
      await save.click(); await expect(dialog).toBeHidden(); await expect(open).toBeFocused();
    }
    const editName=language==="he"?"עריכה":language==="el"?"Επεξεργασία":"Edit";
    const editTitle=language==="he"?"עריכת תבנית":language==="el"?"Επεξεργασία προτύπου":"Edit template";
    const edit=page.locator("article").filter({hasText:"Existing synthetic audit"}).getByRole("button",{name:editName,exact:true});
    const editDialog=page.getByRole("dialog",{name:editTitle});
    for(const exit of ["close","escape","outside","cancel"]){
      await edit.focus();await page.keyboard.press("Enter");await expect(editDialog).toBeVisible();
      if(exit==="close")await editDialog.getByRole("button",{name:locale.close,exact:true}).click();
      else if(exit==="escape")await page.keyboard.press("Escape");
      else if(exit==="outside")await page.mouse.click(1,1);
      else await editDialog.getByRole("button",{name:locale.cancel,exact:true}).click();
      await expect(editDialog).toBeHidden();await expect(edit).toBeFocused();
    }
  }
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({settings:{campaigns:{warmup:{startedAt:"2027-01-05T10:00:00Z",dailyCaps:[10,20,30]}}}});
});
