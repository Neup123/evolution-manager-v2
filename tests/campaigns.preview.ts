import { readFileSync } from "node:fs";
import {test,expect} from "@playwright/test";

test("planning preview refreshes read-only assignments without locking",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const methods:string[]=[];
  let refreshed=false;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo campaign"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo/preview",r=>{
    methods.push(r.request().method());
    const assignments=[{phone:"+12025550101",instanceId:"sender-a",language:"en",template:{text:"Hello\nTo opt out, reply STOP.",optOutLine:"To opt out, reply STOP."}},refreshed?{phone:"+12025550102",instanceId:"sender-b",language:"he"}:{phone:"+12025550102",excluded:"cooldown",blockers:[{tier:"number",reason:"safety_tracking_disabled",instanceId:"sender-b"}]}];
    return r.fulfill({json:{asOf:refreshed?"2026-12-25T10:01:00Z":"2026-12-25T10:00:00Z",recipientCount:2,assignedCount:refreshed?2:1,assignments,variableSources:{"contact.pushName":{custom:0,database:1,default:0,unknownStored:0,missing:0,unassigned:1}}}});
  });
  await page.clock.install();
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  const firstResponse=page.waitForResponse(response=>new URL(response.url()).pathname==="/campaigns/demo/preview"&&response.request().method()==="GET");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  expect((await firstResponse).status()).toBe(200);
  const view=page.getByRole("region",{name:"Planning preview"});
  await expect(view.locator("time")).toHaveAttribute("datetime","2026-12-25T10:00:00Z");
  await expect(view.locator("time")).not.toContainText("2026-12-25T10:00:00Z");
  await expect(view.getByText("Cooling-off period",{exact:true})).toBeVisible();
  await expect(view.getByText("Outreach tracking is disabled for this number")).toBeVisible();
  await expect(view.getByRole("region",{name:"Variable sources"}).getByRole("row",{name:"contact.pushName 0 1 0 0 0 1"})).toBeVisible();
  const messages=view.getByRole("region",{name:"Message preview by recipient"});
  await messages.getByText("+12025550101").click();
  await expect(messages.getByText("Hello\nTo opt out, reply STOP.")).toBeVisible();
  const summary=view.getByRole("region",{name:"Assignments by sending number"});
  await expect(summary.getByRole("row",{name:"sender-a en 1"})).toBeVisible();
  await expect(summary.getByRole("row")).toHaveCount(2);
  await expect(view.locator("dd")).toHaveText(["2","1"]);
  await page.screenshot({path:"screenshots/manager-planning-preview.png",fullPage:true});
  for(const width of [360,768,1280]){await page.setViewportSize({width,height:900});await page.screenshot({path:`screenshots/manager-planning-${width}.png`,fullPage:true});}
  refreshed=true;
  await page.clock.fastForward(15000);
  await expect(view.locator("time")).toHaveAttribute("datetime","2026-12-25T10:01:00Z");
  await expect(summary.getByRole("row",{name:"sender-b he 1"})).toBeVisible();
  await expect(summary.getByRole("row",{name:"sender-a en 1"})).toBeVisible();
  await expect(summary.getByRole("row")).toHaveCount(3);
  await expect(view.getByText("Cooling-off period",{exact:true})).toHaveCount(0);
  await expect(view.locator("dd")).toHaveText(["2","2"]);
  expect(methods).toEqual(["GET","GET"]);
});

