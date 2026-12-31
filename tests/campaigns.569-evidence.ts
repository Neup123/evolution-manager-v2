import { expect,test,type Locator,type Page } from "@playwright/test";
import { mkdir,writeFile } from "node:fs/promises";
import { join } from "node:path";

// Current-round visual evidence only. Exact application UI, entirely synthetic API.
// The two requested number names are fixture labels, not live settings. No send,
// save, release, approval or other mutation; the loopback route guard fails on any.
const evidenceDir="screenshots/evolution-569";
const campaignId="synthetic-569";
const phone="+12025550154";
const sentAt="2026-12-29T10:00:00Z";
const mebi="synthetic-mebi";
const chabad="synthetic-chabad";
const instances=[{id:mebi,name:"mebi_phone"},{id:chabad,name:"chabad-info"}];
const campaign={id:campaignId,name:"Synthetic 5.6.9 campaign",state:"running"};
const definition={...campaign,defaultDailyCap:10,cooldownDays:14,templates:{en:{text:"Synthetic campaign message"}},variableDefaults:{},fallbackLanguage:"en",audience:{sources:["imported"],combine:"OR"},participatingInstances:"all",routingRules:[],optOutKeywords:{en:["STOP"]},optOutPausePercent:2,editability:{editable:false,reason:"sealed-after-start",lockedOutcomeStatusIds:[]}};
const inbound={id:"synthetic-in",direction:"inbound",text:"Synthetic incoming question (no live contact)",createdAt:"2026-12-29T10:05:00Z"};
const thread={campaignId,phone,instanceId:mebi,name:"Synthetic recipient (not live)",language:"en",sentAt,replied:true,replyEvidence:"attributed",optedOut:false,outcomeStatusId:null,outcomeStatusName:null,outcomeLabelPending:false,replies:[inbound]};
const globalProtection={numbers:[
  {instanceId:mebi,name:"mebi_phone",decision:"paused",reason:"threshold_crossed",numberThreshold:5,numberThresholdSource:"default",threshold:5,thresholdSource:"default",pause:{generation:"synthetic-pause",pausedAt:sentAt,threshold:25,numerator:1,denominator:4}},
  {instanceId:chabad,name:"chabad-info",decision:"allowed",reason:"below_threshold",numberThreshold:8,numberThresholdSource:"number",threshold:8,thresholdSource:"number",numerator:1,denominator:100},
]};
const scopedProtection={campaignId,numbers:globalProtection.numbers.map(number=>({...number,threshold:2,thresholdSource:"campaign"}))};
const labels={
  en:{language:"en-US",dir:"ltr",views:"Campaign views",manage:"Manage campaigns",campaignSelect:"Campaign",selectedScope:"Selected campaign:",campaignSource:"Source: Campaign (stricter)",numberThreshold:"Number threshold",safety:"Safety review",openSafety:"Review number holds and follow-ups",effective:"Effective opt-out threshold",defaultSource:"Source: Default",numberSource:"Source: Number policy",historical:"Threshold when paused",automatic:"Automated campaign sending",allowed:"Allowed",paused:"Paused",newTemplate:"New template",policy:"Configure campaign number policy",templateThreshold:"Pause number at opt-out percentage",templateHelp:"Leave blank to use the 5% default. A campaign may only lower this threshold.",cancel:"Cancel",create:"Create campaign",creation:"Campaign creation draft",campaignThreshold:"Opt-out pause threshold (%)",campaignHelp:"Leave blank to inherit the number threshold (5% when the number has no explicit threshold). A campaign can only make it stricter; it cannot raise the number threshold.",replies:"Replies",board:"Campaign conversations",detail:"Selected conversation",composer:"Reply composer",write:"Write a reply",send:"Send from mebi_phone",replyHelp:"A pause on automated campaign sending does not, by itself, block an authorized campaign reply. The server still checks the recipient and number's safety limits.",draft:"Synthetic draft for screenshot only — do not send."},
  he:{language:"he",dir:"rtl",views:"תצוגות קמפיין",manage:"ניהול קמפיינים",campaignSelect:"קמפיין",selectedScope:"הקמפיין שנבחר:",campaignSource:"מקור: קמפיין (מחמיר יותר)",numberThreshold:"סף המספר",safety:"בדיקת בטיחות",openSafety:"בדיקת השהיות מספרים והודעות המשך",effective:"סף ההסרה בפועל",defaultSource:"מקור: ברירת מחדל",numberSource:"מקור: מדיניות המספר",historical:"הסף בזמן ההשהיה",automatic:"שליחת קמפיינים אוטומטית",allowed:"מותרת",paused:"מושהית",newTemplate:"תבנית חדשה",policy:"הגדרת מדיניות קמפיין למספר",templateThreshold:"השהיית המספר באחוז הסרות",templateHelp:"השאירו ריק לשימוש בברירת המחדל (5%). קמפיין יכול רק להחמיר את הסף.",cancel:"ביטול",create:"יצירת קמפיין",creation:"טיוטת קמפיין",campaignThreshold:"סף השהיה בעקבות הסרות (%)",campaignHelp:"השאירו ריק כדי לרשת את סף המספר (5% כשלא הוגדר סף למספר). קמפיין יכול רק להחמיר את הסף; לא להעלות את סף המספר.",replies:"תשובות",board:"שיחות קמפיין",detail:"השיחה שנבחרה",composer:"כתיבת תשובה",write:"כתיבת תשובה",send:"שליחה מ־ mebi_phone",replyHelp:"השהיה של שליחת קמפיינים אוטומטית אינה כשלעצמה חוסמת תשובת קמפיין מורשית. השרת עדיין בודק את הנמען ואת מגבלות הבטיחות של המספר.",draft:"טיוטה סינתטית לצילום מסך בלבד — לא לשלוח."},
} as const;
const devices=[{name:"desktop",width:1280,height:900},{name:"mobile",width:390,height:850}] as const;
type Frame={file:string;screen:string;locale:"en"|"he";device:"desktop"|"mobile";viewport:{width:number;height:number};deviceScaleFactor:2;pixels:{width:number;height:number}};

