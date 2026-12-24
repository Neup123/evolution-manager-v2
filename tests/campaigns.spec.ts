import {test,expect} from "@playwright/test";

test("manager campaigns route loads authenticated replies and historical context",async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");document.documentElement.dir="rtl";});
  await page.route("**/instance/fetchInstances",r=>r.fulfill({json:[{id:"sender-id",name:"Number A"}]}));
  await page.route("**/campaigns/demo/**",async r=>{
    if(r.request().url().endsWith("/replies")){
      if(r.request().method()==="POST"){expect(r.request().postDataJSON()).toEqual({phone:"+972501234567",instanceId:"sender-id",text:"Answer"});await r.fulfill({status:201,json:{}});return;}
      await r.fulfill({json:{conversations:[{campaignId:"demo",phone:"+972501234567",instanceId:"sender-id",language:"he",optedOut:false,campaignMessageId:"campaign",replies:[{id:"reply",direction:"inbound",text:"שלום",createdAt:"2026-12-23T12:05:00Z"}]}]}});return;
    }
    await r.fulfill({status:404,json:{message:"Not available"}});
  });
  await page.route("**/chat/findMessages/**",r=>r.fulfill({json:{messages:{records:[{key:{id:"campaign",remoteJid:"972501234567@s.whatsapp.net",fromMe:true},messageTimestamp:1798027200,message:{conversation:"Campaign message"}},{key:{id:"old",remoteJid:"972501234567@s.whatsapp.net",fromMe:false},messageTimestamp:1797940800,message:{conversation:"Earlier message"}}]}}}));
  await page.goto("/manager/campaigns");
  await page.getByLabel("Campaign IDs").fill("demo");
  await page.getByRole("button",{name:"Load campaigns"}).click();
  await page.getByRole("button",{name:/972501234567/}).click();
  const log=page.getByRole("log");
  await expect(log).toContainText("Earlier message");
  await expect(log).toContainText("Campaign started");
  await expect(log).toContainText("שלום");
  await expect(page.getByText("Unavailable until the campaign results API is supported.")).toBeVisible();
  await page.screenshot({path:"screenshots/manager-rtl-history.png",fullPage:true});
  await page.getByRole("textbox",{name:"Write a reply"}).fill("Answer");
  const sent=page.waitForRequest(r=>r.method()==="POST"&&r.url().endsWith("/replies"));
  await page.getByRole("textbox",{name:"Write a reply"}).press("Enter");
  await sent;
  await page.getByRole("button",{name:"Statistics",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("Unavailable");
  await page.screenshot({path:"screenshots/manager-statistics-unavailable.png",fullPage:true});
});