test("planning view shows server-provided capacity and handles unavailable data",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  let response=0;
  const methods:string[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo/preview",r=>{
    methods.push(r.request().method());
    const values=[{instanceId:"sender-a",privateDailyCap:25,campaignDailyCap:40,campaignWarmupDailyCap:12,effectiveHourlyCap:3,hourlyUsed:2,effectiveCap:25,coldOpeningsUsed:10,remaining:15,projectedColdOpenings:4,projectedRemaining:11},{instanceId:"sender-b",privateDailyCap:null,campaignDailyCap:40,effectiveCap:40,coldOpeningsUsed:40,remaining:0,projectedColdOpenings:0,projectedRemaining:0}];
    const numbers=response===0?values:response===1?undefined:response===2?[{...values[0],remaining:-1}]:[];
    response++;
    return r.fulfill({json:{asOf:"2026-12-25T10:00:00Z",recipientCount:1,assignedCount:1,assignments:[{phone:"+12025550101",instanceId:"sender-a",language:"en"}],...(numbers===undefined?{}:{numbers})}});
  });
  await page.clock.install();
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  const view=page.getByRole("region",{name:"Planning preview"});
  const capacity=view.getByRole("region",{name:"Sending number capacity"});
  await expect(capacity.getByRole("row",{name:"sender-a 25 40 12 3 / 2 25 10 15 4 11"})).toBeVisible();
  await expect(capacity.getByRole("row",{name:"sender-b Not set 40 — — / — 40 40 0 0 0"})).toBeVisible();
  await expect(capacity.getByText("Used counts distinct new or dormant recipients across all sends in a rolling 24 hours",{exact:false})).toBeVisible();
  await page.screenshot({path:"screenshots/manager-planning-capacity.png",fullPage:true});
  for(const width of [360,768,1280]){
    await page.setViewportSize({width,height:900});
    const table=capacity.getByRole("region",{name:"Capacity table"});
    const headers=table.getByRole("columnheader");
    await expect(headers).toHaveCount(10);
    const boxes=await headers.evaluateAll(items=>items.map(item=>({left:item.getBoundingClientRect().left,right:item.getBoundingClientRect().right})));
    for(let i=1;i<boxes.length;i++)expect(boxes[i-1].right).toBeLessThanOrEqual(boxes[i].left+1);
    await table.focus(); await expect(table).toBeFocused();
    await headers.last().scrollIntoViewIfNeeded(); await expect(headers.last()).toBeVisible();
    await page.screenshot({path:`screenshots/manager-planning-capacity-${width}.png`,fullPage:true});
  }

  await page.clock.fastForward(15000);
  await expect(capacity.getByText("Capacity details are unavailable from this server.")).toBeVisible();
  await page.clock.fastForward(15000);
  await expect(capacity.getByText("Capacity details are unavailable from this server.")).toBeVisible();
  await page.clock.fastForward(15000);
  await expect(capacity.getByText("No sending numbers in this snapshot.")).toBeVisible();
  expect(methods).toEqual(["GET","GET","GET","GET"]);
});

