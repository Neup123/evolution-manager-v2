import {test,expect} from "@playwright/test";
const variableCatalogFixture = [
  {name:"contact.pushName",defaultAllowed:true,model:"Contact",field:"pushName",group:"recipient",label:{en:"WhatsApp name",he:"שם בוואטסאפ",el:"Όνομα WhatsApp"},example:{en:"David Cohen",he:"דוד כהן",el:"Δαβίδ Κοέν"}},
  {name:"chat.name",defaultAllowed:true,model:"Chat",field:"name",group:"advanced",label:{en:"Saved chat name",he:"שם שיחה שמור",el:"Αποθηκευμένο όνομα"},example:{en:"David",he:"דוד",el:"Δαβίδ"}},
  {name:"recipient.lastWroteToUs",defaultAllowed:false,model:"Recipient",field:"lastWroteToUs",group:"advanced",label:{en:"Last wrote to us",he:"כתב לנו לאחרונה",el:"Τελευταίο μήνυμα"},example:{en:"1 Jan 2027",he:"1 בינו׳ 2027",el:"1 Ιαν 2027"}},
  {name:"recipient.language",defaultAllowed:false,model:"Recipient",field:"language",group:"recipient",label:{en:"Recipient language",he:"שפת הנמען",el:"Γλώσσα παραλήπτη"},example:{en:"he",he:"he",el:"he"}},
  {name:"recipient.region",defaultAllowed:false,model:"Recipient",field:"region",group:"recipient",label:{en:"Recipient routing region",he:"אזור הניתוב של הנמען",el:"Περιοχή δρομολόγησης"},example:{en:"+30",he:"+30",el:"+30"}},
  {name:"sender.name",defaultAllowed:false,model:"Sender",field:"name",group:"recipient",label:{en:"Sender name",he:"שם השולח",el:"Όνομα αποστολέα"},example:{en:"Athens",he:"אתונה",el:"Αθήνα"}},
  {name:"campaign.name",defaultAllowed:false,model:"Campaign",field:"name",group:"recipient",label:{en:"Campaign name",he:"שם הקמפיין",el:"Όνομα καμπάνιας"},example:{en:"Community update",he:"עדכון קהילתי",el:"Ενημέρωση κοινότητας"}}
];
import "./campaigns.variables";
import "./campaigns.preview";
import "./campaigns.audit";
import "./campaigns.handoff";
import "./campaigns.replies";
import "./campaigns.settings-parity";
import "./campaigns.number-template";
import "./campaigns.reply-send";
import "./campaigns.running-content";
import "./campaigns.media-192";

function syntheticReplyReceipt(campaignId:string,body:{phone:string;instanceId:string;text:string}) {
  return {id:"synthetic-reply-"+campaignId,campaignId,phone:body.phone,instanceId:body.instanceId,
    messageId:"synthetic-provider-"+campaignId,direction:"outbound",text:body.text,createdAt:"2026-12-29T12:06:00Z"};
}

test("manager campaigns route loads authenticated replies and historical context",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","he");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"sender-id",name:"Number A"}]}));
  await page.route("**/campaigns/demo/**",async r=>{
    if(r.request().url().endsWith("/replies")){
      if(r.request().method()==="POST"){expect(r.request().postDataJSON()).toEqual({phone:"+972501234567",instanceId:"sender-id",text:"Answer"});await r.fulfill({status:201,json:syntheticReplyReceipt("demo",r.request().postDataJSON())});return;}
      await r.fulfill({json:{conversations:[{campaignId:"demo",phone:"+972501234567",instanceId:"sender-id",language:"he",optedOut:false,campaignMessageId:"campaign",replies:[{id:"reply",direction:"inbound",text:"שלום, אפשר להתקשר למספר +972501234567 היום?",createdAt:"2026-12-23T12:05:00Z"}]}]}});return;
    }
    await r.fulfill({status:404,json:{message:"Not available"}});
  });
  await page.route("**/campaigns/demo/replies/*/history**",r=>r.fulfill({json:{messages:[
    {id:"campaign",sentAt:"2026-12-23T12:00:00Z",fromMe:true,messageType:"conversation",deletedAt:null,projection:{text:"Campaign message"},campaignStart:true},
    {id:"old",sentAt:"2026-12-22T12:00:00Z",fromMe:false,messageType:"conversation",deletedAt:null,projection:{text:"Earlier message"},campaignStart:false}
  ],nextCursor:null}}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo campaign"}]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect(page.locator("section[dir=rtl]")).toBeVisible();
  await expect(page.getByRole("button",{name:/972501234567/})).toBeVisible();
  await page.getByRole("button",{name:/972501234567/}).click();
  const log=page.getByRole("log");
  await expect(log).toContainText("Earlier message");
  await expect(log).toContainText("תחילת הקמפיין");
  await expect(log.locator("bdi[dir=ltr]").filter({hasText:"+972501234567"})).toHaveCount(1);
  expect(await log.innerText()).toMatch(/Earlier message[\s\S]*תחילת הקמפיין[\s\S]*Campaign message/);
  await expect(page.getByRole("button",{name:"תשובות",exact:true})).toBeVisible();
  await expect(log).toContainText("שלום");
  await expect(log).not.toContainText("Dec");
  await expect(page.getByText("לא ניתן לטעון את תוצאות הקמפיין. בדקו את החיבור ונסו שוב.")).toBeVisible();
  await expect(page.getByRole("button",{name:"נסה שוב לטעון תוצאות"})).toBeVisible();
  await page.getByRole("button",{name:"חזרה",exact:true}).click();
  await page.getByRole("button",{name:/972501234567/}).click();
  await page.screenshot({path:"screenshots/manager-rtl-history.png",fullPage:true});
  await page.getByRole("textbox",{name:"כתיבת תשובה"}).fill("Answer");
  const sent=page.waitForRequest(r=>r.method()==="POST"&&r.url().endsWith("/replies"));
  await page.getByRole("textbox",{name:"כתיבת תשובה"}).press("Enter");
  await sent;
  await page.getByRole("button",{name:"סטטיסטיקה",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("לא ניתן לטעון את תוצאות הקמפיין");
  await expect(page.getByRole("button",{name:"נסה שוב לטעון סטטיסטיקה"})).toBeVisible();
  await page.screenshot({path:"screenshots/manager-statistics-unavailable.png",fullPage:true});
});


// Provisional results contract fixture: this is browser UI evidence, not a live API contract test.
test("configured outcome and results controls render and download in the manager",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");});
  const phone="+972501234567";
  const status={id:"custom",name:"Confirmed appointment",color:"#16804b",countsAsSuccess:true};
  const followUp={id:"needs-follow-up",name:"Needs follow-up",color:"#b45309",countsAsSuccess:false};
  let initializations=0,repliesReads=0;
  const legacyAutomatic={phone,statusId:followUp.id,markedBy:"system",markedAt:"2026-12-23T12:05:00Z"};
  let current:null|{phone:string;statusId:string;note:string;markedBy:string;markedAt:string;source:"operator"}=null;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"sender-id",name:"Number A"}]}));
  await page.route("**/chat/findMessages/**",r=>r.fulfill({json:{messages:{records:[]}}}));
  await page.route("**/campaigns/demo/**",async r=>{
    const url=new URL(r.request().url());
    if(url.pathname.endsWith("/replies")){
      expect(r.request().method()).toBe("GET");
      repliesReads++;
      return r.fulfill({json:{conversations:[{campaignId:"demo",phone,instanceId:"sender-id",language:"he",optedOut:false,replied:true,outcomeStatusId:current?.statusId??null,outcomeStatusName:current?.statusId===status.id?status.name:current?.statusId===followUp.id?followUp.name:null,outcomeStatusSource:current?"operator":"legacy-automatic",replies:[{id:"reply",direction:"inbound",text:"שלום",createdAt:"2026-12-23T12:05:00Z"}]}]}});
    }
    if(url.pathname.endsWith("/outcome-statuses"))return r.fulfill({json:[followUp,{id:"pending",name:"Pending",color:"#64748b",countsAsSuccess:false},status]});
    if(url.pathname.endsWith("/outcome")){
      if(r.request().method()==="POST"){
        expect(r.request().postDataJSON()).toEqual({statusId:"custom",note:"Confirmed",markedBy:"Test operator"});
        current={phone,statusId:"custom",note:"Confirmed",markedBy:"Test operator",markedAt:"2026-12-24T10:00:00Z",source:"operator"};
        return r.fulfill({status:201,json:current});
      }
      // Mixed-version compatibility fixture: even a raw legacy current must be
      // suppressed when effectiveCurrent is present and null.
      return r.fulfill({json:{current:current??legacyAutomatic,effectiveCurrent:current,outcomeStatusSource:current?"operator":"legacy-automatic",history:current?[legacyAutomatic,current]:[legacyAutomatic]}});
    }
    const totals={recipients:1,sent:1,failed:0,replied:1,optOuts:0,successes:current?.statusId===status.id?1:0,replyRate:1,optOutRate:0,successRate:current?.statusId===status.id?1:0};
    if(url.pathname.endsWith("/stats"))return r.fulfill({json:{totals,outcomes:[{statusId:status.id,name:status.name,color:status.color,count:totals.successes,rate:totals.successes}],byInstance:[{instanceId:"sender-id",...totals}],byLanguage:[{language:"he",...totals}],timeSeries:[{date:"2026-12-24",sent:1,replied:1,optOuts:0,successes:totals.successes}]}});
    if(url.pathname.endsWith("/results"))return r.fulfill({contentType:url.searchParams.get("format")==="csv"?"text/csv":"application/json",body:url.searchParams.get("format")==="csv"?"phone,statusId\n"+phone+",custom":JSON.stringify([current])});
    return r.fulfill({status:404});
  });
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo campaign"}]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => {
    expect(r.request().method()).toBe("POST");
    initializations++;
    return r.fulfill({status:409,json:{message:"Unexpected write during read"}});
  });
  await page.goto("/manager/campaigns");
  const row=page.getByRole("button",{name:/972501234567/});
  const filter=page.getByLabel("Status",{exact:true});
  await expect(row).toContainText("Replied");
  await expect(row).not.toContainText("Needs follow-up");
  await filter.selectOption("reply:neutral");
  await row.click();
  await expect(page.getByLabel("Outcome status")).toHaveValue("");
  const composer=page.getByRole("textbox",{name:"Write a reply"});
  await composer.fill("Unsent draft");
  const initialReads=repliesReads, initialWrites=initializations;
  expect(initialWrites).toBe(0);
  await page.getByLabel("Search phone or name").fill("no matching conversation");
  await expect(row).toHaveCount(0);
  await expect(composer).toHaveCount(0);
  await page.getByLabel("Search phone or name").clear();
  await row.click();
  await expect(composer).toHaveValue("Unsent draft");
  expect(repliesReads).toBe(initialReads);
  expect(initializations).toBe(initialWrites);
  await page.getByLabel("Outcome status").selectOption("custom");
  await page.getByLabel("Outcome note").fill("Confirmed");
  await page.getByLabel("Marked by").fill("Test operator");
  await page.getByRole("button",{name:"Save outcome"}).click();
  await expect(row).toHaveCount(0);
  await expect(composer).toHaveCount(0);
  await expect(filter).toHaveValue("reply:neutral");
  await expect(filter.getByRole("option",{name:"Confirmed appointment",exact:true})).toHaveAttribute("value","outcome:custom");
  await filter.selectOption("outcome:custom");
  await expect(row).toContainText("Confirmed appointment");
  await row.click();
  await expect(composer).toHaveValue("Unsent draft");
  expect(repliesReads).toBeGreaterThan(initialReads);
  expect(initializations).toBe(initialWrites);
  await expect(page.getByText("Test operator",{exact:false}).last()).toBeVisible();
  await expect(page.getByText("24 Dec 2026, 10:00",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Save outcome"})).toBeDisabled();
  await page.getByLabel("Outcome note").fill("Updated note");
  await expect(page.getByRole("button",{name:"Save outcome"})).toBeEnabled();
  await page.getByLabel("Outcome note").fill("Confirmed");
  await expect(page.getByRole("button",{name:"Save outcome"})).toBeDisabled();
  await expect(page.getByText("2026-12-24T10:00:00Z",{exact:true})).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  const save=await page.getByRole("button",{name:"Save outcome"}).boundingBox();
  const actor=await page.getByLabel("Marked by").boundingBox();
  expect(actor!.width).toBeGreaterThanOrEqual(140); expect(actor!.height).toBeGreaterThanOrEqual(44); expect(save!.height).toBeGreaterThanOrEqual(44); expect(save!.x+save!.width).toBeLessThanOrEqual(391);
  await page.screenshot({path:"screenshots/manager-mobile-outcome.png",fullPage:true});
  await page.setViewportSize({width:1440,height:1000});
  await page.screenshot({path:"screenshots/manager-outcome-picker.png",fullPage:true});
  await page.getByRole("button",{name:"Statistics",exact:true}).click();
  await expect(page.getByText("Confirmed appointment: 1 · 100%")).toBeVisible();
  await page.screenshot({path:"screenshots/manager-statistics.png",fullPage:true});
  for(const width of [360,768,1280]){
    await page.setViewportSize({width,height:900});
    const nav=page.getByRole("navigation",{name:"Campaign views"});
    const buttons=nav.getByRole("button");
    await expect(buttons).toHaveCount(6);
    for(const label of ["Manage campaigns","Replies","Statistics","Create campaign","Planning preview","Find sent messages"]){
      const button=nav.getByRole("button",{name:label,exact:true});
      await expect(button).toBeVisible();
      const bounds=await button.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.width).toBeGreaterThanOrEqual(44);
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width+1);
      await button.click();
      await expect(button).toHaveAttribute("aria-current","page");
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    }
    await nav.getByRole("button",{name:"Statistics",exact:true}).click();
    const breakdown=page.getByRole("region",{name:"By sending number"});
    if(width<1280) {
      await expect(breakdown.getByRole("heading",{name:"Number A"})).toBeVisible();
      await expect(breakdown.locator("dt").filter({hasText:"Successful"})).toBeVisible();
      await expect(breakdown.locator("dt").filter({hasText:"Successful"}).locator("..").locator("dd")).toHaveText("1");
    } else {
      await expect(breakdown.getByRole("rowheader",{name:"Number A"})).toBeVisible();
      await expect(breakdown.getByRole("columnheader",{name:"Successful"})).toBeVisible();
      await expect(breakdown.getByRole("row",{name:/Number A/}).getByRole("cell").last()).toHaveText("1");
    }
    await nav.scrollIntoViewIfNeeded();
    await page.screenshot({path:`screenshots/manager-statistics-top-${width}.png`,fullPage:true});
    for(const format of ["CSV","JSON"]){
      const download=page.waitForEvent("download");
      await page.getByRole("button",{name:"Export "+format}).click();
      expect((await download).suggestedFilename()).toBe("campaign-demo."+format.toLowerCase());
    }
    await page.screenshot({path:`screenshots/manager-statistics-${width}.png`,fullPage:true});
    const manageTab=nav.getByRole("button",{name:"Manage campaigns",exact:true});
    await manageTab.click();
    await expect(manageTab).toHaveAttribute("aria-current","page");
    await expect(manageTab).toHaveClass(/font-semibold/);
    await expect(nav.getByRole("button",{name:"Statistics",exact:true})).not.toHaveAttribute("aria-current","page");
    await nav.scrollIntoViewIfNeeded();
    await page.screenshot({path:`screenshots/manager-management-${width}.png`,fullPage:true});
    await nav.getByRole("button",{name:"Statistics",exact:true}).click();
  }
  await page.setViewportSize({width:1440,height:1000});
  for(const format of ["CSV","JSON"]){
    const download=page.waitForEvent("download");
    await page.getByRole("button",{name:"Export "+format}).click();
    expect((await download).suggestedFilename()).toBe("campaign-demo."+format.toLowerCase());
  }
  await page.getByRole("button",{name:"Export CSV"}).focus();
  await page.getByRole("button",{name:"Export CSV"}).scrollIntoViewIfNeeded();
  await page.getByRole("group",{name:"Results exports"}).screenshot({path:"screenshots/manager-export.png"});
});


