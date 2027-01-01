import { expect, test, type Locator, type Page } from "@playwright/test";

// Synthetic populated views supplement the focused #185 matrix. All campaign and chat
// requests are intercepted, and any unexpected write fails rather than reaching transport.
const names = {
  "Manage campaigns": ["ניהול קמפיינים", "Διαχείριση καμπανιών"],
  "Campaign": ["קמפיין", "Καμπάνια"],
  "Edit draft": ["עריכת טיוטה", "Επεξεργασία πρόχειρου"],
  "Delete draft": ["מחיקת טיוטה", "Διαγραφή πρόχειρου"],
  "Confirm deletion": ["אישור מחיקה", "Επιβεβαίωση διαγραφής"],
  "Cancel": ["ביטול", "Ακύρωση"],
  "Start date": ["תאריך התחלה", "Ημερομηνία έναρξης"],
  "New variable name": ["שם משתנה חדש", "Όνομα νέας μεταβλητής"],
  "Enable inbound trigger": ["הפעלת תגובה לפנייה נכנסת", "Ενεργοποίηση εισερχόμενης απόκρισης"],
  "Advanced campaign settings": ["הגדרות קמפיין מתקדמות", "Προχωρημένες ρυθμίσεις καμπάνιας"],
  "Action": ["פעולה", "Ενέργεια"],
  "Cancel edit": ["ביטול עריכה", "Ακύρωση επεξεργασίας"],
  "Campaign numbers": ["מספרי הקמפיין", "Αριθμοί καμπάνιας"],
  "Approve number": ["אישור מספר", "Έγκριση αριθμού"],
  "Safety review": ["בדיקת בטיחות", "Έλεγχος ασφάλειας"],
  "Review number holds and follow-ups": ["בדיקת השהיות מספרים והודעות המשך", "Έλεγχος παύσεων αριθμών και συνεχειών"],
  "Review release pause": ["בדיקת שחרור השהיה", "Έλεγχος άρσης παύσης"],
  "Confirm safety review": ["אישור בדיקת בטיחות", "Επιβεβαίωση ελέγχου ασφάλειας"],
  "Evidence and reason": ["ראיות וסיבת ההחלטה", "Στοιχεία και αιτιολογία"],
  "View audit history": ["הצגת היסטוריית הבדיקה", "Προβολή ιστορικού"],
  "Review skip": ["בדיקת דילוג", "Έλεγχος παράλειψης"],
  "Review keep": ["בדיקת השארה", "Έλεγχος διατήρησης"],
  "Review false positive": ["בדיקת זיהוי שגוי", "Έλεγχος ψευδώς θετικού"],
  "Confirm false positive": ["אישור זיהוי שגוי", "Επιβεβαίωση ψευδώς θετικού"],
  "Search phone or name": ["חיפוש שם או מספר טלפון", "Αναζήτηση ονόματος ή τηλεφώνου"],
  "Outcome status": ["סטטוס טיפול", "Κατάσταση αποτελέσματος"],
  "Insert a variable value": ["הוספת ערך משתנה", "Εισαγωγή τιμής μεταβλητής"],
  "Variable": ["משתנה", "Μεταβλητή"],
  "Write a reply": ["כתיבת תשובה", "Γράψτε απάντηση"],
  "Quick replies": ["תשובות מהירות", "Γρήγορες απαντήσεις"],
  "New quick reply": ["תשובה מהירה חדשה", "Νέα γρήγορη απάντηση"],
  "Add quick reply": ["הוספת תשובה מהירה", "Προσθήκη γρήγορης απάντησης"],
  "Remove quick reply: ": ["הסרת תשובה מהירה: ", "Αφαίρεση γρήγορης απάντησης: "],
  "Retro-match messages": ["התאמת הודעות קודמות", "Αντιστοίχιση προηγούμενων μηνυμάτων"],
  "Sent message matches table": ["טבלת התאמות הודעות שנשלחו", "Πίνακας αντιστοίχισης απεσταλμένων"],
  "Preview matches": ["תצוגת התאמות", "Προεπισκόπηση αντιστοιχιών"],
  "Add selected as already sent": ["הוספת הנבחרים כהודעות שנשלחו", "Προσθήκη επιλεγμένων ως ήδη σταλμένων"],
  "Send from": ["שליחה מ־", "Αποστολή από"],
  "Back": ["חזרה", "Πίσω"],
  "Save outcome": ["שמירה", "Αποθήκευση αποτελέσματος"],
  "Marked by": ["סומן על ידי", "Σημειώθηκε από"],
  "Campaign conversations": ["שיחות קמפיין", "Συνομιλίες καμπάνιας"],
  "Selected conversation": ["השיחה שנבחרה", "Επιλεγμένη συνομιλία"],
} as const;
const stamp="2026-12-29T12:00:00Z";
const campaigns=[{id:"demo",name:"Demo campaign",state:"draft"},{id:"running",name:"Running campaign",state:"running"}];
const definition={
  id:"demo",name:"Demo campaign",defaultDailyCap:10,cooldownDays:14,fallbackLanguage:"en",
  startDate:"2027-01-05",endDate:"2027-01-15",sendingWindow:{startHour:10,endHour:21},hourlyCap:6,
  optOutPausePercent:25,warmup:{startedAt:stamp,dailyCaps:[5,10,20]},
  templates:{en:{text:"Hello {{name}} https://example.invalid/synthetic",linkPreview:true},he:{text:"שלום {{name}} https://example.invalid/synthetic",linkPreview:false},el:{text:"Γεια σου {{name}} https://example.invalid/synthetic",linkPreview:true}},
  variableDefaults:{name:"Friend"},audience:{sources:["imported","contacts"],combine:"AND"},participatingInstances:"all",routingRules:[{dimension:"region",recipientValue:"+30",senderValue:"+30",enforcement:"mandatory"}],
  optOutKeywords:{en:["STOP"],he:["הסר"],el:["παύση"]},optOutLines:{en:"To opt out, reply STOP.",he:"להסרה, השיבו הסר.",el:"Για εξαίρεση, απαντήστε παύση."},
  webhook:{targetUrl:"https://example.invalid/webhook",configured:true},inboundTrigger:{delayMinutes:2880,existing:true,newRecipients:false,messageMode:"different",templates:{en:{text:"Thanks for writing"}}},
};
// Same server-shaped catalog entries used in campaigns.spec.ts; no invented database values.
const fields=[
  {name:"contact.pushName",defaultAllowed:true,model:"Contact",field:"pushName",group:"recipient",label:{en:"WhatsApp name",he:"שם בוואטסאפ",el:"Όνομα WhatsApp"},example:{en:"David Cohen",he:"דוד כהן",el:"Δαβίδ Κοέν"}},
  {name:"sender.name",defaultAllowed:false,model:"Sender",field:"name",group:"recipient",label:{en:"Sender name",he:"שם השולח",el:"Όνομα αποστολέα"},example:{en:"Athens",he:"אתונה",el:"Αθήνα"}},
];
const current={phone:"+12025550101",statusId:"needs-follow-up",note:"Synthetic review note",markedBy:"Test operator",markedAt:stamp};
const statuses=[{id:"needs-follow-up",name:"Needs follow-up",color:"#b45309",countsAsSuccess:false},{id:"custom",name:"Confirmed appointment",color:"#16804b",countsAsSuccess:true}];
const inbound={id:"reply",direction:"inbound",text:"Hello! Is there an appointment?",createdAt:"2026-12-23T12:05:00Z"};
const answer={id:"out",direction:"outbound",text:"Thank you for writing.",createdAt:"2026-12-23T12:06:00Z"};
const conversations=[
  {phone:"+12025550101",name:"Miriam Cohen",outcomeStatusId:"needs-follow-up",outcomeStatusName:"Needs follow-up",replies:[inbound]},
  {phone:"+12025550102",name:"David Cohen",outcomeStatusId:"custom",outcomeStatusName:"Confirmed appointment",replies:[inbound,answer]},
  {phone:"+12025550103",name:"Unreplied recipient",replies:[]},
  {phone:"+12025550104",name:"Pending outcome",replied:true,outcomeStatusId:null,replies:[]},
  {phone:"+12025550105",name:"Activity only",replied:true,replyEvidence:"activity",replies:[]},
].map(row=>({...row,campaignId:"demo",instanceId:"sender-id",language:"en",optedOut:false}));