async function inViewport(target:Locator) {
  return target.evaluate(el=>{
    const r=el.getBoundingClientRect();
    if(!(r.width>0&&r.height>0&&r.top>=-1&&r.left>=-1&&r.bottom<=window.innerHeight+1&&r.right<=window.innerWidth+1))return false;
    return new Promise<boolean>(resolve=>{
      const observer=new IntersectionObserver(([entry])=>{observer.disconnect();resolve(entry.intersectionRatio>=0.98);});
      observer.observe(el);
    });
  });
}
async function fit(page:Page,targets:Locator[]) {
  for(const target of targets)await expect(target).toBeVisible();
  for(const target of targets) {
    await target.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest"}));
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())));
    if((await Promise.all(targets.map(inViewport))).every(Boolean))return true;
  }
  await targets[0].evaluate(el=>el.scrollIntoView({block:"start",inline:"nearest"}));
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())));
  return (await Promise.all(targets.map(inViewport))).every(Boolean);
}

test("Evolution 5.6.9 evidence: read-only synthetic desktop/mobile",async({browser,baseURL})=>{
  test.setTimeout(180000);
  const base=baseURL??"http://127.0.0.1:4173";
  const parsed=new URL(base);
  expect(["127.0.0.1","localhost","[::1]"]).toContain(parsed.hostname);
  const origin=parsed.origin;
  const frames:Frame[]=[];
  const blockedWrites:string[]=[];
  let blockedExternal=0;
  await mkdir(evidenceDir,{recursive:true});
  for(const locale of ["en","he"] as const)for(const device of devices) {
    const t=labels[locale];
    const viewport={width:device.width,height:device.height};
    const context=await browser.newContext({baseURL:base,viewport,deviceScaleFactor:2,serviceWorkers:"block"});
    try {
      await context.addInitScript(language=>{
        for(const [key,value] of Object.entries({apiUrl:location.origin,token:"synthetic-screenshot-only",version:"2.4.0",provider:"api",i18nextLng:language}))localStorage.setItem(key,value);
      },t.language);
      await context.route("**/*",async route=>{
        const request=route.request(),url=new URL(request.url()),p=url.pathname,method=request.method();
        if(url.origin!==origin) { blockedExternal++;return route.abort(); }
        const json=(data:unknown,status=200)=>route.fulfill({status,json:data});
        // No POST, PATCH, PUT or DELETE can reach even the loopback origin.
        if(method!=="GET"&&method!=="HEAD"){blockedWrites.push(method+" "+p);return json({},409);}
        if(p==="/instance/fetchInstances")return json(instances);
        if(p==="/campaigns/")return json({campaigns:[campaign]});
        if(p==="/campaigns/operator/sender-protection")return json(url.searchParams.get("campaignId")===campaignId?scopedProtection:globalProtection);
        if(p==="/campaigns/operator/follow-ups")return json([]);
        if(p==="/campaigns/variable-fields")return json({fields:[]});
        if(p==="/campaigns/opt-out-line-defaults")return json({en:{text:"To opt out, reply STOP.",keyword:"STOP"},he:{text:"להסרה, השיבו הסר.",keyword:"הסר"}});
        if(p==="/campaigns/"+campaignId)return json(definition);
        if(p==="/campaigns/"+campaignId+"/replies")return json({conversations:[thread]});
        if(p==="/campaigns/"+campaignId+"/senders")return json({senders:instances.map(instance=>({...instance,enrolled:true,selected:true,ready:true}))});
        if(p.endsWith("/history")&&p.startsWith("/campaigns/"+campaignId+"/")){
          return json({messages:[{id:"synthetic-campaign-send",sentAt,fromMe:true,messageType:"conversation",deletedAt:null,projection:{text:"Synthetic campaign message"},campaignStart:true},{id:inbound.id,sentAt:inbound.createdAt,fromMe:false,messageType:"conversation",deletedAt:null,projection:{text:inbound.text},campaignStart:false}],nextCursor:null});
        }
        if(p.startsWith("/campaigns/"+campaignId+"/")&&p.endsWith("/outcome-statuses"))return json([]);
        if(p.startsWith("/campaigns/"+campaignId+"/")&&p.endsWith("/outcome"))return json({current:null,effectiveCurrent:null,history:[],outcomeLabelPending:false});
        if(p.startsWith("/campaigns/"+campaignId+"/")&&p.endsWith("/reply-variables"))return json({values:{},imported:{},timezoneKnown:true});
        if(p==="/settings-template/list")return json([]);
        if(p.startsWith("/settings-template/")||p.startsWith("/campaigns/")||p.startsWith("/instance/")||p.startsWith("/chat/")||p.startsWith("/message/")||p.startsWith("/baileys/"))return json({},404);
        // Only same-origin document/static UI resources may reach the local Vite origin.
        if(["document","script","stylesheet","image","font","media"].includes(request.resourceType()))return route.continue();
        return json({},404);
      });
      const page=await context.newPage();
      page.setDefaultTimeout(10000);
      const capture=async (screen:string,targets:Locator[])=>{
        expect(await fit(page,targets),"All focal controls must be fully in the original viewport: "+screen).toBe(true);
        const file="synthetic-569-"+screen+"-"+locale+"-"+device.name+".png";
        const png=await page.screenshot({path:join(evidenceDir,file),fullPage:false,scale:"device",animations:"disabled"});
        const pixels={width:png.readUInt32BE(16),height:png.readUInt32BE(20)};
        expect(pixels).toEqual({width:device.width*2,height:device.height*2});
        expect(Math.max(pixels.width,pixels.height)).toBeGreaterThanOrEqual(1600);
        frames.push({file,screen,locale,device:device.name,viewport,deviceScaleFactor:2,pixels});
      };
      const captureTogether=async (screen:string,targets:Locator[])=>{
        if(await fit(page,targets))await capture(screen,targets);
        else for(const [index,target] of targets.entries())await capture(screen+"-part-"+(index+1),[target]);
      };
      const navigate=async (path:string)=>{await page.goto(path);};
      const nav=()=>page.getByRole("navigation",{name:t.views,exact:true});
      await navigate("/manager/campaigns");
      await expect(page.locator("section[dir]").first()).toHaveAttribute("dir",t.dir);
      await nav().getByRole("button",{name:t.manage,exact:true}).click();
      const safety=page.getByRole("region",{name:t.safety,exact:true});
      await safety.getByRole("button",{name:t.openSafety,exact:true}).click();
      const card=(name:string)=>safety.locator("article[data-sender-protection-card]").filter({has:page.getByText(name,{exact:true})});
      const defaultCard=card("mebi_phone"), explicitCard=card("chabad-info");
      const effective=(item:Locator)=>item.locator("[data-effective-optout-threshold]");
      const historical=(item:Locator)=>item.locator("[data-historical-optout-threshold]");
      const baseline=(item:Locator)=>item.locator("[data-number-optout-threshold]");
      await expect(effective(defaultCard)).toContainText(t.effective);
      await expect(effective(defaultCard)).toContainText(/5\s*%/);
      await expect(effective(defaultCard)).toContainText(t.defaultSource);
      await expect(historical(defaultCard)).toContainText(t.historical);
      await expect(historical(defaultCard)).toContainText(/25\s*%/);
      await expect(defaultCard).toContainText(t.automatic);
      await expect(defaultCard).toContainText(t.paused);
      await expect(effective(explicitCard)).toContainText(t.effective);
      await expect(effective(explicitCard)).toContainText(/8\s*%/);
      await expect(effective(explicitCard)).toContainText(t.numberSource);
      await expect(explicitCard).toContainText(t.automatic);
      await expect(explicitCard).toContainText(t.allowed);
      await captureTogether("sender-protection",[defaultCard,explicitCard]);
      await page.getByRole("region",{name:t.manage,exact:true}).getByLabel(t.campaignSelect,{exact:true}).selectOption(campaignId);
      await safety.getByRole("button",{name:t.openSafety,exact:true}).click();
      await expect(safety).toContainText(t.selectedScope);
      await expect(safety).toContainText(campaign.name);
      await expect(effective(defaultCard)).toContainText(t.campaignSource);
      await expect(effective(defaultCard)).toContainText(/2\s*%/);
      await expect(baseline(defaultCard)).toContainText(t.numberThreshold);
      await expect(baseline(defaultCard)).toContainText(/5\s*%/);
      await expect(historical(defaultCard)).toContainText(t.historical);
      await expect(historical(defaultCard)).toContainText(/25\s*%/);
      await expect(effective(explicitCard)).toContainText(t.campaignSource);
      await expect(effective(explicitCard)).toContainText(/2\s*%/);
      await expect(baseline(explicitCard)).toContainText(t.numberThreshold);
      await expect(baseline(explicitCard)).toContainText(/8\s*%/);
      const scopeCaption=safety.locator("[data-sender-protection-scope]");
      if(await fit(page,[scopeCaption,defaultCard,explicitCard]))await capture("sender-protection-campaign-tightening",[scopeCaption,defaultCard,explicitCard]);
      else {
        await captureTogether("sender-protection-campaign-tightening-default",[scopeCaption,defaultCard]);
        await capture("sender-protection-campaign-tightening-number",[explicitCard]);
      }

      await navigate("/manager/settings-templates");
      await page.getByRole("button",{name:t.newTemplate,exact:true}).click();
      const dialog=page.getByRole("dialog",{name:t.newTemplate,exact:true});
      await expect(dialog).toHaveAttribute("dir",t.dir);
      await dialog.getByRole("switch",{name:t.policy,exact:true}).click();
      const templateField=dialog.getByLabel(t.templateThreshold,{exact:true});
      await expect(templateField).toHaveValue("");
      const templateHelp=dialog.locator("[data-optout-threshold-help]");
      await expect(templateHelp).toContainText(t.templateHelp);
      await captureTogether("number-template-blank-threshold",[templateField,templateHelp]);
      await dialog.getByRole("button",{name:t.cancel,exact:true}).click();
      await expect(dialog).toBeHidden();

      await navigate("/manager/campaigns");
      await nav().getByRole("button",{name:t.create,exact:true}).click();
      const creation=page.getByRole("region",{name:t.creation,exact:true});
      const campaignField=creation.getByLabel(t.campaignThreshold,{exact:true});
      await expect(campaignField).toHaveValue("");
      const campaignHelp=creation.locator("[data-optout-threshold-help]");
      await expect(campaignHelp).toContainText(t.campaignHelp);
      await captureTogether("campaign-blank-threshold",[campaignField,campaignHelp]);

      await nav().getByRole("button",{name:t.replies,exact:true}).click();
      await page.getByRole("complementary",{name:t.board}).getByRole("button",{name:/12025550154/}).click();
      const composerGroup=page.getByRole("article",{name:t.detail}).getByRole("group",{name:t.composer,exact:true});
      const reply=composerGroup.getByRole("textbox",{name:t.write});
      const send=composerGroup.getByRole("button",{name:t.send,exact:true});
      await reply.fill(t.draft); // No click on Send, no Enter, no transport.
      await expect(reply).toHaveValue(t.draft);
      await expect(send).toBeEnabled(); // Automated pause alone is not a local manual-reply veto.
      await expect(composerGroup).toContainText(t.replyHelp);
      await capture("reply-composer-not-sent",[composerGroup]);
      await expect(reply).toHaveValue(t.draft);
      expect(blockedWrites).toEqual([]);
    } finally { await context.close(); }
  }
  expect(frames.length).toBeGreaterThanOrEqual(20);
  expect(blockedWrites).toEqual([]);
  await writeFile(join(evidenceDir,"manifest.json"),JSON.stringify({
    purpose:"5.6.9 current-round synthetic UI visual evidence; no live settings or delivery represented",
    fixture:{numbers:[{name:"mebi_phone",effectiveThreshold:5,source:"default",historicPauseThreshold:25},{name:"chabad-info",effectiveThreshold:8,source:"number"}],selectedCampaign:{name:campaign.name,explicitThreshold:2,source:"campaign"},templateThreshold:"",campaignThreshold:"",reply:"typed draft only, no send"},
    nonReadRequests:blockedWrites.length,externalOriginRequestsBlocked:blockedExternal,
    frames
  },null,2)+"\n");
});