test("planning view explains server-reported cap constraints per excluded recipient",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const methods:string[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo/preview",r=>{
    methods.push(r.request().method());
    return r.fulfill({json:{asOf:"2026-12-25T10:00:00Z",recipientCount:4,assignedCount:1,assignments:[
      {phone:"+12025550101",excluded:"sticky_sender_unavailable",capBlocks:[{instanceId:"sender-a",category:"COLD",tiers:["number","campaign"]}]},
      {phone:"+12025550102",excluded:"cooldown",capBlocks:[]},
      {phone:"+12025550103",excluded:"no_eligible_sender",capBlocks:[{instanceId:"sender-b",category:"COLD",tiers:["unexpected"]}]},
      {phone:"+12025550104",instanceId:"sender-c",language:"en",capBlocks:[]}
    ]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  const view=page.getByRole("region",{name:"Planning preview"});
  const sticky=view.getByRole("row").filter({hasText:"+12025550101"});
  await expect(sticky).toContainText("Previous sending number unavailable");
  await expect(sticky).toContainText("sender-a: Number cap, Campaign cap (New or dormant)");
  await expect(view.getByRole("row").filter({hasText:"+12025550102"})).toContainText("No cap detail reported");
  await expect(view.getByRole("row").filter({hasText:"+12025550103"})).toContainText("Cap details unavailable");
  await expect(view.getByRole("row").filter({hasText:"+12025550104"})).not.toContainText("cap");
  await page.screenshot({path:"screenshots/manager-planning-cap-blocks.png",fullPage:true});
  expect(methods).toEqual(["GET"]);
});

test("planning view shows reported sender stickiness and handles inconsistent data",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const methods:string[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo/preview",r=>{
    methods.push(r.request().method());
    return r.fulfill({json:{asOf:"2026-12-25T10:00:00Z",recipientCount:5,assignedCount:3,assignments:[
      {phone:"+12025550101",instanceId:"sender-a",language:"en",previousInstanceId:"sender-a",sticky:true,stickinessSatisfied:true},
      {phone:"+12025550102",excluded:"sticky_sender_unavailable",previousInstanceId:"sender-b",sticky:true,stickinessSatisfied:false,capBlocks:[]},
      {phone:"+12025550103",instanceId:"sender-c",language:"en",previousInstanceId:null,sticky:false,stickinessSatisfied:false},
      {phone:"+12025550104",excluded:"cooldown"},
      {phone:"+12025550105",instanceId:"sender-d",language:"en",previousInstanceId:"sender-e",sticky:true,stickinessSatisfied:true}
    ]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  const view=page.getByRole("region",{name:"Planning preview"});
  await expect(view.getByRole("row").filter({hasText:"+12025550101"})).toContainText("Previous sender: sender-a · Matched");
  const blocked=view.getByRole("row").filter({hasText:"+12025550102"});
  await expect(blocked).toContainText("Previous sending number unavailable");
  await expect(blocked).toContainText("Previous sender: sender-b · Not matched");
  await expect(view.getByRole("row").filter({hasText:"+12025550103"})).toContainText("No previous sender reported");
  await expect(view.getByRole("row").filter({hasText:"+12025550104"})).toContainText("Stickiness details unavailable");
  await expect(view.getByRole("row").filter({hasText:"+12025550105"})).toContainText("Stickiness details unavailable");
  await page.screenshot({path:"screenshots/manager-planning-stickiness.png",fullPage:true});
  expect(methods).toEqual(["GET"]);
});

test("planning view uses the server region breakdown without guessing missing regions",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const methods:string[]=[];let calls=0;
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo/preview",r=>{
    methods.push(r.request().method());calls++;
    const numbers=calls===1?[{instanceId:"sender-a",plannedRecipients:3,breakdown:[{language:"en",region:"+1",recipients:2},{language:"he",region:null,recipients:1}]},{instanceId:"sender-b",plannedRecipients:1,breakdown:[{language:"en",region:"+30",recipients:1}]}]:calls===2?[{instanceId:"sender-a",plannedRecipients:4,breakdown:[{language:"en",region:"+1",recipients:2}]}]:calls===3?[{instanceId:"sender-a"}]:[];
    return r.fulfill({json:{asOf:"2026-12-25T10:00:00Z",recipientCount:0,assignedCount:0,assignments:[],numbers}});
  });
  await page.clock.install();
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  const view=page.getByRole("region",{name:"Planning preview"});
  const breakdown=view.getByRole("region",{name:"Assignments by language and region"});
  await expect(breakdown.getByRole("row",{name:"sender-a en +1 2"})).toBeVisible();
  await expect(breakdown.getByRole("row",{name:"sender-a he Not reported 1"})).toBeVisible();
  await expect(breakdown.getByRole("row",{name:"sender-b en +30 1"})).toBeVisible();
  await page.screenshot({path:"screenshots/manager-planning-regions.png",fullPage:true});
  await page.clock.fastForward(15000);
  await expect(breakdown.getByText("Language and region breakdown is unavailable from this server.")).toBeVisible();
  await page.clock.fastForward(15000);
  await expect.poll(()=>calls).toBe(3);
  await expect(breakdown.getByText("Language and region breakdown is unavailable from this server.")).toBeVisible();
  await page.clock.fastForward(15000);
  await expect(breakdown.getByText("No assigned recipients in this breakdown.")).toBeVisible();
  expect(methods).toEqual(["GET","GET","GET","GET"]);
});

test("planning view shows server-reported blocker tiers for excluded recipients",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const methods:string[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo/preview",r=>{
    methods.push(r.request().method());
    return r.fulfill({json:{asOf:"2026-12-25T10:00:00Z",recipientCount:5,assignedCount:1,assignments:[
      {phone:"+12025550101",excluded:"no_eligible_sender",blockers:[{tier:"availability",reason:"disconnected",instanceId:"sender-a"},{tier:"campaign",reason:"mandatory_routing",dimension:"region",instanceId:"sender-b"}]},
      {phone:"+12025550102",excluded:"opted_out",blockers:[{tier:"global",reason:"opted_out"}]},
      {phone:"+12025550103",excluded:"cooldown",blockers:[]},
      {phone:"+12025550104",excluded:"no_eligible_sender",blockers:[{tier:"unexpected",reason:"unknown"}]},
      {phone:"+12025550105",instanceId:"sender-c",language:"en"}
    ]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  const view=page.getByRole("region",{name:"Planning preview"});
  const row=view.getByRole("row").filter({hasText:"+12025550101"});
  await expect(row).toContainText("Availability: Disconnected · sender-a");
  await expect(row).toContainText("Campaign: Required routing match not met (region) · sender-b");
  await expect(view.getByRole("row").filter({hasText:"+12025550102"})).toContainText("Global: Recipient opted out");
  await expect(view.getByRole("row").filter({hasText:"+12025550103"})).toContainText("No blocker detail reported");
  await expect(view.getByRole("row").filter({hasText:"+12025550104"})).toContainText("Blocker details unavailable");
  await expect(view.getByRole("row").filter({hasText:"+12025550105"})).not.toContainText("Blocker details unavailable");
  await page.screenshot({path:"screenshots/manager-planning-blockers.png",fullPage:true});
  expect(methods).toEqual(["GET"]);
});

test("planning view shows reported outreach categories without inferring capacity use",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");});
  const methods:string[]=[];
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo"}]}}));
  await page.route("**/campaigns/demo/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo/preview",r=>{
    methods.push(r.request().method());
    return r.fulfill({json:{asOf:"2026-12-25T10:00:00Z",recipientCount:6,assignedCount:5,assignments:[
      {phone:"+12025550101",instanceId:"sender-a",language:"en",outreachCategory:"NEW"},
      {phone:"+12025550102",instanceId:"sender-a",language:"en",outreachCategory:"ENGAGED"},
      {phone:"+12025550103",instanceId:"sender-b",language:"en",outreachCategory:"DORMANT"},
      {phone:"+12025550104",instanceId:"sender-b",language:"en"},
      {phone:"+12025550105",instanceId:"sender-b",language:"en",outreachCategory:"unexpected"},
      {phone:"+12025550106",excluded:"cooldown"}
    ]}});
  });
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  const view=page.getByRole("region",{name:"Planning preview"});
  await expect(view.getByRole("row").filter({hasText:"+12025550101"})).toContainText("New");
  await expect(view.getByRole("row").filter({hasText:"+12025550102"})).toContainText("Engaged");
  await expect(view.getByRole("row").filter({hasText:"+12025550103"})).toContainText("Dormant");
  await expect(view.getByRole("row").filter({hasText:"+12025550104"})).toContainText("Category unavailable");
  await expect(view.getByRole("row").filter({hasText:"+12025550105"})).toContainText("Category unavailable");
  await expect(view.getByRole("row").filter({hasText:"+12025550106"})).not.toContainText("Category unavailable");
  await expect(view.getByText("Outreach category is reported by the preview; category alone does not determine capacity use.")).toBeVisible();
  await page.screenshot({path:"screenshots/manager-planning-outreach.png",fullPage:true});
  expect(methods).toEqual(["GET"]);
});

test("planning selector and localized retry work at mobile, tablet and desktop widths",async({page})=>{
  test.setTimeout(120000);
  const focused=process.env.EVOLUTION_FOCUSED_SETTINGS==="1";
  const widths=focused?[360]:[360,768,1280];
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[]}));
  await page.route("**/campaigns/",r=>r.fulfill({json:{campaigns:[{id:"demo",name:"Demo",state:"draft"},{id:"other",name:"Other",state:"draft"}]}}));
  await page.route("**/campaigns/*/replies",r=>r.fulfill({json:{conversations:[]}}));
  await page.route("**/campaigns/demo",r=>r.fulfill({json:{id:"demo",name:"Demo",editability:{editable:true,reason:null,lockedOutcomeStatusIds:[]},templates:{en:{text:"Hello"}},variableDefaults:{},defaultDailyCap:45,cooldownDays:14,fallbackLanguage:"en",sendingWindow:{startHour:9,endHour:22}}}));
  await page.route("**/campaigns/other",r=>r.fulfill({json:{sendingWindow:{startHour:9,endHour:22}}}));
  let fail=true;
  await page.route("**/campaigns/*/preview",r=>fail?r.fulfill({status:503,json:{}}):r.fulfill({json:{asOf:"2026-12-25T10:00:00Z",recipientCount:2,assignedCount:1,assignments:[{phone:"+302101234567",instanceId:"sender-a",language:"en",outreachCategory:"NEW"},{phone:"+302101234568",excluded:"cooldown",blockers:[{tier:"number",reason:"safety_tracking_disabled",instanceId:"sender-a"}],capBlocks:[{instanceId:"sender-a",category:"NEW",tiers:["number"]}],previousInstanceId:null,sticky:false,stickinessSatisfied:false}],numbers:[{instanceId:"sender-a",privateDailyCap:50,campaignDailyCap:45,effectiveCap:45,coldOpeningsUsed:6,remaining:39,projectedColdOpenings:0,projectedRemaining:39,plannedRecipients:1,breakdown:[{language:"en",region:"+30",recipients:1}]}],variableSources:{}}}));
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/campaigns");
  const locales=[["en-US","Planning preview","Preview campaign","Retry","Sending number capacity","Campaign template draft"],["he","תצוגה מקדימה של התכנון","קמפיין לתצוגה","נסה שוב","קיבולת מספרים שולחים","טיוטת תבנית קמפיין"],["el","Προεπισκόπηση προγραμματισμού","Καμπάνια προεπισκόπησης","Δοκιμή ξανά","Χωρητικότητα αριθμών αποστολής","Πρόχειρο προτύπου καμπάνιας"]];
  for(const [lang,title,selector,retry,capacity,creation] of (focused?locales.filter(entry=>entry[0]==="el"):locales)){
    await page.evaluate(value=>localStorage.setItem("i18nextLng",value),lang); await page.reload();
    await page.getByRole("navigation",{name:lang==="he"?"תצוגות קמפיין":lang==="el"?"Προβολές καμπάνιας":"Campaign views"}).getByRole("button").nth(4).click();
    await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();
    const select=page.getByLabel(selector,{exact:true});
    await expect(page.getByRole("region",{name:title}).locator('bdi[dir="ltr"]').filter({hasText:"09:00–22:00"})).toBeVisible();
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      if(width>=768)await expect(page.getByText(lang==="he"?"כל הזכויות שמורות":lang==="el"?"Με την επιφύλαξη κάθε δικαιώματος":"All rights reserved",{exact:false})).toBeVisible();
      const box=await select.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);
      await select.selectOption("other"); await expect(select).toHaveValue("other"); await select.selectOption("demo");
      const languageMenu=page.locator("button:has(svg.lucide-languages)");
      await expect(languageMenu).toHaveAccessibleName(lang==="he"?"שפה":lang==="el"?"Γλώσσα":"Language");
      await languageMenu.click(); await expect(page.getByRole("menuitem",{name:"Ελληνικά"})).toBeVisible();
      await page.keyboard.press("Escape"); await expect(page.getByRole("menuitem",{name:"Ελληνικά"})).toBeHidden();
      await languageMenu.click(); await page.mouse.click(width-5,400); await expect(page.getByRole("menuitem",{name:"Ελληνικά"})).toBeHidden();
      if(lang==="el"){
        const signOut=page.getByRole("button",{name:"Αποσύνδεση",exact:true});
        const dialog=page.getByRole("dialog");
        await signOut.click(); await expect(dialog).toBeVisible();
        await dialog.getByRole("button",{name:"Ακύρωση"}).click(); await expect(dialog).toBeHidden();
        await signOut.click(); await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
        await signOut.click(); await dialog.getByRole("button",{name:"Κλείσιμο"}).click(); await expect(dialog).toBeHidden();
        await signOut.click(); await page.mouse.click(5,400); await expect(dialog).toBeHidden();
      }
      await page.screenshot({path:`screenshots/manager-planning-${lang}-${width}.png`,fullPage:true});
    }
    fail=false; await page.getByRole("button",{name:retry,exact:true}).click();
    await expect(page.locator("time")).toBeVisible();
    await expect(page.getByRole("heading",{name:capacity,exact:true})).toBeVisible();
    const capTable=page.getByRole("region",{name:lang==="he"?"טבלת קיבולת":lang==="el"?"Πίνακας χωρητικότητας":"Capacity table"});
    await expect(capTable.getByRole("row")).toHaveCount(2);
    await expect(page.getByRole("row").filter({hasText:"+302101234567"})).toContainText(lang==="he"?"חדש":lang==="el"?"Νέα επαφή":"New");
    const excluded=page.getByRole("row").filter({hasText:"+302101234568"});
    await expect(excluded).toContainText(lang==="he"?"מעקב הפניות":lang==="el"?"Η παρακολούθηση νέων επαφών":"Outreach tracking");
    await expect(excluded).toContainText(lang==="he"?"מכסת מספר":lang==="el"?"Όριο αριθμού":"Number cap");
    await expect(excluded).toContainText(lang==="he"?"לא דווח שולח קודם":lang==="el"?"Δεν αναφέρθηκε προηγούμενος αποστολέας":"No previous sender reported");
    for(const width of widths){await page.setViewportSize({width,height:900});await page.screenshot({path:`screenshots/manager-planning-localized-${lang}-${width}.png`,fullPage:true});}
    await page.getByRole("navigation",{name:lang==="he"?"תצוגות קמפיין":lang==="el"?"Προβολές καμπάνιας":"Campaign views"}).getByRole("button").nth(3).click();
    await expect(page.getByRole("heading",{name:creation,exact:true})).toBeVisible();
    const draft=page.getByRole("region",{name:lang==="he"?"טיוטת קמפיין":lang==="el"?"Πρόχειρο καμπάνιας":"Campaign creation draft"});
    await expect(draft.getByText(lang==="he"?"רשימת נמענים מיובאת":lang==="el"?"Εισαγόμενη λίστα παραληπτών":"Imported recipient list",{exact:true})).toBeVisible();
    await expect(draft.getByLabel(lang==="he"?"שפת הנמען":lang==="el"?"Γλώσσα παραλήπτη":"Recipient language",{exact:true})).toBeVisible();
    const buttons=draft.getByRole("group",{name:lang==="he"?"כפתורים אופציונליים (en)":lang==="el"?"Προαιρετικά κουμπιά (en)":"Optional buttons (en)"});
    await expect(buttons.getByText(lang==="he"?"ללא כפתורים: הודעת טקסט בלבד.":lang==="el"?"Χωρίς κουμπιά: μόνο κείμενο.":"No buttons: text-only message.",{exact:true})).toBeVisible();

    for(const width of widths){await page.setViewportSize({width,height:900});await page.screenshot({path:`screenshots/manager-creation-localized-${lang}-${width}.png`,fullPage:true});}
    if(lang==="el"){
      await page.getByRole("navigation",{name:lang==="he"?"תצוגות קמפיין":lang==="el"?"Προβολές καμπάνιας":"Campaign views"}).getByRole("button").nth(0).click();
      const manage=page.getByRole("region",{name:"Διαχείριση καμπανιών"});
      await manage.getByLabel("Καμπάνια",{exact:true}).selectOption("demo");
      for(const width of widths){
        await page.setViewportSize({width,height:900});
        await manage.getByRole("button",{name:"Διαγραφή πρόχειρου"}).click();
        const confirmation=manage.getByRole("group",{name:"Επιβεβαίωση διαγραφής"});
        await expect(confirmation).toBeVisible(); await confirmation.getByRole("button",{name:"Ακύρωση"}).click(); await expect(confirmation).toBeHidden();
        await manage.getByRole("button",{name:"Επεξεργασία πρόχειρου"}).click();
        await expect(manage.getByLabel("Όνομα καμπάνιας")).toHaveValue("Demo");
        await manage.getByRole("button",{name:"Ακύρωση επεξεργασίας"}).click();
      }
    }
    fail=true;
  }
  for(const [name,code] of [["עברית","he"],["Ελληνικά","el"]]){
    await page.locator("button:has(svg.lucide-languages)").click();
    await page.getByRole("menuitem",{name,exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>localStorage.getItem("i18nextLng"))).toBe(code);
  }
});