async function installFixture(page:Page, baseURL:string, locale:string, unexpectedWrites:string[]) {
  const origin=new URL(baseURL).origin;
  await page.addInitScript(language=>{
    for(const [key,value] of Object.entries({apiUrl:location.origin,token:"synthetic-handoff",version:"2.4.0",provider:"api",i18nextLng:language}))localStorage.setItem(key,value);
  },locale);
  await page.route("**/*",async route=>{
    const request=route.request(), url=new URL(request.url()), p=url.pathname, method=request.method();
    if(url.origin!==origin)return route.abort();
    const json=(data:unknown,status=200)=>route.fulfill({status,json:data});
    if(p==="/instance/fetchInstances")return json([{id:"sender-id",name:"Sender A"}]);
    if(p==="/campaigns/")return json({campaigns});
    if(p==="/campaigns/variable-fields")return json({fields});
    if(p==="/campaigns/opt-out-line-defaults")return json(Object.fromEntries(Object.entries(definition.optOutLines).map(([k,text])=>[k,{text,keyword:definition.optOutKeywords[k as keyof typeof definition.optOutKeywords][0]}])));
    if(p.endsWith("/replies/initialize-outcomes")&&method==="POST")return route.fulfill({status:204});
    if(p.startsWith("/campaigns/operator/")){
      if(method!=="GET"){unexpectedWrites.push(p);return json({},409);}
      if(p.endsWith("/follow-ups"))return json([{campaignId:"c",campaignName:"Follow-up campaign",parentCampaignId:"demo",phone:"+12025550101",reason:"unavailable"}]);
      if(p.endsWith("/audit"))return json([{action:"keep",operator:"Test reviewer",evidence:"Verified stored evidence",recordedAt:stamp,outcome:"kept"}]);
      if(p.endsWith("/unattributed-observations"))return json([{id:"observation",messageId:"message-1",jid:"123@lid",messageText:"Please stop by",observedAt:stamp,candidates:[{id:"archive-record",instanceName:"Sender A"}]}]);
      return json({globalHold:{generation:"hold-1",observedAt:stamp,legacyUntracked:true},numbers:[{instanceId:"sender-id",name:"Sender A",decision:"paused",reason:"threshold_crossed",pause:{generation:"pause-1",pausedAt:stamp,threshold:25,numerator:1,denominator:4}}]});
    }
    if(p.startsWith("/campaigns/")){
      if(p.endsWith("/retro-match/preview")&&method==="POST")return json({candidates:[{phone:"+12025550101",instanceId:"sender-id",messageId:"msg-1",language:"en",sentAt:"2026-12-20T10:00:00Z",similarity:95},{phone:"+12025550102",instanceId:"sender-id",messageId:"msg-2",language:"he",sentAt:"2026-12-21T10:00:00Z",similarity:91}]});
      if(method!=="GET"){unexpectedWrites.push(p);return json({},409);}
      if(p.endsWith("/replies"))return json({conversations:p.includes("/demo/")?conversations:[]});
      if(p.endsWith("/history"))return json({messages:[{id:"campaign",sentAt:"2026-12-23T12:00:00Z",fromMe:true,messageType:"conversation",deletedAt:null,projection:{text:"Campaign message"},campaignStart:true},{id:"old",sentAt:"2026-12-22T12:00:00Z",fromMe:false,messageType:"conversation",deletedAt:null,projection:{text:"Earlier message"},campaignStart:false}],nextCursor:null});
      if(p.endsWith("/outcome-statuses"))return json(statuses);
      if(p.endsWith("/outcome"))return json({current,history:[current]});
      if(p.endsWith("/reply-variables"))return json({values:{"contact.pushName":"Miriam","sender.name":"Sender A"},imported:{greeting:"Welcome"},timezoneKnown:true});
      if(p.endsWith("/senders"))return json({senders:[{id:"sender-id",name:"Sender A",enrolled:true,selected:true,ready:true},{id:"new",name:"New number",enrolled:false,selected:true,ready:true}]});
      if(p==="/campaigns/demo"||p==="/campaigns/running")return json({...definition,id:p.endsWith("running")?"running":"demo",name:p.endsWith("running")?"Running campaign":"Demo campaign",editability:{editable:!p.endsWith("running"),reason:p.endsWith("running")?"sealed-after-start":null,lockedOutcomeStatusIds:[]}});
      return json({},404);
    }
    if(p.startsWith("/chat/"))return json(p.includes("findContacts")?[{remoteJid:"12025550101@s.whatsapp.net",pushName:"Miriam"}]:p.includes("findMessages")?{messages:{records:[]}}:[]);
    if(p.startsWith("/instance/")||p.startsWith("/settings-template/")||method!=="GET"){
      if(method!=="GET")unexpectedWrites.push(p);
      return json({},404);
    }
    return route.continue();
  });
}