test("empty campaign catalog shows a genuine empty state",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect(page.getByText("No campaigns available.",{exact:true})).toBeVisible();
  await expect(page.getByText("No conversations to display.",{exact:true})).toBeVisible();
  await expect(page.getByRole("textbox",{name:"Write a reply"})).toHaveCount(0);
  await page.screenshot({path:"screenshots/manager-empty.png",fullPage:true});
});


test("Hebrew reply board renders a localized empty state without a composer",async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem("apiUrl",location.origin);
    localStorage.setItem("token","test-only");
    localStorage.setItem("version","2.4.0");
    localStorage.setItem("provider","api");
    localStorage.setItem("i18nextLng","he");
  });
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect(page.locator("section[dir=rtl]")).toBeVisible();
  await expect(page.getByText("אין קמפיינים זמינים.",{exact:true})).toBeVisible();
  await expect(page.getByText("אין שיחות בקמפיינים.",{exact:true})).toBeVisible();
  await expect(page.getByText("אין שיחות להצגה.",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"תשובות",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"סטטיסטיקה",exact:true})).toBeVisible();
  await expect(page.getByRole("textbox",{name:"כתיבת תשובה"})).toHaveCount(0);
  await page.screenshot({path:"screenshots/manager-rtl-empty.png",fullPage:true});
});