test("shared login copy is localized at mobile, tablet and desktop widths",async({page})=>{
  test.setTimeout(60000);
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/login");
  for(const [lang,server,button] of [["en-US","Server URL","Login"],["he","כתובת השרת","התחברות"],["el","URL διακομιστή","Σύνδεση"]]){
    await page.evaluate(value=>localStorage.setItem("i18nextLng",value),lang); await page.reload();
    await expect(page.getByText(server,{exact:false})).toBeVisible();
    await expect(page.getByPlaceholder(lang==="he"?"מפתח API כללי":lang==="el"?"Καθολικό κλειδί API":"API Key Global")).toBeVisible();
    await expect(page.getByRole("link",{name:lang==="he"?"תיעוד":lang==="el"?"Τεκμηρίωση":"Documentation",exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:button,exact:true})).toBeVisible();
    for(const width of [360,768,1280]){
      await page.setViewportSize({width,height:900});
      const box=await page.getByRole("button",{name:button,exact:true}).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);
      await page.screenshot({path:`screenshots/manager-login-${lang}-${width}.png`,fullPage:true});
    }
  }
});

test("localized resources preserve keys, placeholders and routing literals",()=>{
  const read=(name:string)=>JSON.parse(readFileSync(`src/translate/languages/${name}.json`,"utf8")) as Record<string,unknown>;
  const flatten=(obj:Record<string,unknown>,prefix="",out:Record<string,string>={})=>{
    for(const [key,value] of Object.entries(obj)){
      const path=prefix?prefix+"."+key:key;
      if(value&&typeof value==="object"&&!Array.isArray(value))flatten(value as Record<string,unknown>,path,out);
      else if(typeof value==="string")out[path]=value;
    }
    return out;
  };
  const en=flatten(read("en-US"));
  const areas=new Set(["common","sendMessage","qrCode","table","sessions","webhook","websocket","rabbitmq","sqs","license","testInteractive","chatwoot","dify","evoai","evolutionBot","flowise","n8n","openai","typebot"]);
  const keys=Object.keys(en).filter(key=>areas.has(key.split(".")[0]));
  for(const language of ["he","el"]){
    const translated=flatten(read(language));
    for(const key of keys){
      expect(translated[key],language+" "+key).toBeTruthy();
      const tokens=(value:string)=>[...(value.match(/{{[^}]+}}/g)??[])].sort();
      expect(tokens(translated[key]),language+" "+key).toEqual(tokens(en[key]));
      for(const literal of ["/webhook/","5511999999999","#FINISH","1234567890@s.whatsapp.net"])if(en[key].includes(literal))expect(translated[key]).toContain(literal);
    }
    for(const key of keys.filter(k=>/^(dify|evoai|evolutionBot|flowise|n8n|openai|typebot)\.form\.examples\./.test(k)))expect(translated[key],language+" "+key).toBe(en[key]);
    expect(Object.keys(translated).filter(k=>k.startsWith("sessions.filters.timeOptions.")).sort())
      .toEqual(Object.keys(en).filter(k=>k.startsWith("sessions.filters.timeOptions.")).sort());
  }
});