for(const locale of ["en","he","el"] as const)test("campaign handoff populated screens: "+locale,async({page,baseURL})=>{
  test.setTimeout(240000);
  const writes:string[]=[];
  const t=(key:keyof typeof names)=>locale==="en"?key:names[key][locale==="he"?0:1];
  await installFixture(page,baseURL??"http://127.0.0.1:4173",locale==="en"?"en-US":locale,writes);
  const button=(key:keyof typeof names,scope:Page|Locator=page)=>scope.getByRole("button",{name:t(key),exact:true});
  const label=(key:keyof typeof names,scope:Page|Locator=page)=>scope.getByLabel(t(key),{exact:true});
  const region=(key:keyof typeof names)=>page.getByRole("region",{name:t(key),exact:true});
  const nav=(index:number)=>page.locator("nav").filter({has:button("Manage campaigns")}).getByRole("button").nth(index);
  for(const width of [360,768,1280]){
    await page.setViewportSize({width,height:900});await page.goto("/manager/campaigns");
    await expect(page.locator("section[dir]").first()).toHaveAttribute("dir",locale==="he"?"rtl":"ltr");
    const captured=new Set<string>();
    const capture=async (name:string,target:Locator)=>{
      await expect(target).toBeVisible();await target.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest"}));await expect(target).toBeInViewport();
      await page.screenshot({path:`screenshots/handoff-${name}-${locale}-${width}.png`,animations:"disabled"});captured.add(name);
    };
    await nav(0).click();const manage=region("Manage campaigns");await label("Campaign",manage).selectOption("demo");
    await capture("manage-list",button("Edit draft",manage));await button("Delete draft",manage).click();
    await capture("draft-delete-confirmation",manage.getByRole("group",{name:t("Confirm deletion")}));await button("Cancel",manage).click();await button("Edit draft",manage).click();
    await capture("draft-edit-schedule",label("Start date",manage));
    // The accessible label can include the controlled textarea's value. Select the actual fixture body, not a fragile label representation.
    const textareas=manage.locator("textarea");const textIndex=await textareas.evaluateAll(nodes=>nodes.findIndex(n=>(n as HTMLTextAreaElement).value.includes("Hello {{name}}")));
    expect(textIndex).toBeGreaterThanOrEqual(0);await capture("draft-edit-template",textareas.nth(textIndex));
    await capture("draft-edit-variables",label("New variable name",manage));await capture("draft-edit-inbound",label("Enable inbound trigger",manage));
    await manage.getByText(t("Advanced campaign settings"),{exact:true}).click();
    const routingIndex=await textareas.evaluateAll(nodes=>nodes.findIndex(n=>(n as HTMLTextAreaElement).value.includes("dimension")&&(n as HTMLTextAreaElement).value.includes("mandatory")));
    expect(routingIndex).toBeGreaterThanOrEqual(0);await capture("draft-edit-advanced-routing",textareas.nth(routingIndex));
    await capture("draft-edit-webhook",label("Action",manage));await button("Cancel edit",manage).click();await label("Campaign",manage).selectOption("running");
    await capture("number-enrollment",button("Approve number",region("Campaign numbers")));

    await nav(1).click();await nav(0).click();const safety=region("Safety review");
    await button("Review number holds and follow-ups",safety).click();await capture("operator-overview",button("Review release pause",safety));
    await button("Review release pause",safety).click();const review=safety.getByRole("group",{name:t("Confirm safety review"),exact:true});
    await capture("operator-pause-confirmation",label("Evidence and reason",review));await button("View audit history",review).click();
    await capture("operator-audit",review.getByText("Verified stored evidence",{exact:false}));await button("Cancel",review).click();
    await button("Review skip",safety).click();await capture("operator-held-followup-confirmation",label("Evidence and reason",review));await button("Cancel",review).click();
    await button("Review keep",safety).first().click();await capture("operator-observation",review.getByText("Please stop by",{exact:true}));
    await button("Review false positive",review).click();await capture("operator-false-positive",button("Confirm false positive",review));

    await nav(1).click();const row=page.getByRole("button",{name:/12025550101/});await expect(row).toBeVisible();
    const search=label("Search phone or name");await capture("replies-list",search);await search.fill("Miriam");
    await expect(page.getByRole("button",{name:/12025550102/})).toHaveCount(0);await capture("replies-live-search",row);await row.click();
    const aside=page.getByRole("complementary",{name:t("Campaign conversations")});
    if(width<1280)await expect(aside).toBeHidden();else await expect(aside).toBeVisible();
    await capture("reply-outcome",label("Outcome status"));await capture("reply-history",page.getByRole("log"));
    const picker=page.locator("details").filter({has:page.getByText(t("Insert a variable value"),{exact:true})});
    await picker.locator("summary").first().click();await label("Variable",picker).selectOption("sender.name");
    await capture("reply-variable-picker",label("Variable",picker));await picker.locator("summary").first().click();
    const quick=page.locator("details").filter({has:page.locator("summary").filter({hasText:t("Quick replies")})});
    await quick.locator("summary").click();const newQuick=label("New quick reply",quick);await newQuick.fill("Synthetic quick reply");
    const add=button("Add quick reply",quick);await expect(add).toBeEnabled();await add.click();
    await expect(quick.getByRole("button",{name:t("Remove quick reply: ")+"Synthetic quick reply",exact:true})).toBeVisible();
    if(locale!=="en")await expect(quick).not.toContainText(/Quick replies|New quick reply|Add quick reply|Saved in this browser/);
    await capture("reply-quick-replies",newQuick);await quick.getByRole("button",{name:t("Remove quick reply: ")+"Synthetic quick reply",exact:true}).click();await quick.locator("summary").click();
    const composer=page.getByRole("textbox",{name:t("Write a reply"),exact:true}), send=page.getByRole("button",{name:t("Send from")+" Sender A",exact:true});
    await composer.fill("Synthetic unsent draft");await capture("reply-composer",composer);
    // Regression: 768 used a 320px list beside the already narrow sidebar. The composer
    // collapsed to ~18px while Send clipped offscreen. Each action must be usable in every locale.
    for(const control of [composer,send,button("Save outcome"),label("Marked by")]){
      await expect(control).toBeVisible();await control.scrollIntoViewIfNeeded();const box=await control.boundingBox();
      expect(box).not.toBeNull();expect(box!.width).toBeGreaterThanOrEqual(44);expect(box!.height).toBeGreaterThanOrEqual(44);expect(box!.x).toBeGreaterThanOrEqual(-1);expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);
    }
    expect((await composer.boundingBox())!.width).toBeGreaterThanOrEqual(140);
    expect((await label("Marked by").boundingBox())!.width).toBeGreaterThanOrEqual(140);
    await expect(page.getByRole("log")).toContainText("Demo campaign");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    await button("Back").click();await expect(search).toHaveValue("Miriam");await row.click();await expect(composer).toHaveValue("Synthetic unsent draft");

    await nav(5).click();const retro=region("Retro-match messages");await capture("retro-match-initial",button("Preview matches",retro));
    await button("Preview matches",retro).click();const checkbox=retro.getByRole("checkbox").first();await capture("retro-match-preview",checkbox);
    const matches=retro.getByRole("region",{name:t("Sent message matches table")});await expect(matches).toHaveAttribute("tabindex","0");
    const selectionBox=await checkbox.locator("xpath=..").boundingBox();expect(selectionBox!.width).toBeGreaterThanOrEqual(44);expect(selectionBox!.height).toBeGreaterThanOrEqual(44);
    if(await matches.evaluate(el=>el.scrollWidth>el.clientWidth+1)){await matches.focus();await expect(matches).toBeFocused();await matches.evaluate(el=>{el.scrollLeft=getComputedStyle(el).direction==="rtl"?-el.scrollWidth:el.scrollWidth;});expect(await matches.evaluate(el=>Math.abs(el.scrollLeft))).toBeGreaterThan(0);await page.screenshot({path:`screenshots/handoff-retro-match-end-${locale}-${width}.png`});await matches.evaluate(el=>{el.scrollLeft=0;});}
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    await checkbox.check();await capture("retro-match-selected",retro.getByRole("button",{name:t("Add selected as already sent")+" (1)",exact:true}));
    expect(captured.size).toBe(25);expect(writes).toEqual([]);
  }
});