test("language-specific quick replies preserve drafts and require explicit send",async({page})=>{
  await page.addInitScript(()=>{const key="campaign.replyFilters.v1:"+location.origin;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({repliedOnly:false}));});
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const threads=[{phone:"+12025550101",instanceId:"a",language:"en",optedOut:false},{phone:"+972501234567",instanceId:"b",language:"he",optedOut:false},{phone:"+12025550102",instanceId:"a",language:"en",optedOut:true}].map(row=>({...row,campaignId:"demo",replies:[]}));
  const sends:unknown[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"},{id:"b",name:"Number B"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo campaign"}]}}));
  await page.route("**/campaigns/demo/**",r=>{
    if(r.request().url().endsWith("/replies")){
      if(r.request().method()==="POST"){sends.push(r.request().postDataJSON());return r.fulfill({status:201,json:syntheticReplyReceipt("demo",r.request().postDataJSON())});}
      return r.fulfill({json:{conversations:threads}});
    }
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/chat/findMessages/**",r=>r.fulfill({json:{messages:{records:[]}}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:/12025550101/}).click();
  await page.getByText("Quick replies (en)",{exact:true}).click();
  await page.getByLabel("New quick reply").fill("Thank you");
  await page.getByRole("button",{name:"Add quick reply",exact:true}).click();
  const draft=page.getByRole("textbox",{name:"Write a reply"});
  await draft.fill("Existing draft");
  await page.getByRole("button",{name:"Thank you",exact:true}).click();
  await expect(draft).toHaveValue("Existing draft\nThank you");
  expect(sends).toHaveLength(0);
  await page.screenshot({path:"screenshots/manager-quick-replies.png",fullPage:true});
  await page.getByRole("button",{name:/972501234567/}).click();
  await page.getByText("Quick replies (he)",{exact:true}).click();
  await expect(page.getByRole("button",{name:"Thank you",exact:true})).toHaveCount(0);
  await expect(draft).toHaveValue("");
  await page.getByLabel("New quick reply").fill("שלום");
  await page.getByRole("button",{name:"Add quick reply",exact:true}).click();
  await page.getByRole("button",{name:"שלום",exact:true}).click();
  await expect(draft).toHaveValue("שלום");
  expect(sends).toHaveLength(0);
  await page.getByRole("button",{name:"Send from Number B"}).click();
  await expect.poll(()=>sends).toEqual([{phone:"+972501234567",instanceId:"b",text:"שלום"}]);
  await page.getByRole("button",{name:/12025550101/}).click();
  await expect(draft).toHaveValue("Existing draft\nThank you");
  await page.getByRole("button",{name:/12025550102/}).click();
  await expect(draft).toHaveCount(0);
  await expect(page.getByText("Quick replies (en)",{exact:true})).toHaveCount(0);
  await expect(page.getByText("Opted out · Replies disabled")).toBeVisible();
  expect(sends).toHaveLength(1);
  await page.reload();
  await page.getByRole("button",{name:/12025550101/}).click();
  await page.getByText("Quick replies (en)",{exact:true}).click();
  await expect(page.getByRole("button",{name:"Thank you",exact:true})).toBeVisible();
  await expect(draft).toHaveValue("");
  await page.getByRole("button",{name:"Remove quick reply: Thank you",exact:true}).click();
  await page.reload();
  await page.getByRole("button",{name:/12025550101/}).click();
  await page.getByText("Quick replies (en)",{exact:true}).click();
  await expect(page.getByRole("button",{name:"Thank you",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:/972501234567/}).click();
  await page.getByText("Quick replies (he)",{exact:true}).click();
  await expect(page.getByRole("button",{name:"שלום",exact:true})).toBeVisible();
  expect(sends).toHaveLength(1);
});

test("reply filters persist per server and recover from invalid storage",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const threads=[{phone:"+12025550101",instanceId:"a",language:"en",optedOut:false},{phone:"+972501234567",instanceId:"b",language:"he",optedOut:false},{phone:"+12025550102",instanceId:"a",language:"en",optedOut:true}].map(row=>({...row,campaignId:"demo",replies:[{id:row.phone,direction:"inbound",text:"Hello",createdAt:"2026-12-23T12:05:00Z"}]}));
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"},{id:"b",name:"Number B"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo campaign"}]}}));
  await page.route("**/campaigns/demo/replies",r=>{expect(r.request().method()).toBe("GET");return r.fulfill({json:{conversations:threads}});});
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect(page.getByRole("button",{name:/12025550101/})).toBeVisible();
  await page.getByLabel("Sending number",{exact:true}).selectOption("a");
  await page.getByLabel("Language",{exact:true}).selectOption("en");
  await page.getByLabel("Last message: incoming (not opted out)").check();
  await expect(page.getByRole("button",{name:/12025550102/})).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button",{name:/12025550101/})).toBeVisible();
  await expect(page.getByLabel("Sending number",{exact:true})).toHaveValue("a");
  await expect(page.getByLabel("Language",{exact:true})).toHaveValue("en");
  await expect(page.getByLabel("Last message: incoming (not opted out)")).toBeChecked();
  await expect(page.getByRole("button",{name:/972501234567/})).toHaveCount(0);
  await expect(page.getByRole("textbox",{name:"Write a reply"})).toHaveCount(0);
  await page.screenshot({path:"screenshots/manager-reply-saved-filters.png",fullPage:true});
  await page.getByRole("button",{name:"Clear filters",exact:true}).click();
  await page.reload();
  await expect(page.getByRole("button",{name:/972501234567/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await expect(page.getByLabel("Last message: incoming (not opted out)")).not.toBeChecked();
  await page.evaluate(()=>localStorage.setItem("campaign.replyFilters.v1:"+location.origin,"{invalid"));
  await page.reload();
  await expect(page.getByRole("button",{name:/972501234567/})).toBeVisible();
  await expect(page.getByLabel("Language",{exact:true})).toHaveValue("");
  await page.evaluate(()=>localStorage.setItem("campaign.replyFilters.v1:"+location.origin,JSON.stringify({sender:42,language:[],waiting:"true"})));
  await page.reload();
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await expect(page.getByLabel("Sending number",{exact:true})).toHaveValue("");
  await expect(page.getByLabel("Last message: incoming (not opted out)")).not.toBeChecked();
});


test("campaign filter isolates conversations and persists",async({page})=>{
  await page.addInitScript(()=>{const key="campaign.replyFilters.v1:"+location.origin;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({repliedOnly:false}));});
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"one",name:"First campaign"},{id:"two",name:"Second campaign"}]}}));
  await page.route("**/campaigns/two",r=>r.fulfill({json:{id:"two",name:"Second campaign",templates:{en:{text:"Test"}},variableDefaults:{}}}));
  await page.route("**/campaigns/*/replies",r=>{
    const id=r.request().url().includes("/one/")?"one":"two";
    const inbound={id:"in",direction:"inbound",text:"Hello",createdAt:"2026-12-23T12:05:00Z"};
    const conversations=id==="one"?[
      {phone:"+12025550101",name:"Miriam",searchNames:["Miriam","Cohen"],outcomeStatusId:"needs-follow-up",outcomeStatusName:"Needs follow-up",replied:true,replyEvidence:"attributed",replies:[inbound]},
    ]:[
      {phone:"+12025550102",name:"David",searchNames:["David","Levi","Δαβίδ","Λεβί"],outcomeStatusId:"successful",outcomeStatusName:"Successful",replied:true,replyEvidence:"activity",replies:[]},
      {phone:"+12025550103",name:"No reply",outcomeStatusId:null,outcomeStatusName:null,replied:false,replyEvidence:null,replies:[]},
    ];
    return r.fulfill({json:{conversations:conversations.map(row=>({...row,campaignId:id,instanceId:"a",language:"en",optedOut:false}))}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect(page.getByRole("button",{name:/12025550101/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await page.getByLabel("Search phone or name").fill("Miriam Cohen");
  await expect(page.getByRole("button",{name:/12025550101/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550102/})).toHaveCount(0);
  await page.getByLabel("Search phone or name").fill("δαβιδ λεβι");
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
  await page.getByLabel("Search phone or name").fill("");
  await page.getByLabel("Status",{exact:true}).selectOption("outcome:successful");
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550102/})).toContainText("Second campaign");
  await page.getByLabel("Status",{exact:true}).selectOption("");
  await page.getByLabel("Campaign",{exact:true}).selectOption("two");
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Campaign",{exact:true})).toHaveValue("two");
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await page.getByRole("button",{name:"Clear filters",exact:true}).click();
  await expect(page.getByRole("button",{name:/12025550101/})).toBeVisible();
  await page.getByLabel("Status",{exact:true}).selectOption("outcome:successful");
  await page.getByLabel("Search phone or name").fill("stale");
  await page.getByRole("button",{name:"Manage campaigns",exact:true}).click();
  const manage=page.getByRole("region",{name:"Manage campaigns"});
  await manage.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("two");
  await manage.getByRole("button",{name:"View campaign replies"}).click();
  await expect(page.getByLabel("Campaign",{exact:true})).toHaveValue("two");
  await expect(page.getByLabel("Search phone or name")).toHaveValue("");
  await expect(page.getByLabel("Status",{exact:true})).toHaveValue("");
  await expect(page.getByRole("radio",{name:"With replies",exact:true})).toBeChecked();
  await expect(page.getByRole("button",{name:/12025550102/})).toContainText("Recipient wrote after the campaign send; source campaign not confirmed.");
  await expect(page.getByRole("button",{name:/12025550103/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
  await page.getByRole("radio",{name:"All",exact:true}).check();
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550103/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
});

test("unread filter uses each sending number's chat count and handles unknown data",async({page})=>{
  await page.addInitScript(()=>{const key="campaign.replyFilters.v1:"+location.origin;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({repliedOnly:false}));});
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");if(!localStorage.getItem("i18nextLng"))localStorage.setItem("i18nextLng","en-US");});
  const threads=[{phone:"+12025550101",instanceId:"a"},{phone:"+12025550102",instanceId:"a"},{phone:"+12025550101",instanceId:"b"},{phone:"+12025550103",instanceId:"a"}].map(row=>({...row,campaignId:"demo",language:"en",optedOut:false,replies:[]}));
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"},{id:"b",name:"Number B"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:threads}}));
  let calls=0;
  await page.route("**/chat/findChats/**",r=>{
    calls++;
    if(r.request().url().endsWith("Number%20B"))return r.fulfill({status:503,json:{}});
    return r.fulfill({json:[{remoteJid:"12025550101@s.whatsapp.net",unreadCount:2},{remoteJid:"12025550102@s.whatsapp.net",unreadCount:0},{remoteJid:"12025550103@s.whatsapp.net",unreadCount:null}]});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await page.getByLabel("Unread",{exact:true}).check();
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(1);
  await expect(page.getByRole("button",{name:/12025550101/})).toContainText("Number A");
  await expect(page.getByRole("button",{name:/12025550102/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550103/})).toHaveCount(0);
  await expect(page.getByText("Unread status is unavailable for some conversations; they are excluded from this filter.")).toBeVisible();
  await expect(page.getByText("Unread counts are for the whole chat. Opening a conversation here does not mark it read.")).toBeVisible();
  await page.screenshot({path:"screenshots/manager-unread-filter.png",fullPage:true});
  const before=calls;
  await page.getByRole("button",{name:"Refresh unread counts"}).click();
  await expect.poll(()=>calls).toBeGreaterThan(before);
  await page.reload();
  await expect(page.getByLabel("Unread",{exact:true})).toBeChecked();
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(1);
  await page.getByRole("button",{name:"Clear filters",exact:true}).click();
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(2);
  await page.locator("button:has(svg.lucide-languages)").click();
  await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}),page.getByRole("menuitem",{name:"Ελληνικά"}).click()]);
  await page.getByRole("button",{name:"Απαντήσεις",exact:true}).click();
  await expect(page.getByRole("navigation",{name:"Προβολές καμπάνιας"})).toBeVisible();
  await page.getByLabel("Μη αναγνωσμένα",{exact:true}).check();
  await expect(page.getByText("Η κατάσταση μη αναγνωσμένων δεν είναι διαθέσιμη για ορισμένες συνομιλίες· εξαιρούνται από αυτό το φίλτρο.")).toBeVisible();
  await expect(page.getByRole("button",{name:"Ανανέωση μετρήσεων μη αναγνωσμένων"})).toBeVisible();
  await expect(page.getByText("Unread counts are for the whole chat. Opening a conversation here does not mark it read.")).toHaveCount(0);
});

test("variable picker uses field catalog and saved contact values without sending",async({page})=>{
  await page.addInitScript(()=>{const key="campaign.replyFilters.v1:"+location.origin;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({repliedOnly:false}));});
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const sends:unknown[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/variable-fields",r=>r.fulfill({json:{fields:variableCatalogFixture}}));
  await page.route("**/campaigns/demo/**",r=>{
    if(r.request().url().endsWith("/reply-variables")) return r.fulfill({json:{values:{"contact.pushName":"Miriam","recipient.firstName":"Miriam","recipient.phone":"+12025550101","recipient.lastWroteToUs":"Jan 5, 2026","recipient.language":"en","recipient.region":"+30","sender.name":"Number A","campaign.name":"Demo"},imported:{greeting:"Welcome"},timezoneKnown:true}});
    if(r.request().url().endsWith("/replies")){
      if(r.request().method()==="POST"){sends.push(r.request().postDataJSON());return r.fulfill({status:201,json:syntheticReplyReceipt("demo",r.request().postDataJSON())});}
      return r.fulfill({json:{conversations:[{campaignId:"demo",phone:"+12025550101",instanceId:"a",language:"en",optedOut:false,replies:[]}]}});
    }
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/chat/findMessages/**",r=>r.fulfill({json:{messages:{records:[]}}}));
  await page.route("**/chat/findContacts/**",r=>{
    expect(r.request().postDataJSON()).toEqual({where:{remoteJid:"12025550101@s.whatsapp.net"}});
    return r.fulfill({json:[{remoteJid:"12025550101@s.whatsapp.net",pushName:"Miriam"}]});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const template=page.getByRole("region",{name:"Campaign creation draft"});
  await expect(template.getByLabel("Variable source").locator("option[value='field:contact.pushName']")).toHaveCount(1);
  await expect(template.getByLabel("Variable source").locator("option[value='field:recipient.phone']")).toHaveCount(0);
  for(const name of ["recipient.language","recipient.region","sender.name","campaign.name"]) {
    await expect(template.getByLabel("Variable source").locator("option[value='field:"+name+"']")).toHaveCount(1);
  }
  await template.getByLabel("Variable source").selectOption("field:contact.pushName");
  await template.getByLabel("Default value").fill("friend");
  await template.getByRole("button",{name:"Insert variable"}).click();
  await expect(template.getByLabel("Message template")).toHaveValue("{{contact.pushName}}");
  await template.getByText("Advanced",{exact:true}).click();
  await expect(template.getByRole("button",{name:"Last wrote to us · 1 Jan 2027"})).toBeVisible();
  await page.getByRole("button",{name:"Replies",exact:true}).click();
  await page.getByRole("button",{name:/12025550101/}).click();
  await page.getByText("Insert a variable value",{exact:true}).click();
  const picker=page.locator("details").filter({hasText:"Insert a variable value"});
  await picker.getByLabel("Variable",{exact:true}).selectOption("sender.name");
  await expect(picker.getByText("Saved value:",{exact:false})).toContainText("Number A");
  await expect(picker.getByLabel("Value to insert")).toBeDisabled();
  await picker.getByLabel("Variable",{exact:true}).selectOption("contact.pushName");
  await expect(picker.getByLabel("Value to insert")).toBeEnabled();
  await expect(picker.getByText("Saved value:",{exact:false})).toContainText("Miriam");
  await picker.getByRole("button",{name:"Insert value"}).click();
  const reply=page.getByRole("textbox",{name:"Write a reply"});
  await expect(reply).toHaveValue("Miriam");
  await picker.getByText("Advanced",{exact:true}).click();
  await picker.getByRole("button",{name:"Saved chat name · David"}).click();
  await expect(picker.getByText("No saved value.")).toBeVisible();
  await picker.getByLabel("Value to insert").fill(" City");
  await picker.getByRole("button",{name:"Insert value"}).click();
  await picker.getByLabel("Variable",{exact:true}).selectOption("import:greeting");
  await expect(picker.getByText("Saved value:",{exact:false})).toContainText("Welcome");
  await picker.getByRole("button",{name:"Last wrote to us · 1 Jan 2027"}).click();
  await expect(picker.getByText("Saved value:",{exact:false})).toContainText("Jan 5, 2026");
  await picker.getByLabel("Variable",{exact:true}).selectOption("manual");
  await picker.getByLabel("Value to insert").fill(" Hello");
  await expect(picker.getByLabel("Value to insert")).toHaveValue(" Hello");
  await expect(picker.getByRole("button",{name:"Insert value"})).toBeEnabled();
  await picker.getByRole("button",{name:"Insert value"}).click();
  await expect(reply).toHaveValue("Miriam City Hello");
  await expect(picker.getByText(/Custom values come from the recipient import/)).toBeVisible();
  await page.screenshot({path:"screenshots/manager-reply-variables.png",fullPage:true});
  expect(sends).toEqual([]);
});

test("retro-match preview requires explicit selection and refreshes the reply board",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const requests:{url:string;body:unknown}[]=[];
  let boardLoads=0;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/**",r=>{
    const url=r.request().url();
    if(url.endsWith("/replies")){boardLoads++;return r.fulfill({json:{conversations:[]}});}
    if(url.includes("/retro-match/")){
      requests.push({url,body:r.request().postDataJSON()});
      if(url.endsWith("/preview"))return r.fulfill({json:{candidates:[{phone:"+12025550101",instanceId:"a",messageId:"msg-1",language:"en",sentAt:"2026-12-20T10:00:00Z",similarity:95},{phone:"+12025550102",instanceId:"a",messageId:"msg-2",language:"en",sentAt:"2026-12-21T10:00:00Z",similarity:91}]}});
      return r.fulfill({json:{added:1}});
    }
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect.poll(()=>boardLoads).toBeGreaterThan(0);
  await page.getByRole("button",{name:"Find sent messages"}).click();
  await page.getByLabel("Lookback days").fill("8");
  await page.getByLabel("Minimum similarity (%)").fill("90");
  await page.getByRole("button",{name:"Preview matches"}).click();
  const first=page.getByLabel("Select +12025550101 msg-1");
  await expect(first).not.toBeChecked();
  await expect(page.getByRole("button",{name:"Add selected as already sent (0)"})).toBeDisabled();
  expect(requests.map(r=>r.body)).toEqual([{days:8,threshold:90}]);
  await page.screenshot({path:"screenshots/manager-retro-match-preview.png",fullPage:true});
  await first.check();
  await page.getByLabel("Lookback days").fill("7");
  await expect(first).toHaveCount(0);
  await page.getByRole("button",{name:"Preview matches"}).click();
  await first.check();
  const previous=boardLoads;
  await page.getByRole("button",{name:"Add selected as already sent (1)"}).click();
  await expect(page.getByText("1 matches added as already sent.",{exact:false})).toBeVisible();
  expect(requests[2].body).toEqual({days:7,threshold:90,approved:[{phone:"+12025550101",instanceId:"a",messageId:"msg-1"}]});
  await expect.poll(()=>boardLoads).toBeGreaterThan(previous);
  await expect(first).toHaveCount(0);
});

test("campaign draft buttons are optional, author configured and per language",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const writes:string[]=[];
  await page.route("**/campaigns/**",r=>{if(r.request().method()!=="GET")writes.push(r.request().url());return r.fulfill({status:404,json:{}});});
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});
  const english=draft.getByRole("group",{name:"Optional buttons (en)"});
  await expect(english.getByText("No buttons: text-only message.")).toBeVisible();
  await expect(english.getByRole("button",{name:"Add button"})).toBeDisabled();
  await english.getByLabel("Button ID").fill("interested");
  await english.getByLabel("Button label").fill("I'm interested");
  await english.getByRole("button",{name:"Add button"}).click();
  await expect(english.getByText("I'm interested")).toBeVisible();
  await english.getByLabel("Button ID").fill("interested");
  await english.getByLabel("Button label").fill("Duplicate");
  await expect(english.getByRole("button",{name:"Add button"})).toBeDisabled();
  await expect(english.getByRole("alert")).toContainText("unique");
  await draft.getByLabel("Add language code").fill("he");
  await draft.getByRole("button",{name:"Add language",exact:true}).click();
  const hebrew=draft.getByRole("group",{name:"Optional buttons (he)"});
  await expect(hebrew.getByText("No buttons: text-only message.")).toBeVisible();
  await hebrew.getByLabel("Button ID").fill("interested");
  await hebrew.getByLabel("Button label").fill("מעוניין");
  await hebrew.getByRole("button",{name:"Add button"}).click();
  await page.getByRole("button",{name:"Replies",exact:true}).click();
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  await expect(hebrew.getByText("מעוניין")).toBeVisible();
  await draft.getByLabel("Template language").selectOption("en");
  await expect(english.getByText("I'm interested")).toBeVisible();
  await page.screenshot({path:"screenshots/manager-campaign-buttons.png",fullPage:true});
  await english.getByRole("button",{name:"Remove button interested"}).click();
  await expect(english.getByText("No buttons: text-only message.")).toBeVisible();
  await draft.getByLabel("Template language").selectOption("he");
  await expect(hebrew.locator("li")).toHaveCount(1);
  await expect(hebrew.getByText("מעוניין")).toBeVisible();
  expect(writes).toEqual([]);
});

test("saving a campaign persists authored buttons and preserves text-only templates",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const writes:{url:string;body:unknown}[]=[];
  let saved:Record<string,unknown>|null=null;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/**",r=>{
    const url=r.request().url();
    if(url.endsWith("/opt-out-line-defaults"))return r.fulfill({json:{en:{text:"To opt out, reply STOP.",keyword:"STOP"},he:{text:"להסרה, השיבו הסר.",keyword:"הסר"},el:{text:"Για εξαίρεση, απαντήστε παύση.",keyword:"παύση"}}});
    if(url.endsWith("/create")&&r.request().method()==="POST"){
      const body=r.request().postDataJSON();writes.push({url,body});saved={...body,id:"created-1"};return r.fulfill({status:201,json:saved});
    }
    if(url.endsWith("/created-1")&&r.request().method()==="GET")return r.fulfill({json:saved});
    if(r.request().method()!=="GET")writes.push({url,body:r.request().postDataJSON()});
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:saved?[{id:"created-1",name:"Outreach"},{id:"parent-1",name:"Previous"}]:[{id:"parent-1",name:"Previous"}]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});
  const save=draft.getByRole("button",{name:"Save campaign"});
  await expect(save).toBeDisabled();
  await draft.getByLabel("Campaign name").fill("Outreach");
  await draft.getByLabel("Start date").fill("2027-01-05");
  await draft.getByLabel("End date").fill("2027-01-15");
  await draft.getByLabel("Start hour").selectOption("10");
  await draft.getByLabel("End hour").selectOption("21");
  await draft.getByLabel("Daily cap per number").fill("20");
  await draft.getByLabel("Hourly cap (optional)").fill("4");
  await draft.getByLabel("Warm-up start (UTC, optional)").fill("2027-01-05T10:00");
  await draft.getByLabel("Warm-up daily caps, comma-separated").fill("5, 10, 20");
  await draft.getByLabel("Opt-out pause threshold (%)").fill("3.5");
  await draft.getByLabel("Follow-up to campaign (optional)").selectOption("parent-1");
  await draft.getByLabel("Cross-campaign cooldown (days)").fill("14");
  await draft.getByLabel("Message template").fill("Hello");
  await expect(draft.getByLabel("Opt-out line (en)")).toHaveValue("To opt out, reply STOP.");
  await draft.getByLabel("Opt-out line (en)").fill("Reply STOP to leave.");
  await expect(draft.getByRole("complementary",{name:"Message preview"})).toContainText("Reply STOP to leave.");
  const buttons=draft.getByRole("group",{name:"Optional buttons (en)"});
  await buttons.getByLabel("Button ID").fill("yes");
  await buttons.getByLabel("Button label").fill("Yes please");
  await buttons.getByRole("button",{name:"Add button"}).click();
  await expect(draft.getByLabel("Request link preview (en)")).toBeDisabled();
  await expect(draft.getByLabel("Request link preview (en)")).not.toBeChecked();
  await draft.getByLabel("Add language code").fill("he");
  await draft.getByRole("button",{name:"Add language",exact:true}).click();
  const url="https://example.invalid/synthetic?choice=one";
  await draft.getByLabel("Message template").fill("שלום "+url);
  await draft.getByLabel("Request link preview (he)").uncheck();
  await expect(draft.getByLabel("Opt-out line (he)")).toHaveValue("להסרה, השיבו הסר.");
  await expect(draft.getByRole("complementary",{name:"Message preview"})).toContainText("להסרה, השיבו הסר.");
  await expect(draft.getByRole("complementary",{name:"Message preview"})).toContainText(url);
  await draft.getByLabel("Add language code").fill("el");
  await draft.getByRole("button",{name:"Add language",exact:true}).click();
  await draft.getByLabel("Message template").fill("Δείτε "+url);
  await draft.getByLabel("Request link preview (el)").uncheck();
  await draft.getByLabel("Request link preview (el)").check();
  await expect(draft.getByRole("complementary",{name:"Message preview"})).toContainText(url);
  await draft.getByLabel("Template language").selectOption("he");
  await expect(draft.getByLabel("Request link preview (he)")).not.toBeChecked();
  await draft.getByLabel("Template language").selectOption("el");
  await expect(draft.getByLabel("Request link preview (el)")).toBeChecked();
  await draft.getByLabel("Existing contacts and chats").check();
  await draft.getByLabel("Combine sources").selectOption("AND");
  await draft.getByLabel("Recipient region").fill("+1");
  await expect(save).toBeDisabled();
  await draft.getByLabel("Sender region").fill("+1");
  await draft.getByLabel("Region matching").selectOption("mandatory");
  await expect(save).toBeEnabled();
  await page.screenshot({path:"screenshots/manager-save-campaign-buttons.png",fullPage:true});
  await save.click();
  await expect(draft.getByText("Campaign saved and templates verified:",{exact:false})).toContainText("created-1");
  await expect(save).toBeDisabled();
  expect(writes).toHaveLength(1);
  expect(writes[0].body).toEqual({name:"Outreach",startDate:"2027-01-05",endDate:"2027-01-15",sendingWindow:{startHour:10,endHour:21},audience:{sources:["imported","contacts"],combine:"AND"},templates:{en:{text:"Hello",buttons:[{id:"yes",label:"Yes please"}]},he:{text:"שלום "+url,linkPreview:false},el:{text:"Δείτε "+url,linkPreview:true}},variableDefaults:{},fallbackLanguage:"en",participatingInstances:"all",defaultDailyCap:20,hourlyCap:4,warmup:{startedAt:"2027-01-05T10:00:00Z",dailyCaps:[5,10,20]},optOutPausePercent:3.5,followUpOfCampaignId:"parent-1",routingRules:[{dimension:"region",recipientValue:"+1",senderValue:"+1",enforcement:"mandatory"}],cooldownDays:14,optOutKeywords:{},optOutLines:{en:"Reply STOP to leave."}});
});

test("campaign save blocks repeat submission when read-back differs",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  let creates=0;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/**",r=>{
    const url=r.request().url();
    if(url.endsWith("/create")&&r.request().method()==="POST"){creates++;return r.fulfill({status:201,json:{id:"created-2"}});}
    if(url.endsWith("/created-2"))return r.fulfill({json:{id:"created-2",templates:{en:{text:"Hello"}}}});
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});
  await draft.getByLabel("Campaign name").fill("Example");
  await draft.getByLabel("Daily cap per number").fill("10");
  await draft.getByLabel("Cross-campaign cooldown (days)").fill("14");
  await draft.getByLabel("Message template").fill("Hello");
  await draft.getByLabel("Button ID").fill("yes");
  await draft.getByLabel("Button label").fill("Yes");
  await draft.getByRole("button",{name:"Add button"}).click();
  await draft.getByRole("button",{name:"Save campaign"}).click();
  await expect(draft.getByText("Campaign created-2 was created, but its saved templates could not be verified. Check the campaign before retrying.")).toBeVisible();
  await expect(draft.getByRole("button",{name:"Save campaign"})).toBeDisabled();
  expect(creates).toBe(1);
});

test("history uses sender-scoped cursors through an empty page and preserves the campaign marker",async({page})=>{
  await page.addInitScript(()=>{const key="campaign.replyFilters.v1:"+location.origin;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({repliedOnly:false}));});
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const requests:string[]=[];
  const record=(id:string,date:string,text:string,campaignStart=false)=>({id,sentAt:date,fromMe:campaignStart,messageType:"conversation",deletedAt:null,projection:{text},campaignStart});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/**",r=>r.request().url().endsWith("/replies")?r.fulfill({json:{conversations:[{campaignId:"demo",phone:"+12025550101",instanceId:"a",language:"en",optedOut:false,replies:[]}]}}):r.fulfill({status:404,json:{}}));
  await page.route("**/campaigns/demo/replies/*/history**",r=>{
    const url=new URL(r.request().url()); const cursor=url.searchParams.get("cursor")??"first"; requests.push(cursor);
    expect(r.request().method()).toBe("GET");expect(url.searchParams.get("limit")).toBe("50");
    const result=cursor==="first"?{messages:[record("new","2026-12-23T12:00:00Z","Newest",true)],nextCursor:"cursor-one"}:cursor==="cursor-one"?{messages:[],nextCursor:"cursor-two"}:{messages:[record("old","2026-12-21T12:00:00Z","Oldest")],nextCursor:null};
    return r.fulfill({json:result});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:/12025550101/}).click();
  const log=page.getByRole("log"),older=page.getByRole("button",{name:"Load older messages"});
  await expect(log).toContainText("Campaign started");await expect(older).toBeVisible();
  await older.click();await expect(older).toBeVisible();await older.click();
  await expect(log).toContainText("Oldest");await expect(older).toHaveCount(0);
  expect(await log.innerText()).toMatch(/Oldest[\s\S]*Campaign started[\s\S]*Newest/);
  expect(requests).toEqual(["first","cursor-one","cursor-two"]);
});

test("variable pickers insert at the selected cursor in both composers",async({page})=>{
  await page.addInitScript(()=>{const key="campaign.replyFilters.v1:"+location.origin;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({repliedOnly:false}));});
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const writes:string[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/**",r=>{
    const url=r.request().url();if(r.request().method()!=="GET")writes.push(url);
    if(url.endsWith("/reply-variables"))return r.fulfill({json:{values:{"contact.pushName":"Miriam"},imported:{},timezoneKnown:true}});
    if(url.endsWith("/variable-fields"))return r.fulfill({json:{fields:variableCatalogFixture}});
    if(url.endsWith("/replies"))return r.fulfill({json:{conversations:[{campaignId:"demo",phone:"+12025550101",instanceId:"a",language:"en",optedOut:false,replies:[]}]}});
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/chat/findMessages/**",r=>r.fulfill({json:{messages:{records:[]}}}));
  await page.route("**/chat/findContacts/**",r=>r.fulfill({json:[{remoteJid:"12025550101@s.whatsapp.net",pushName:"Miriam"}]}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});
  const template=draft.getByLabel("Message template");
  await template.fill("Hello world");
  await template.press("Home");
  for(let i=0;i<6;i++)await template.press("ArrowRight");
  await template.press("Shift+End");
  const variables=draft.getByRole("region",{name:"Campaign variables"});
  await variables.getByLabel("Variable source").selectOption("field:contact.pushName");
  await variables.getByLabel("Default value").fill("friend");
  await variables.getByRole("button",{name:"Insert variable"}).click();
  await expect(template).toHaveValue("Hello {{contact.pushName}}");
  await expect(template).toBeFocused();
  await page.screenshot({path:"screenshots/manager-template-variable-cursor.png",fullPage:true});
  await page.getByRole("button",{name:"Replies",exact:true}).click();
  await page.getByRole("button",{name:/12025550101/}).click();
  const reply=page.getByRole("textbox",{name:"Write a reply"});
  await reply.fill("Dear !");
  await reply.press("Home");
  for(let i=0;i<5;i++)await reply.press("ArrowRight");
  await page.getByText("Insert a variable value",{exact:true}).click();
  const picker=page.locator("details").filter({hasText:"Insert a variable value"});
  await picker.getByLabel("Variable",{exact:true}).selectOption("contact.pushName");
  await expect(picker.getByText("Saved value:",{exact:false})).toContainText("Miriam");
  await picker.getByRole("button",{name:"Insert value"}).click();
  await expect(reply).toHaveValue("Dear Miriam!");
  await expect(reply).toBeFocused();
  await page.screenshot({path:"screenshots/manager-reply-variable-cursor.png",fullPage:true});
  expect(writes).toEqual([]);
});

test("variable picker explains an empty database catalog",async({page})=>{
  await page.addInitScript(()=>{const key="campaign.replyFilters.v1:"+location.origin;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({repliedOnly:false}));});
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/**",r=>{
    if(r.request().url().endsWith("/variable-fields"))return r.fulfill({json:{fields:[]}});
    if(r.request().url().endsWith("/replies"))return r.fulfill({json:{conversations:[{campaignId:"demo",phone:"+12025550101",instanceId:"a",language:"en",optedOut:false,replies:[]}]}});
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/chat/findMessages/**",r=>r.fulfill({json:{messages:{records:[]}}}));
  await page.route("**/chat/findContacts/**",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:/12025550101/}).click();
  await page.getByText("Insert a variable value",{exact:true}).click();
  const picker=page.locator("details").filter({hasText:"Insert a variable value"});
  await expect(picker.getByText("Values unavailable.")).toBeVisible();
  await expect(picker.getByRole("button",{name:"Insert value"})).toBeDisabled();
  await picker.getByLabel("Variable",{exact:true}).selectOption("manual");
  await picker.getByLabel("Value to insert").fill("Hello");
  await picker.getByRole("button",{name:"Insert value"}).click();
  await expect(page.getByRole("textbox",{name:"Write a reply"})).toHaveValue("Hello");
});

test("history and campaign replies sharing a message ID appear once",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const jid="12025550101@s.whatsapp.net";
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/**",r=>r.request().url().endsWith("/replies")?r.fulfill({json:{conversations:[{campaignId:"demo",phone:"+12025550101",instanceId:"a",language:"en",optedOut:false,replies:[
    {id:"campaign-record-1",messageId:"wa-1",direction:"inbound",text:"Shared message",createdAt:"2026-12-23T12:05:00Z"},
    {id:"campaign-record-2",direction:"inbound",text:"Reply without message ID",createdAt:"2026-12-23T12:06:00Z"},
    {id:"campaign-record-3",messageId:"wa-3",direction:"inbound",text:"Shared message",createdAt:"2026-12-23T12:07:00Z"}
  ]}]}}):r.fulfill({status:404,json:{}}));
  await page.route("**/campaigns/demo/replies/*/history**",r=>r.fulfill({json:{messages:[
    {id:"wa-1",sentAt:"2026-12-23T12:05:00Z",fromMe:false,messageType:"conversation",deletedAt:null,projection:{text:"Shared message"},campaignStart:false},
    {id:"older",sentAt:"2026-12-23T12:04:00Z",fromMe:false,messageType:"conversation",deletedAt:null,projection:{text:"History-only message"},campaignStart:false}
  ],nextCursor:null}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:/12025550101/}).click();
  const log=page.getByRole("log");
  await expect(log.getByText("History-only message",{exact:true})).toBeVisible();
  await expect(log.getByText("Shared message",{exact:true})).toHaveCount(2);
  await expect(log.getByText("Reply without message ID",{exact:true})).toHaveCount(1);
  expect(await log.innerText()).toMatch(/Shared message[\s\S]*Reply without message ID[\s\S]*Shared message/);
  await page.screenshot({path:"screenshots/manager-history-deduplication.png",fullPage:true});
});

test("draft management saves and deletes only after confirmation",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  let name="Draft",deleted=false;const writes:string[]=[];
  const url="https://example.invalid/synthetic?choice=one";
  let savedTemplates:Record<string,{text:string;linkPreview?:boolean;buttons?:{id:string;label:string}[]}>={en:{text:"Hello {{name}}",buttons:[{id:"b",label:"Button"}]}};
  let savedLines:Record<string,string>={};
  let savedKeywords:Record<string,string[]>={en:["STOP"],fr:["arrêtez"]};
  let savedDefaults:Record<string,string>={name:"Friend"};
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:deleted?[]:[{id:"demo",name,state:"draft"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo",async r=>{const method=r.request().method();if(method==="PATCH"){writes.push(method);const body=r.request().postDataJSON();expect(body.templates.en.buttons).toEqual([{id:"b",label:"Button"}]);expect(body.templates.he).toEqual({text:"שלום "+url,linkPreview:false});expect(body.templates.el).toEqual({text:"Δείτε "+url,linkPreview:true});savedTemplates=body.templates;expect(body.optOutLines.el).toBe("Για εξαίρεση, απαντήστε μην στέλνετε.");expect(body.optOutKeywords).toEqual({en:["STOP"],fr:["arrêtez"],el:["παύση","μην στέλνετε"]});savedLines=body.optOutLines;savedKeywords=body.optOutKeywords;expect(body.variableDefaults.extra).toBe("Fallback");savedDefaults=body.variableDefaults;expect(body.audience).toBeUndefined();expect(body.webhook).toBeUndefined();name=body.name;return r.fulfill({json:{id:"demo"}});}if(method==="DELETE"){writes.push(method);deleted=true;return r.fulfill({status:204,body:""});}return r.fulfill({json:{id:"demo",name,editability:{editable:true,reason:null,lockedOutcomeStatusIds:[]},defaultDailyCap:10,cooldownDays:14,fallbackLanguage:"en",audience:{sources:["imported","contacts"],combine:"AND"},participatingInstances:"all",routingRules:[],optOutKeywords:savedKeywords,optOutLines:savedLines,webhook:{targetUrl:"https://example.test/hook",configured:true},templates:savedTemplates,variableDefaults:savedDefaults}});});
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();
  const view=page.getByRole("region",{name:"Manage campaigns"});await view.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("demo");
  await view.getByRole("button",{name:"Edit draft"}).click();await view.getByLabel("Campaign name").fill("Edited");await view.getByLabel("Default: name").fill("Guest");await view.getByLabel("New language code").fill("he");await view.getByRole("button",{name:"Add language"}).click();await view.getByLabel("Template (he)").fill("שלום "+url);await view.getByLabel("Request link preview (he)").uncheck();await view.getByLabel("New language code").fill("el");await view.getByRole("button",{name:"Add language"}).click();await view.getByLabel("Template (el)").fill("Δείτε "+url);await view.getByLabel("Request link preview (el)").uncheck();await view.getByLabel("Request link preview (el)").check();await view.getByLabel("Opt-out line (el)").fill("Για εξαίρεση, απαντήστε μην στέλνετε.");await view.getByLabel("Opt-out keywords (el)").fill("παύση\nμην στέλνετε");await view.getByLabel("New language code").fill("fr");await view.getByRole("button",{name:"Add language"}).click();await view.getByRole("button",{name:"Remove language fr"}).click();await view.getByLabel("New variable name").fill("temporary");await view.getByRole("button",{name:"Add custom variable"}).click();await view.getByRole("button",{name:"Remove variable temporary"}).click();await view.getByLabel("New variable name").fill("extra");await view.getByRole("button",{name:"Add custom variable"}).click();await view.getByLabel("Default: extra").fill("Fallback");await view.getByRole("button",{name:"Save changes"}).click();
  await expect(view.getByText("Draft saved.")).toBeVisible();
  await view.getByRole("button",{name:"Edit draft"}).click();
  await expect(view.getByLabel("Request link preview (en)")).toBeDisabled();
  await expect(view.getByLabel("Request link preview (he)")).not.toBeChecked();
  await expect(view.getByLabel("Template (he)")).toHaveValue("שלום "+url);
  await expect(view.getByLabel("Request link preview (el)")).toBeChecked();
  await expect(view.getByLabel("Template (el)")).toHaveValue("Δείτε "+url);
  await expect(view.getByLabel("Opt-out line (el)")).toHaveValue("Για εξαίρεση, απαντήστε μην στέλνετε.");
  await expect(view.getByLabel("Opt-out keywords (el)")).toHaveValue("παύση\nμην στέλνετε");
  await expect(view.getByLabel("Default: extra")).toHaveValue("Fallback");
  await view.getByRole("button",{name:"Cancel edit"}).click();
  await view.getByRole("button",{name:"Delete draft"}).click();expect(writes).toEqual(["PATCH"]);await view.getByRole("button",{name:"Confirm delete"}).click();await expect(view.getByText("Draft deleted. Related records are retained.")).toBeVisible();expect(writes).toEqual(["PATCH","DELETE"]);
});

test("draft advanced settings and webhook replacement and removal",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const writes:Record<string,unknown>[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"advanced",name:"Draft",state:"draft"}]}}));
  await page.route("**/campaigns/advanced/replies",r=>r.fulfill({json:{conversations:[]}}));
  const saved:Record<string,unknown>={id:"advanced",name:"Draft",editability:{editable:true,reason:null,lockedOutcomeStatusIds:[]},defaultDailyCap:10,cooldownDays:14,fallbackLanguage:"en",templates:{en:{text:"Hello"}},variableDefaults:{},audience:{sources:["imported"],combine:"OR"},participatingInstances:"all",routingRules:[],optOutKeywords:{en:["STOP"]},webhook:{targetUrl:"https://example.test/old",configured:true}};
  await page.route("**/campaigns/advanced",r=>{
    if(r.request().method()==="PATCH"){
      const body=r.request().postDataJSON() as Record<string,unknown>;writes.push(body);
      for(const [key,value] of Object.entries(body)){
        if(value===null)delete saved[key];
        else if(key==="webhook")saved[key]={targetUrl:(value as {targetUrl:string}).targetUrl,configured:true};
        else saved[key]=value;
      }
      return r.fulfill({json:{id:"advanced"}});
    }
    return r.fulfill({json:saved});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();const view=page.getByRole("region",{name:"Manage campaigns"});await view.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("advanced");await view.getByRole("button",{name:"Edit draft"}).click();
  await view.getByLabel("Start date").fill("2027-01-05"); await view.getByLabel("End date").fill("2027-01-15"); await view.getByLabel("Use default window (09:00–22:00)").uncheck(); await view.getByLabel("Start hour").selectOption("10"); await view.getByLabel("End hour").selectOption("21");
  await view.getByLabel("Opt-out pause threshold (%)").fill("25");await view.getByLabel("Enable inbound trigger").check();await view.getByLabel("Message",{exact:true}).selectOption("different");await view.getByLabel("Inbound message (en)").fill("Thanks for writing");await view.getByLabel("Unit").selectOption("1440");await view.getByLabel("Delay").fill("2");
  await view.getByText("Advanced campaign settings").click();await view.getByLabel("Routing rules").fill(JSON.stringify([{dimension:"region",recipientValue:"+1",senderValue:"+1",enforcement:"mandatory"}]));
  await view.getByLabel("Action",{exact:true}).selectOption("replace");await view.getByLabel("Webhook URL",{exact:true}).fill("https://example.test/new");await view.getByLabel("New signing secret").fill("synthetic-secret");await view.getByRole("button",{name:"Save changes"}).click();await expect(view.getByText("Draft saved.")).toBeVisible();expect(writes[0].startDate).toBe("2027-01-05");expect(writes[0].endDate).toBe("2027-01-15");expect(writes[0].sendingWindow).toEqual({startHour:10,endHour:21});expect(writes[0].routingRules).toEqual([{dimension:"region",recipientValue:"+1",senderValue:"+1",enforcement:"mandatory"}]);expect(writes[0].optOutPausePercent).toBe(25);expect(writes[0].inboundTrigger).toEqual({delayMinutes:2880,existing:true,newRecipients:false,messageMode:"different",templates:{en:{text:"Thanks for writing"}}});expect(writes[0].webhook).toEqual({targetUrl:"https://example.test/new",signingSecret:"synthetic-secret"});
  await view.getByRole("button",{name:"Edit draft"}).click();
  await expect(view.getByLabel("Start date")).toHaveValue("2027-01-05");await expect(view.getByLabel("End date")).toHaveValue("2027-01-15");
  if(!await view.getByLabel("Action",{exact:true}).isVisible())await view.getByText("Advanced campaign settings").click();
  await view.getByLabel("Action",{exact:true}).selectOption("remove");await view.getByRole("button",{name:"Save changes"}).click();await expect(view.getByText("Draft saved.")).toBeVisible();await expect.poll(()=>writes.length).toBe(2);expect(writes[1]).toEqual({webhook:null});expect(saved.startDate).toBe("2027-01-05");expect(saved.endDate).toBe("2027-01-15");expect(saved.sendingWindow).toEqual({startHour:10,endHour:21});
});


test("login form still validates synthetic credentials after dependency upgrades", async ({ page }) => {
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/login");
  await page.locator("#login-serverUrl").fill("not-a-url");
  await page.locator("#login-apiKey").fill("");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText("URL inválida")).toBeVisible();
  await expect(page.getByText("API Key é obrigatória")).toBeVisible();
});

test("reply board keeps drafts and original senders separate for the same phone across campaigns",async({page})=>{
  const phone="+12025550131";
  const sent:Array<{campaign:string;phone:string;instanceId:string;text:string}>=[];
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"sender-a",name:"Number A"},{id:"sender-b",name:"Number B"}]}));
  await page.route("**/campaigns/**",async r=>{
    const url=new URL(r.request().url()), parts=url.pathname.split("/").filter(Boolean);
    if(parts.length===1)return r.fulfill({json:{campaigns:[{id:"alpha",name:"Alpha"},{id:"beta",name:"Beta"}]}});
    const campaign=parts[1], instanceId=campaign==="alpha"?"sender-a":"sender-b";
    if(parts.length===3&&parts[2]==="replies"){
      if(r.request().method()==="POST"){
        const body=r.request().postDataJSON();sent.push({campaign,...body});
        if(body.phone!==phone||body.instanceId!==instanceId)return r.fulfill({status:400,json:{message:"Wrong original sender"}});
        return r.fulfill({status:201,json:syntheticReplyReceipt(campaign,body)});
      }
      return r.fulfill({json:{conversations:[{campaignId:campaign,phone,instanceId,language:"en",optedOut:false,replies:[{id:"reply-"+campaign,direction:"inbound",text:"Message "+campaign,createdAt:"2026-01-05T12:05:00Z"}]}]}});
    }
    if(parts.at(-1)==="history")return r.fulfill({json:{messages:[],nextCursor:null}});
    return r.fulfill({status:404,json:{message:"Synthetic endpoint unavailable"}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  const a=page.getByRole("button",{name:/Number A.*alpha/}), b=page.getByRole("button",{name:/Number B.*beta/});
  await expect(a).toBeVisible();await expect(b).toBeVisible();
  const composer=page.getByRole("textbox",{name:"Write a reply"});
  await a.click();await composer.fill("Reply A");
  await b.click();await composer.fill("Reply B");
  await a.click();await expect(composer).toHaveValue("Reply A");await composer.press("Enter");
  await expect.poll(()=>sent.length).toBe(1);
  await b.click();await expect(composer).toHaveValue("Reply B");await expect(composer).toBeEnabled();await composer.press("Enter");
  await expect.poll(()=>sent.length).toBe(2);
  expect(sent).toEqual([{campaign:"alpha",phone,instanceId:"sender-a",text:"Reply A"},{campaign:"beta",phone,instanceId:"sender-b",text:"Reply B"}]);
});

test("unsaved creation draft survives reload in the same authenticated tab",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/**",r=>r.fulfill({status:404,json:{}}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns"); await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  let draft=page.getByRole("region",{name:"Campaign creation draft"});
  await draft.getByLabel("Campaign name").fill("Reload draft");
  await draft.getByLabel("Add language code").fill("he"); await draft.getByRole("button",{name:"Add language",exact:true}).click();
  await draft.getByLabel("Message template").fill("שלום");
  await expect.poll(()=>page.evaluate(()=>(sessionStorage.getItem("campaign.creationDraft.v1")?.includes("Reload draft") && sessionStorage.getItem("campaign.creationDraft.v1")?.includes("שלום")))).toBe(true);
  expect(await page.evaluate(()=>sessionStorage.getItem("campaign.creationDraft.v1"))).not.toContain("test-only");
  await page.reload(); await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  draft=page.getByRole("region",{name:"Campaign creation draft"});
  await expect(draft.getByLabel("Campaign name")).toHaveValue("Reload draft");
  await expect(draft.getByLabel("Template language")).toHaveValue("he");
  await expect(draft.getByLabel("Message template")).toHaveValue("שלום");
});


test("Hebrew campaign navigation and management labels",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","he");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await expect(page.getByRole("link",{name:"קמפיינים"})).toBeVisible();
  await page.getByRole("button",{name:"ניהול קמפיינים"}).click();
  await expect(page.getByRole("region",{name:"ניהול קמפיינים"}).getByRole("combobox",{name:"קמפיין"})).toBeVisible();
});


test("creation preview responds at mobile tablet and desktop widths",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/variable-fields",r=>r.fulfill({json:{fields:[]}}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns"); await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});
  await draft.getByLabel("Message template").fill("Hello from the synthetic campaign");
  await expect(draft.getByRole("complementary",{name:"Message preview"})).toContainText("Hello from the synthetic campaign");
  for(const width of [360,768,1280]){await page.setViewportSize({width,height:900});await page.screenshot({path:`screenshots/manager-create-preview-${width}.png`,fullPage:true});}
});


test("automation safety dialog wraps labels and every exit works at responsive widths",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const saves:unknown[]=[];
  await page.route("**/settings-template/list",r=>r.fulfill({json:[]}));
  await page.route("**/settings-template/create",async r=>{saves.push(r.request().postDataJSON());await r.fulfill({json:{id:"synthetic-template"}});});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/settings-templates");
  const open=page.getByRole("button",{name:"New template"});
  const dialog=page.getByRole("dialog",{name:"New template"});
  for(const width of [360,768,1280]){
    await page.setViewportSize({width,height:900});
    await open.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Enable outbound safety policy",{exact:true})).toHaveCount(0);
    await expect(dialog.getByText("Typing: 0–0 ms, depending on message length and variation.")).toBeVisible();
    const notice=dialog.getByText("Campaigns require the number’s outreach limit",{exact:false});
    await notice.scrollIntoViewIfNeeded();
    const label=dialog.getByText("Automation safety & pacing",{exact:true});
    await expect(label).toBeVisible();
    expect(await label.evaluate(el=>getComputedStyle(el).wordBreak)).toBe("normal");
    await page.screenshot({path:`screenshots/manager-safety-settings-${width}.png`,fullPage:true});
    const cancel=dialog.getByRole("button",{name:"Cancel",exact:true});
    const save=dialog.getByRole("button",{name:"Save template",exact:true});
    await cancel.scrollIntoViewIfNeeded();
    const [bounds,cancelBox,saveBox]=await Promise.all([dialog.boundingBox(),cancel.boundingBox(),save.boundingBox()]);
    expect(bounds).not.toBeNull(); expect(cancelBox).not.toBeNull(); expect(saveBox).not.toBeNull();
    expect(cancelBox!.y+cancelBox!.height).toBeLessThanOrEqual(bounds!.y+bounds!.height+1);
    expect(saveBox!.y+saveBox!.height).toBeLessThanOrEqual(bounds!.y+bounds!.height+1);
    expect(cancelBox!.height).toBeGreaterThanOrEqual(44); expect(saveBox!.height).toBeGreaterThanOrEqual(44);
    await cancel.click(); await expect(dialog).toBeHidden();
    await open.click(); await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
    await open.click(); const close=dialog.getByRole("button",{name:"Close"});
    await expect.poll(async()=>((await close.boundingBox())?.width??0)).toBeGreaterThanOrEqual(44);
    await expect.poll(async()=>((await close.boundingBox())?.height??0)).toBeGreaterThanOrEqual(44);
    await close.click(); await expect(dialog).toBeHidden();
    await open.click(); await page.mouse.click(1,1); await expect(dialog).toBeHidden();
    await open.click(); await dialog.getByLabel("Template name").fill("Synthetic "+width);
    await dialog.getByRole("button",{name:"Save template",exact:true}).click();
    await expect(dialog).toBeHidden();
  }
  expect(saves).toHaveLength(3);
  for (const save of saves as any[]) {
    expect(save.settings.automationSafety).not.toHaveProperty("enabled");
    expect(save.settings.automationSafety.typing.minMs).toBe(0);
    expect(save.settings.automationSafety.typing.maxMs).toBe(0);
  }
});

test("legacy master false cannot hide configured waits and empty bounds save zero without disabling protections",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const saves:any[]=[];
  let settings:any={automationSafety:{enabled:false,typing:{enabled:false,minMs:1200,maxMs:1800},rateLimit:{instancePerHour:7,minimumIntervalMs:900},duplicate:{enabled:true,windowSeconds:90}}};
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/settings-template/list",r=>r.fulfill({json:[{id:"legacy-waits",name:"Legacy waits",settings,createdAt:"2026-12-29T00:00:00Z",updatedAt:"2026-12-29T00:00:00Z"}]}));
  await page.route("**/settings-template/edit",async r=>{ const data=r.request().postDataJSON();saves.push(data);settings=data.settings;await r.fulfill({json:{id:"legacy-waits"}}); });
  await page.goto("/manager/settings-templates");
  const open=page.getByRole("button",{name:"Edit",exact:true});
  const dialog=page.getByRole("dialog",{name:"Edit template"});
  await open.click();
  await expect(dialog.getByText("Typing: 1200–1800 ms, depending on message length and variation.")).toBeVisible();
  await expect(dialog.getByText("Minimum gap for the same recipient: 900 ms.")).toBeVisible();
  await expect(dialog.getByText("Enable outbound safety policy",{exact:true})).toHaveCount(0);
  await dialog.getByRole("button",{name:"Save template",exact:true}).click();
  await expect(dialog).toBeHidden();
  expect(saves).toHaveLength(1);
  expect(saves[0].settings.automationSafety).not.toHaveProperty("enabled");
  expect(saves[0].settings.automationSafety.typing).toMatchObject({enabled:true,minMs:1200,maxMs:1800});
  expect(saves[0].settings.automationSafety.rateLimit).toMatchObject({instancePerHour:7,minimumIntervalMs:900});
  await open.click();
  await dialog.getByRole("spinbutton",{name:"Shortest typing indicator (ms)"}).fill("");
  await dialog.getByRole("spinbutton",{name:"Longest typing indicator (ms)"}).fill("");
  await expect(dialog.getByText("Typing: 0–0 ms, depending on message length and variation.")).toBeVisible();
  await expect(dialog.getByText("Minimum gap for the same recipient: 900 ms.")).toBeVisible();
  await dialog.getByRole("button",{name:"Save template",exact:true}).click();
  await expect(dialog).toBeHidden();
  expect(saves).toHaveLength(2);
  expect(saves[1].settings.automationSafety).not.toHaveProperty("enabled");
  expect(saves[1].settings.automationSafety.typing).toMatchObject({enabled:false,minMs:0,maxMs:0});
  expect(saves[1].settings.automationSafety.rateLimit).toMatchObject({instancePerHour:7,minimumIntervalMs:900});
  expect(saves[1].settings.automationSafety.duplicate).toMatchObject({enabled:true,windowSeconds:90});
});

test("Hebrew sign-out dialog exits work at mobile, tablet and desktop sizes",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","he");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  const signOut=page.locator("header").first().getByRole("button",{name:"התנתקות"});
  const dialog=page.getByRole("dialog",{name:"להתנתק?"});
  for(const width of [360,768,1280]){
    await page.setViewportSize({width,height:900});
    await expect(signOut).toBeVisible();
    expect((await signOut.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await signOut.click(); await expect(dialog).toBeVisible();
    await expect.poll(async()=>((await dialog.getByRole("button",{name:"סגירה"}).boundingBox())?.width??0)).toBeGreaterThanOrEqual(44);
    await expect.poll(async()=>((await dialog.getByRole("button",{name:"ביטול"}).boundingBox())?.height??0)).toBeGreaterThanOrEqual(44);
    await dialog.getByRole("button",{name:"ביטול"}).click(); await expect(dialog).toBeHidden();
    await signOut.click(); await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
    await signOut.click(); await dialog.getByRole("button",{name:"סגירה"}).click(); await expect(dialog).toBeHidden();
    await signOut.click(); await page.mouse.click(1,1); await expect(dialog).toBeHidden();
  }
  await signOut.click(); await dialog.getByRole("button",{name:"התנתקות"}).click();
  await expect(page).toHaveURL(/\/manager\/login/);
});

test("number template retains campaign hard cap and edits the existing warm-up",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const policy={allowed:true,region:"+30",languages:["he","el"],dailyCap:20,warmup:{startedAt:"2026-12-29T00:00:00Z",dailyCaps:[5,10,20]}};
  let saved:any;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/settings-template/list",r=>r.fulfill({json:[{id:"fixture",name:"Fixture",settings:{campaigns:policy,automationSafety:{enabled:true,rateLimit:{instancePerHour:12}}},createdAt:"2026-12-29T00:00:00Z",updatedAt:"2026-12-29T00:00:00Z"}]}));
  await page.route("**/settings-template/edit",r=>{saved=r.request().postDataJSON();return r.fulfill({json:{id:"fixture"}});});
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/settings-templates"); await page.getByRole("button",{name:"Edit",exact:true}).click();
  const dialog=page.getByRole("dialog",{name:"Edit template"});
  await expect(dialog.getByLabel("Number cold-opening cap (optional)")).toHaveValue("20");
  await expect(dialog.getByLabel("Warm-up daily caps")).toHaveValue("5, 10, 20");
  await dialog.getByLabel("Warm-up daily caps").fill("5, 4");
  await dialog.getByRole("button",{name:"Save template"}).click();
  await expect(dialog.getByText(/nondecreasing whole-number caps/)).toBeVisible(); expect(saved).toBeUndefined();
  await expect(dialog.getByLabel("Maximum messages per hour (whole instance, optional)")).toHaveValue("12");
  await dialog.getByLabel("Warm-up daily caps").fill("5, 10, 15, 20");
  await dialog.getByRole("spinbutton",{name:"Longest typing indicator (ms)"}).fill("40001");
  await dialog.getByRole("button",{name:"Save template"}).click();
  await expect(dialog).toBeVisible(); expect(saved).toBeUndefined();
  await dialog.getByRole("spinbutton",{name:"Longest typing indicator (ms)"}).fill("40000");
  await dialog.getByRole("button",{name:"Save template"}).click(); await expect(dialog).toBeHidden();
  expect(saved.settings.campaigns).toEqual({...policy,warmup:{...policy.warmup,dailyCaps:[5,10,15,20]}});
  expect(saved.settings.automationSafety.rateLimit.instancePerHour).toBe(12);
  expect(saved.settings.automationSafety.typing.maxMs).toBe(40000);
});

test("operator reviews pauses and reconciles held follow-ups safely",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  let held=true,followup=true;const writes:Record<string,unknown>[]=[];
  await page.route("**/campaigns/operator/**",async r=>{
    const path=new URL(r.request().url()).pathname;
    if(r.request().method()==="POST"){
      const body=r.request().postDataJSON();writes.push(body);
      if(body.target==="pause")return r.fulfill({status:409,json:{outcome:"blocked",reason:"threshold_crossed"}});
      if(body.target==="unattributed"){held=false;return r.fulfill({json:{outcome:"released"}});}
      followup=false;return r.fulfill({json:{outcome:"skipped"}});
    }
    if(path.endsWith("/audit")||path.endsWith("/unattributed-observations"))return r.fulfill({json:[]});
    if(path.endsWith("/follow-ups"))return r.fulfill({json:followup?[{campaignId:"c",campaignName:"Follow-up",parentCampaignId:"p",phone:"+12025550101",reason:"unavailable"}]:[]});
    return r.fulfill({json:{...(held?{globalHold:{generation:"hold-1",observedAt:"2026-12-29T12:00:00Z"}}:{}),numbers:[{instanceId:"sender",name:"Sender A",decision:"paused",reason:"threshold_crossed",pause:{generation:"pause-1",pausedAt:"2026-12-29T12:00:00Z",threshold:25,numerator:1,denominator:4}}]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();
  const section=page.getByRole("region",{name:"Safety review"});await section.getByRole("button",{name:"Review number holds and follow-ups"}).click();
  await section.getByRole("button",{name:"Review release pause"}).click();
  await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("Reviewed recorded evidence");
  const toggle=section.getByRole("button",{name:"Review number holds and follow-ups"});
  await toggle.click();await toggle.click();
  await expect(section.getByRole("group",{name:"Confirm safety review"})).toHaveCount(0);expect(writes).toEqual([]);
  await section.getByRole("button",{name:"Review release pause"}).click();
  await expect(section.getByLabel("Operator")).toHaveValue("");await expect(section.getByLabel("Evidence and reason")).toHaveValue("");
  await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("Reviewed recorded evidence");
  await section.getByRole("button",{name:"Confirm action"}).click();await expect(section.getByRole("status")).toContainText("Opt-out threshold crossed");
  await section.getByRole("button",{name:"Review release",exact:true}).click();
  await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("Verified all observations independently");
  await expect(section.getByRole("button",{name:"Confirm action"})).toBeDisabled();await section.getByRole("checkbox",{name:/I independently verified every observation/}).check();
  await section.getByRole("button",{name:"Confirm action"}).click();await expect(section.getByText("Unattributed sender: all numbers held")).toHaveCount(0);
  expect(writes[1]).toMatchObject({instanceId:"",target:"unattributed",generation:"hold-1",verifiedFalsePositive:true});
  await section.getByRole("button",{name:"Review skip"}).click();await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("No reliable identity available");
  await section.getByRole("button",{name:"Confirm action"}).click();await expect(section.getByText("No held follow-ups.")).toBeVisible();
  expect(writes[2]).toMatchObject({campaignId:"c",phone:"+12025550101",action:"skip"});
  await expect(section.getByRole("status")).toContainText("Recorded: Skipped");
});

test("operator verifies an unattributed observation against recorded archive evidence",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  let held=true;let submitted:Record<string,unknown>|undefined;
  await page.route("**/campaigns/operator/**",async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith("/reconcile")){submitted=r.request().postDataJSON();held=false;return r.fulfill({json:{outcome:"reconciled"}});}
    if(path.endsWith("/unattributed-observations"))return r.fulfill({json:[{id:"observation",messageId:"message",jid:"123@lid",observedAt:"2026-12-29T12:00:00Z",candidates:[{id:"archive-record",instanceName:"Sender A"}]}]});
    if(path.endsWith("/follow-ups")||path.endsWith("/audit"))return r.fulfill({json:[]});
    return r.fulfill({json:{...(held?{globalHold:{active:true,generation:"version-1",observedAt:"2026-12-29T12:00:00Z"}}:{}),numbers:[]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();
  const section=page.getByRole("region",{name:"Safety review"});await section.getByRole("button",{name:"Review number holds and follow-ups"}).click();
  await section.getByRole("button",{name:"Review keep",exact:true}).click();
  const verify=section.getByRole("button",{name:/Verify archived message/});await expect(verify).toBeDisabled();
  await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("Matched the recorded inbound event");await verify.click();
  await expect(section.getByRole("status")).toContainText("Evidence reconciled");
  expect(submitted).toMatchObject({instanceId:"",generation:"version-1",observationId:"observation",archiveRecordId:"archive-record",operator:"Reviewer"});
  expect(submitted).not.toHaveProperty("phone");
});

test("operator records one independently verified false positive",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  let submitted:Record<string,unknown>|undefined;
  await page.route("**/campaigns/operator/**",async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith("/reconcile")){submitted=r.request().postDataJSON();return r.fulfill({json:{outcome:"reconciled",reason:"false_positive_recorded"}});}
    if(path.endsWith("/unattributed-observations"))return r.fulfill({json:[{id:"observation",messageId:"message",jid:"123@lid",messageText:"Please stop by",observedAt:"2026-12-29T12:00:00Z",candidates:[{id:"archive-record",instanceName:"Sender A"}]}]});
    if(path.endsWith("/follow-ups")||path.endsWith("/audit"))return r.fulfill({json:[]});
    return r.fulfill({json:{globalHold:{active:true,generation:"version-1",observedAt:"2026-12-29T12:00:00Z"},numbers:[]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();
  const section=page.getByRole("region",{name:"Safety review"});await section.getByRole("button",{name:"Review number holds and follow-ups"}).click();
  await section.getByRole("button",{name:"Review keep",exact:true}).click();await expect(section.getByText("Please stop by")).toBeVisible();
  await section.getByRole("button",{name:"Review false positive"}).click();
  const confirm=section.getByRole("button",{name:"Confirm false positive"});await expect(confirm).toBeDisabled();
  await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("Reviewed the original context independently");
  await expect(confirm).toBeDisabled();await section.getByRole("checkbox",{name:/I reviewed this message/}).check();await confirm.click();
  await expect(section.getByRole("status")).toContainText("Evidence reconciled");
  expect(submitted).toMatchObject({instanceId:"",generation:"version-1",observationId:"observation",archiveRecordId:"archive-record",resolution:"false_positive",verifiedFalsePositive:true});
  expect(submitted).not.toHaveProperty("phone");
});

test("operator attaches verified references while preserving an unresolved legacy hold",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  let generation="version-1";const writes:Record<string,unknown>[]=[];
  await page.route("**/campaigns/operator/**",async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith("/evidence")){writes.push(r.request().postDataJSON());generation="version-2";return r.fulfill({json:{outcome:"attached"}});}
    if(path.endsWith("/unattributed-observations"))return r.fulfill({json:[{id:"observation",jid:"123@lid",messageText:"STOP",observedAt:"2026-12-29T12:00:00Z",candidates:[]}]});
    if(path.endsWith("/follow-ups")||path.endsWith("/audit"))return r.fulfill({json:[]});
    return r.fulfill({json:{globalHold:{active:true,generation,legacyUntracked:true,observedAt:"2026-12-29T12:00:00Z"},numbers:[]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();
  const section=page.getByRole("region",{name:"Safety review"});await section.getByRole("button",{name:"Review number holds and follow-ups"}).click();await section.getByRole("button",{name:"Review keep",exact:true}).click();
  await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("Reviewed supporting case records");await section.getByLabel("Evidence reference").fill("case:42");
  const attach=section.getByRole("button",{name:"Attach evidence to legacy hold"});await expect(attach).toBeDisabled();
  await section.getByRole("checkbox",{name:/I independently checked this reference/}).check();await attach.click();
  await expect(section.getByRole("status")).toContainText("hold remains in force");await expect(section.getByText("Unresolved opt-out identity: number-wide hold")).toBeVisible();
  expect(writes[0]).toMatchObject({instanceId:"",generation:"version-1",reference:"case:42",independentlyVerified:true});expect(writes[0]).not.toHaveProperty("phone");
  await section.getByRole("button",{name:"Review keep",exact:true}).click();await section.getByLabel("Operator").fill("Reviewer");await section.getByLabel("Evidence and reason").fill("Keep until source evidence is available");
  await section.getByRole("button",{name:"Keep this observation held"}).click();await expect(section.getByRole("status")).toContainText("Observation kept");
  expect(writes[1]).toMatchObject({instanceId:"",generation:"version-2",observationId:"observation",action:"keep"});
});

test("running campaign requires explicit approval for a ready new number",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  let approved=false;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"onboarding",name:"Running",state:"running"}]}}));
  await page.route("**/campaigns/onboarding/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/onboarding/senders/new/enroll",r=>{approved=true;return r.fulfill({json:{enrolled:true}});});
  await page.route("**/campaigns/onboarding/senders",r=>r.fulfill({json:{senders:[{id:"new",name:"New number",enrolled:approved,selected:true,ready:true}]}}));
  await page.route("**/campaigns/onboarding",r=>r.fulfill({json:{id:"onboarding",name:"Running",defaultDailyCap:10,cooldownDays:14,fallbackLanguage:"en",templates:{en:{text:"Hello"}},variableDefaults:{},audience:{sources:["imported"],combine:"OR"},participatingInstances:"all",routingRules:[],optOutKeywords:{}}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();
  const view=page.getByRole("region",{name:"Manage campaigns"});await view.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("onboarding");
  const numbers=view.getByRole("region",{name:"Campaign numbers"});await expect(numbers.getByText("Awaiting approval")).toBeVisible();
  await numbers.getByRole("button",{name:"Approve number"}).click();await expect(numbers.getByText("Approved",{exact:true})).toBeVisible();expect(approved).toBe(true);
});

test("invalid opt-out wording can be corrected after a confirmed rejection",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  let attempts=0;let saved:Record<string,unknown>|null=null;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/**",r=>{
    const url=r.request().url();
    if(url.endsWith("/opt-out-line-defaults"))return r.fulfill({json:{en:{text:"To opt out, reply STOP.",keyword:"STOP"}}});
    if(url.endsWith("/variable-fields"))return r.fulfill({json:{fields:variableCatalogFixture}});
    if(url.endsWith("/create")&&r.request().method()==="POST"){
      attempts++;if(attempts===1)return r.fulfill({status:400,json:{message:"Invalid campaign"}});
      saved={...r.request().postDataJSON(),id:"corrected"};return r.fulfill({status:201,json:saved});
    }
    if(url.endsWith("/corrected"))return r.fulfill({json:saved});
    return r.fulfill({status:404,json:{}});
  });
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});await draft.getByRole("textbox",{name:"Campaign name",exact:true}).fill("Test");await draft.getByLabel("Daily cap per number").fill("10");await draft.getByLabel("Cross-campaign cooldown (days)").fill("14");await draft.getByLabel("Message template").fill("Hello");
  await expect(draft.getByText("Appended once to every message so recipients can stop future campaigns.",{exact:false})).toBeVisible();
  await draft.getByLabel("Opt-out keywords (en)").fill("LEAVE");
  await draft.getByLabel("Opt-out line (en)").fill("Reply {{name}}LEAVE.");await draft.getByRole("button",{name:"Save campaign"}).click();
  await expect(draft.getByRole("alert").filter({hasText:"Campaign was not saved"})).toBeVisible();await expect(draft.getByRole("button",{name:"Save campaign"})).toBeEnabled();
  await draft.getByLabel("Variable name").fill("name");
  await draft.getByLabel("Default value").fill("friend");
  await draft.getByRole("button",{name:"Insert variable"}).click();
  const body=["Hello","Reply LEAVE, {{name}}.","Reply LEAVE, {{name}}."].join("\u2028");
  await draft.getByLabel("Message template").fill(body);
  await draft.getByLabel("Opt-out line (en)").fill("Reply LEAVE, {{name}}.");
  const preview=draft.getByRole("complementary",{name:"Message preview"});
  await expect(preview).toContainText("Reply LEAVE, friend.");
  expect((await preview.innerText()).split("Reply LEAVE, friend.").length-1).toBe(1);
  await draft.getByRole("button",{name:"Save campaign"}).click();
  await expect(draft.getByText("Campaign saved and templates verified:",{exact:false})).toContainText("corrected");expect(attempts).toBe(2);
  expect(saved).toMatchObject({templates:{en:{text:body}},optOutLines:{en:"Reply LEAVE, {{name}}."},optOutKeywords:{en:["LEAVE"]},variableDefaults:{name:"friend"}});
});


test("replies default to anyone who replied and phone search filters live",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const inbound={id:"in",direction:"inbound",text:"Hello",createdAt:"2026-12-23T12:05:00Z"};
  const outbound={id:"out",direction:"outbound",text:"Answer",createdAt:"2026-12-23T12:06:00Z"};
  const threads=[{phone:"+12025550101",outcomeStatusId:"needs-follow-up",replies:[inbound]},{phone:"+12025550102",name:"Miriam",outcomeStatusId:"successful",replies:[inbound,outbound]},{phone:"+12025550103",replies:[]},{phone:"+12025550104",replied:true,outcomeStatusId:null,outcomeStatusName:null,replies:[]}].map(row=>({...row,campaignId:"demo",instanceId:"a",language:"en",optedOut:false}));
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"a",name:"Number A"}]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:threads}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  const filter=page.getByRole("radio",{name:"With replies",exact:true});
  await expect(filter).toBeChecked();
  await expect(page.getByRole("button",{name:/12025550101/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550103/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550104/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550104/})).not.toContainText("Needs follow-up");
  await page.getByLabel("Search phone or name").fill("+1 (202) 555-0102");
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await page.getByLabel("Search phone or name").fill("Miriam");
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await page.getByLabel("Search phone or name").clear();
  await page.getByLabel("Status",{exact:true}).selectOption("outcome:successful");
  await expect(page.getByRole("button",{name:/12025550101/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550102/})).toBeVisible();
  await page.getByLabel("Status",{exact:true}).selectOption("outcome:needs-follow-up");
  await expect(page.getByRole("button",{name:/12025550101/})).toBeVisible();
  await expect(page.getByRole("button",{name:/12025550104/})).toHaveCount(0);
  await expect(page.getByRole("button",{name:/12025550102/})).toHaveCount(0);
  await page.getByLabel("Status",{exact:true}).selectOption("");
  await page.getByRole("radio",{name:"All",exact:true}).check();
  await expect(page.getByRole("button",{name:/12025550103/})).toBeVisible();
  await page.reload();
  await expect(filter).not.toBeChecked();
  await expect(page.getByRole("button",{name:/12025550103/})).toBeVisible();
});
import "./campaigns.569-threshold";
import "./campaigns.569-evidence";
import "./campaigns.5610-optout";
import "./instance.baileys-740";

test("quick reply planning blocker is localized", async () => {
  const { planningReason } = await import("../src/pages/Campaigns/planning-labels");
  expect(planningReason("invalid_quick_replies", "en")).toBe("Interactive choices are invalid after replacing variables");
  expect(planningReason("invalid_quick_replies", "he")).toBe("אפשרויות הבחירה אינן תקינות לאחר החלפת המשתנים");
  expect(planningReason("invalid_quick_replies", "el")).toBe("Οι διαδραστικές επιλογές δεν είναι έγκυρες μετά την αντικατάσταση μεταβλητών");
});

test("duplicate stored campaign buttons remain visible until individually removed",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"duplicates",name:"Draft",state:"draft"}]}}));
  await page.route("**/campaigns/duplicates",r=>r.fulfill({json:{id:"duplicates",name:"Draft",editability:{editable:true,reason:null,lockedOutcomeStatusIds:[]},defaultDailyCap:10,cooldownDays:14,fallbackLanguage:"en",templates:{en:{text:"Hello",buttons:[{id:"same",label:"First"},{id:"same",label:"Second"}]}},variableDefaults:{},audience:{sources:["imported"],combine:"OR"},participatingInstances:"all",routingRules:[],optOutKeywords:{}}}));
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Manage campaigns"}).click();
  const view=page.getByRole("region",{name:"Manage campaigns"});await view.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("duplicates");await view.getByRole("button",{name:"Edit draft"}).click();
  const buttons=view.getByRole("group",{name:"Optional buttons (en)"});
  await expect(buttons.getByText("First",{exact:true})).toBeVisible();await expect(buttons.getByText("Second",{exact:true})).toBeVisible();
  await expect(buttons.getByRole("alert")).toContainText("duplicated");
  await buttons.getByRole("button",{name:"Remove button same"}).first().click();
  await expect(buttons.getByText("First",{exact:true})).toHaveCount(0);await expect(buttons.getByText("Second",{exact:true})).toBeVisible();await expect(buttons.getByRole("alert")).toHaveCount(0);
});

test("campaign list draft preserves authored choices and blocks incomplete options",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  await page.route("**/campaigns/**",r=>r.fulfill({status:404,json:{}}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[]}}));
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.goto("/manager/campaigns");await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});
  await draft.getByLabel("Campaign name").fill("List draft");await draft.getByLabel("Daily cap per number").fill("5");await draft.getByLabel("Cross-campaign cooldown (days)").fill("0");await draft.getByLabel("Message template").fill("Hello");
  const list=draft.getByRole("group",{name:"Optional choice list (en)"});await list.getByRole("button",{name:"Add list",exact:true}).click();
  await expect(draft.getByRole("button",{name:"Save campaign"})).toBeDisabled();
  await list.getByLabel("List title").fill("Choose a class");await list.getByLabel("Section title").fill("This week");await list.getByLabel("Choice ID").fill("study");await list.getByLabel("Choice label").fill("Study session");
  await expect(draft.getByRole("complementary",{name:"Message preview"})).toContainText("Study session");await expect(draft.getByLabel("Request link preview (en)")).toBeDisabled();await expect(draft.getByRole("button",{name:"Save campaign"})).toBeEnabled();
  await page.getByRole("button",{name:"Replies",exact:true}).click();await page.getByRole("button",{name:"Create campaign",exact:true}).click();await expect(list.getByLabel("Choice ID")).toHaveValue("study");
  await page.screenshot({path:"/tmp/evo-list-en.png",fullPage:true});
  for(const [locale,create,heading,width] of [["he","יצירת קמפיין","רשימת בחירה אופציונלית (en)",390],["el","Δημιουργία καμπάνιας","Προαιρετική λίστα επιλογών (en)",1280]] as const){
    await page.setViewportSize({width,height:900});
    await page.evaluate(lang=>localStorage.setItem("i18nextLng",lang),locale);
    await page.reload();await page.getByRole("button",{name:create,exact:true}).click();
    await expect(page.getByRole("group",{name:heading})).toBeVisible();
    await page.screenshot({path:`/tmp/evo-list-${locale}.png`,fullPage:true});
  }
});