test("synthetic Dify creation dialog localizes and exits across viewports",async({page})=>{
  test.setTimeout(120000);
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.stack ?? error.message));
  page.on("console", message => { if (message.type() === "error") pageErrors.push(message.text()); });
  page.on("requestfailed", request => pageErrors.push(`${request.url()}: ${request.failure()?.errorText}`));
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");});
  await page.route("**/instance/fetchInstances*",r=>new URL(r.request().url()).pathname === "/instance/fetchInstances" ? r.fulfill({json:[{id:"fixture",name:"fixture",token:"test-only",connectionStatus:"open"}]}) : r.continue());
  await page.route("**/dify/**",r=>new URL(r.request().url()).pathname.startsWith("/dify/")?r.fulfill({json:[]}):r.continue());
  await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto("/manager/instance/fixture/dify");
  for(const [lang,title,close] of [["en-US","New Dify","Close"],["he","Dify חדש","סגירה"],["el","Νέο Dify","Κλείσιμο"]]){
    await page.evaluate(value=>localStorage.setItem("i18nextLng",value),lang); await page.reload();
    await page.screenshot({path:`screenshots/manager-dify-debug-${lang}.png`,fullPage:true});
    expect(page.url()).toContain("/manager/instance/fixture/dify");
    const trigger=page.getByRole("button",{name:"Dify",exact:true});
    try { await expect(trigger).toBeVisible(); } catch (error) {
      throw new Error(`Dify failed to render: ${pageErrors.join("\n")}\nBody: ${await page.locator("body").innerText()}`, { cause: error });
    }
    for(const width of [360,768,1280]){
      await page.setViewportSize({width,height:900}); await trigger.click();
      const dialog=page.getByRole("dialog"); await expect(dialog.getByRole("heading",{name:title})).toBeVisible();
      await page.screenshot({path:`screenshots/manager-dify-${lang}-${width}.png`,fullPage:true});
      await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
      await trigger.click(); await dialog.getByRole("button",{name:close,exact:true}).click(); await expect(dialog).toBeHidden();
      await trigger.click(); await page.mouse.click(2,20); await expect(dialog).toBeHidden();
    }
  }
});

test("remaining integration dialogs localize and exit at responsive widths",async({page})=>{
  test.setTimeout(180000);
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");});
  await page.route("**/instance/fetchInstances*",r=>new URL(r.request().url()).pathname === "/instance/fetchInstances" ? r.fulfill({json:[{id:"fixture",name:"fixture",token:"test-only",connectionStatus:"open"}]}) : r.continue());
  for(const area of ["flowise","n8n","openai","typebot"]) await page.route(`**/${area}/**`,r=>new URL(r.request().url()).pathname.startsWith(`/${area}/`)?r.fulfill({json:[]}):r.continue());
  const cases=[
    {area:"flowise",button:"Flowise",titles:["Flowise חדש","Νέο Flowise"]},
    {area:"n8n",button:"n8n",titles:["בוט n8n חדש","Νέο chatbot n8n"]},
    {area:"openai",button:"OpenAI",titles:["OpenAI חדש","Νέο OpenAI"]},
    {area:"typebot",button:"Typebot",titles:["Typebot חדש","Νέο Typebot"]},
  ];
  for(const {area,button,titles} of cases){
    await page.route("**/campaigns/*/replies/initialize-outcomes", r => { expect(r.request().method()).toBe("POST"); return r.fulfill({status:204}); });
  await page.goto(`/manager/instance/fixture/${area}`);
    for(const [index,lang] of ["he","el"].entries()){
      await page.evaluate(value=>localStorage.setItem("i18nextLng",value),lang); await page.reload();
      const trigger=page.getByRole("button",{name:button,exact:true}); await expect(trigger).toBeVisible();
      for(const width of [360,768,1280]){
        await page.setViewportSize({width,height:900}); await trigger.click();
        const dialog=page.getByRole("dialog"); await expect(dialog.getByRole("heading",{name:titles[index]})).toBeVisible();
        const box=await dialog.boundingBox(); expect(box).not.toBeNull(); expect(box!.y).toBeGreaterThanOrEqual(0); expect(box!.y+box!.height).toBeLessThanOrEqual(900);
        await page.screenshot({path:`screenshots/manager-${area}-${lang}-${width}.png`,fullPage:true});
        await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
        await trigger.click(); await dialog.getByRole("button",{name:index===0?"סגירה":"Κλείσιμο",exact:true}).click(); await expect(dialog).toBeHidden();
        await trigger.click(); await page.mouse.click(2,20); await expect(dialog).toBeHidden();
      }
    }
  }
});
