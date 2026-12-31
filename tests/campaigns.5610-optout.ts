import { expect,test,type Locator,type Page } from "@playwright/test";
import { mkdir,writeFile } from "node:fs/promises";
import { join } from "node:path";

// Current-round, read-only browser evidence. Exact application UI with wholly
// synthetic names/records, no live contact, credentials, send, hold mutation,
// approval or deployment. Reuses the 5.6.9 loopback fixture/capture pattern.
const directory="screenshots/evolution-5610";
const campaignId="synthetic-5610";
const campaign={id:campaignId,name:"Synthetic 5.6.10 campaign",state:"running"};
const stamp="2026-12-29T10:00:00Z";
const mebi="synthetic-mebi",chabad="synthetic-chabad",residual="synthetic-residual";
const names={mebi:"mebi_phone (synthetic)",chabad:"chabad-info (synthetic)",residual:"Unresolved identity (synthetic)"};
const instances=[{id:mebi,name:names.mebi},{id:chabad,name:names.chabad},{id:residual,name:names.residual}];
const definition={...campaign,defaultDailyCap:10,cooldownDays:14,templates:{en:{text:"Synthetic campaign message"}},variableDefaults:{},fallbackLanguage:"en",audience:{sources:["imported"],combine:"OR"},participatingInstances:"all",routingRules:[],optOutKeywords:{en:["STOP"]},editability:{editable:false,reason:"sealed-after-start",lockedOutcomeStatusIds:[]}};
const tag=(recipientCount:number)=>({id:"campaign-opt-out",type:"internal",recipientCount});
const policy={numberThreshold:5,numberThresholdSource:"default",threshold:5,thresholdSource:"default"};
const evidence={optOutEvidenceCount:0,unmatchedSuppressions:0,unattributedObservations:0,unresolvedIdentityObservations:0};
const history={generation:"synthetic-history",observedAt:stamp,active:false};
const identityHold={generation:"synthetic-unresolved",observedAt:stamp,active:true};
const allowed=[
  {instanceId:mebi,name:names.mebi,decision:"allowed",reason:"insufficient_evidence",...policy,...evidence,optOutEvidenceCount:3,
    advisoryReasons:["insufficient_evidence"],optOutTag:tag(2)},
  {instanceId:chabad,name:names.chabad,decision:"allowed",reason:"unmatched_suppression",...policy,...evidence,optOutEvidenceCount:1,
    unmatchedSuppressions:2,advisoryReasons:["unmatched_suppression","insufficient_evidence"],optOutTag:tag(1)},
];
const historyRows=allowed.map(n=>({...n,reason:"unattributed_opt_out",advisoryReasons:["unattributed_opt_out"],unattributedObservations:1,
  globalHold:history,...(n.instanceId===mebi?{hold:history}:{})}));
const measured=[
  {instanceId:mebi,name:names.mebi,decision:"paused",reason:"threshold_crossed",...policy,...evidence,optOutEvidenceCount:1,
    unmatchedSuppressions:1,advisoryReasons:["unmatched_suppression"],numerator:1,denominator:20,optOutTag:tag(1)},
  {instanceId:chabad,name:names.chabad,decision:"paused",reason:"threshold_crossed",...policy,...evidence,optOutEvidenceCount:1,
    unattributedObservations:1,unresolvedIdentityObservations:1,hold:identityHold,
    pause:{generation:"synthetic-durable-pause",pausedAt:stamp,threshold:5,numerator:1,denominator:20},optOutTag:tag(1)},
  {instanceId:residual,name:names.residual,decision:"hold",reason:"unattributed_identity_unresolved",...policy,...evidence,
    unattributedObservations:1,unresolvedIdentityObservations:1,hold:identityHold,optOutTag:tag(0)},
];
const globalResidual=measured.map(({pause,numerator,denominator,...number})=>({...number,decision:"hold",reason:"unattributed_identity_unresolved",globalHold:identityHold}));
const contacts=[
  {phone:"+12025550154",name:"Synthetic attributed opt-out",instanceId:mebi,optedOut:true,optOutTagApplied:true},
  {phone:"+12025550155",name:"Synthetic global suppression only",instanceId:chabad,optedOut:true,optOutTagApplied:false},
  {phone:"+12025550156",name:"Synthetic legacy suppression",instanceId:chabad,optedOut:true},
].map((row,index)=>({...row,campaignId,language:"en",sentAt:stamp,replied:true,replyEvidence:"attributed",outcomeStatusId:null,outcomeStatusName:null,outcomeLabelPending:false,
  replies:[{id:"synthetic-in-"+index,direction:"inbound",text:"Synthetic opt-out message (not live)",createdAt:"2026-12-29T10:05:00Z"}]}));
type Mode="allowed"|"history"|"measured"|"global-residual";
const labels={
  en:{language:"en-US",dir:"ltr",views:"Campaign views",manage:"Manage campaigns",campaign:"Campaign",state:"Campaign state: Running",safety:"Safety review",open:"Review number holds and follow-ups",refresh:"Refresh thresholds",allowed:"Automated campaign sending: Allowed",paused:"Automated campaign sending: Paused",pauseRequired:"Automated campaign sending: Pause required",held:"Automated campaign sending: On hold",insufficient:"Insufficient receipt or identity evidence",unmatched:"Suppression without sender evidence",residual:"Unresolved opt-out identity evidence",advisory:"Evidence advisory — not a pause",separate:"Separate evidence advisory",rateUnavailable:"A reliable opt-out rate cannot currently be calculated.",tag:"Campaign opt-out tag (internal)",tagged:"Tagged recipients:",attributedCount:"Attributed opt-out evidence records:",unmatchedCount:"Matched suppressions missing attributed opt-out evidence:",unattributedCount:"Unattributed observations pending review:",unresolvedCount:"Observations with unresolved recipient identity:",noHolds:"No number holds.",globalHistory:"Stored unattributed opt-out evidence (not a current hold)",globalActive:"Unresolved opt-out identity: number-wide hold",senderHistory:"Stored sender evidence (not a current hold)",reviewPause:"Review release pause",reviewHold:"Review release hold",reviewGlobal:"Review release",replies:"Replies",board:"Campaign conversations",detail:"Selected conversation",recipientSuppression:"Opted out",notAttributed:"Internal tag not attributed to this sender",tagUnavailable:"Internal tag status unavailable",disabled:"Opted out · Replies disabled"},
  he:{language:"he",dir:"rtl",views:"תצוגות קמפיין",manage:"ניהול קמפיינים",campaign:"קמפיין",state:"מצב הקמפיין: פעיל",safety:"בדיקת בטיחות",open:"בדיקת השהיות מספרים והודעות המשך",refresh:"רענון הספים",allowed:"שליחת קמפיינים אוטומטית: מותרת",paused:"שליחת קמפיינים אוטומטית: מושהית",pauseRequired:"שליחת קמפיינים אוטומטית: נדרשת השהיה",held:"שליחת קמפיינים אוטומטית: בהשהיה",insufficient:"חסרות ראיות מסירה או זהות",unmatched:"הסרה ללא ראיות למספר",residual:"טרם אומתה זהות בראיות ההסרה",advisory:"אזהרת ראיות — לא השהיה",separate:"אזהרת ראיות נפרדת",rateUnavailable:"לא ניתן לחשב כעת שיעור הסרות מהימן.",tag:"תג הסרה מקמפיין (פנימי)",tagged:"נמענים מתויגים:",attributedCount:"רשומות ראיות הסרה משויכות:",unmatchedCount:"רשומות הסרה תואמות ללא ראיית הסרה משויכת:",unattributedCount:"אירועים לא משויכים הממתינים לבדיקה:",unresolvedCount:"אירועים עם זהות נמען שטרם אומתה:",noHolds:"אין השהיות מספרים.",globalHistory:"ראיות הסרה ללא שיוך שנשמרו (לא עיכוב פעיל)",globalActive:"זהות לא מאומתת בבקשת הסרה: עיכוב מספרים",senderHistory:"ראיות מספר שמורות (לא עיכוב פעיל)",reviewPause:"בדיקת שחרור השהיה",reviewHold:"בדיקת שחרור עיכוב",reviewGlobal:"בדיקת שחרור",replies:"תשובות",board:"שיחות קמפיין",detail:"השיחה שנבחרה",recipientSuppression:"הוסר מרשימת התפוצה",notAttributed:"תג פנימי לא משויך למספר שולח זה",tagUnavailable:"מצב התג הפנימי אינו זמין",disabled:"הוסר · התשובות מושבתות"},
  el:{language:"el",dir:"ltr",views:"Προβολές καμπάνιας",manage:"Διαχείριση καμπανιών",campaign:"Καμπάνια",state:"Κατάσταση καμπάνιας: Σε εξέλιξη",safety:"Έλεγχος ασφάλειας",open:"Έλεγχος παύσεων αριθμών και συνεχειών",refresh:"Ανανέωση ορίων",allowed:"Αυτόματη αποστολή καμπάνιας: Επιτρέπεται",paused:"Αυτόματη αποστολή καμπάνιας: Σε παύση",pauseRequired:"Αυτόματη αποστολή καμπάνιας: Απαιτείται παύση",held:"Αυτόματη αποστολή καμπάνιας: Σε αναμονή",insufficient:"Ανεπαρκή στοιχεία παράδοσης ή ταυτότητας",unmatched:"Εξαίρεση χωρίς στοιχεία αποστολέα",residual:"Ανεπίλυτα στοιχεία ταυτότητας εξαίρεσης",advisory:"Επισήμανση στοιχείων — όχι παύση",separate:"Ξεχωριστή επισήμανση στοιχείων",rateUnavailable:"Δεν μπορεί να υπολογιστεί τώρα αξιόπιστο ποσοστό εξαιρέσεων.",tag:"Ετικέτα εξαίρεσης καμπάνιας (εσωτερική)",tagged:"Παραλήπτες με ετικέτα:",attributedCount:"Εγγραφές συσχετισμένων στοιχείων εξαίρεσης:",unmatchedCount:"Αντιστοιχισμένες εξαιρέσεις χωρίς συσχετισμένα στοιχεία:",unattributedCount:"Μη συσχετισμένα συμβάντα σε αναμονή ελέγχου:",unresolvedCount:"Συμβάντα με ανεπίλυτη ταυτότητα παραλήπτη:",noHolds:"Δεν υπάρχουν παύσεις αριθμών.",globalHistory:"Αποθηκευμένα μη συσχετισμένα στοιχεία εξαίρεσης (όχι τρέχουσα αναμονή)",globalActive:"Ανεπίλυτη ταυτότητα εξαίρεσης: αναμονή αριθμών",senderHistory:"Αποθηκευμένα στοιχεία αποστολέα (όχι τρέχουσα αναμονή)",reviewPause:"Έλεγχος άρσης παύσης",reviewHold:"Έλεγχος άρσης αναμονής",reviewGlobal:"Έλεγχος άρσης",replies:"Απαντήσεις",board:"Συνομιλίες καμπάνιας",detail:"Επιλεγμένη συνομιλία",recipientSuppression:"Εξαίρεση",notAttributed:"Η εσωτερική ετικέτα δεν έχει συσχετιστεί με αυτόν τον αποστολέα",tagUnavailable:"Η κατάσταση της εσωτερικής ετικέτας δεν είναι διαθέσιμη",disabled:"Εξαιρέθηκε · Οι απαντήσεις απενεργοποιήθηκαν"},
} as const;
const cells=[
  {locale:"en",device:"desktop",width:1280,height:900,evidence:true},
  {locale:"en",device:"mobile",width:390,height:850,evidence:true},
  {locale:"he",device:"desktop",width:1280,height:900,evidence:true},
  {locale:"he",device:"mobile",width:390,height:850,evidence:true},
  {locale:"el",device:"desktop",width:1280,height:900,evidence:false},
] as const;
type Frame={file:string;screen:string;locale:string;device:string;viewport:{width:number;height:number};deviceScaleFactor:2;pixels:{width:number;height:number}};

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

test("Evolution 5.6.10 opt-out: focused advisory and internal tag evidence",async({browser,baseURL})=>{
  test.setTimeout(180000);
  const base=baseURL??"http://127.0.0.1:4173",origin=new URL(base).origin;
  expect(["127.0.0.1","localhost","[::1]"]).toContain(new URL(base).hostname);
  const frames:Frame[]=[],blockedWrites:string[]=[];let externalBlocked=0;
  await mkdir(directory,{recursive:true});
  for(const cell of cells) {
    const t=labels[cell.locale],viewport={width:cell.width,height:cell.height};
    const context=await browser.newContext({baseURL:base,viewport,deviceScaleFactor:2,serviceWorkers:"block"});
    let mode:Mode="allowed";
    try {
      await context.addInitScript(language=>{
        for(const [key,value] of Object.entries({apiUrl:location.origin,token:"synthetic-5610-evidence-only",version:"2.4.0",provider:"api",i18nextLng:language}))localStorage.setItem(key,value);
      },t.language);
      await context.route("**/*",async route=>{
        const request=route.request(),url=new URL(request.url()),p=url.pathname,method=request.method();
        if(url.origin!==origin){externalBlocked++;return route.abort();}
        const json=(data:unknown,status=200)=>route.fulfill({status,json:data});
        if(method!=="GET"&&method!=="HEAD"){blockedWrites.push(method+" "+p);return json({},409);}
        if(p==="/instance/fetchInstances")return json(mode==="allowed"||mode==="history"?instances.filter(instance=>instance.id!==residual):instances);
        if(p==="/campaigns/")return json({campaigns:[campaign]});
        if(p==="/campaigns/operator/sender-protection"){
          if(url.searchParams.get("campaignId")!==campaignId)return json({},400);
          return json({campaignId,numbers:mode==="allowed"?allowed:mode==="history"?historyRows:mode==="measured"?measured:globalResidual,
            ...(mode==="history"?{globalHold:history}:mode==="global-residual"?{globalHold:identityHold}:{})});
        }
        if(p==="/campaigns/operator/follow-ups")return json([]);
        if(p==="/campaigns/variable-fields")return json({fields:[]});
        if(p==="/campaigns/opt-out-line-defaults")return json({en:{text:"To opt out, reply STOP.",keyword:"STOP"},he:{text:"להסרה, השיבו הסר.",keyword:"הסר"}});
        if(p==="/campaigns/"+campaignId)return json(definition);
        if(p==="/campaigns/"+campaignId+"/replies")return json({conversations:contacts});
        if(p==="/campaigns/"+campaignId+"/senders")return json({senders:instances.filter(instance=>mode==="measured"||mode==="global-residual"||instance.id!==residual).map(instance=>({...instance,enrolled:true,selected:true,ready:true}))});
        if(p.endsWith("/history")&&p.startsWith("/campaigns/"+campaignId+"/")){
          return json({messages:[{id:"synthetic-campaign-send",sentAt:stamp,fromMe:true,messageType:"conversation",deletedAt:null,projection:{text:"Synthetic campaign message"},campaignStart:true}],nextCursor:null});
        }
        if(p.startsWith("/campaigns/"+campaignId+"/")&&p.endsWith("/outcome-statuses"))return json([]);
        if(p.startsWith("/campaigns/"+campaignId+"/")&&p.endsWith("/outcome"))return json({current:null,effectiveCurrent:null,history:[],outcomeLabelPending:false});
        if(p.startsWith("/campaigns/"+campaignId+"/")&&p.endsWith("/reply-variables"))return json({values:{},imported:{},timezoneKnown:true});
        if(p.startsWith("/campaigns/")||p.startsWith("/instance/")||p.startsWith("/chat/")||p.startsWith("/message/")||p.startsWith("/settings-template/")||p.startsWith("/baileys/"))return json({},404);
        if(["document","script","stylesheet","image","font","media"].includes(request.resourceType()))return route.continue();
        return json({},404);
      });
      const page=await context.newPage();page.setDefaultTimeout(10000);
      const capture=async (screen:string,targets:Locator[])=>{
        if(!cell.evidence)return;
        expect(await fit(page,targets),"All focal controls must be fully in the original viewport: "+screen).toBe(true);
        const file="synthetic-5610-"+screen+"-"+cell.locale+"-"+cell.device+".png";
        const png=await page.screenshot({path:join(directory,file),fullPage:false,scale:"device",animations:"disabled"});
        const pixels={width:png.readUInt32BE(16),height:png.readUInt32BE(20)};
        expect(pixels).toEqual({width:cell.width*2,height:cell.height*2});
        expect(Math.max(pixels.width,pixels.height)).toBeGreaterThanOrEqual(1600);
        frames.push({file,screen,locale:cell.locale,device:cell.device,viewport,deviceScaleFactor:2,pixels});
      };
      const captureTogether=async (screen:string,targets:Locator[])=>{
        if(!cell.evidence)return;
        if(await fit(page,targets))await capture(screen,targets);
        else for(const [index,target] of targets.entries())await capture(screen+"-part-"+(index+1),[target]);
      };
      await page.goto("/manager/campaigns");
      await expect(page.locator("section[dir]").first()).toHaveAttribute("dir",t.dir);
      const nav=page.getByRole("navigation",{name:t.views,exact:true});
      await nav.getByRole("button",{name:t.manage,exact:true}).click();
      const manage=page.getByRole("region",{name:t.manage,exact:true});
      await manage.getByRole("combobox",{name:t.campaign,exact:true}).selectOption(campaignId);
      const safety=manage.getByRole("region",{name:t.safety,exact:true});
      await safety.getByRole("button",{name:t.open,exact:true}).click();
      const card=(name:string)=>safety.locator("[data-sender-protection-card]").filter({has:page.getByText(name,{exact:true})});
      const a=card(names.mebi),b=card(names.chabad),scope=safety.locator("[data-sender-protection-scope]");
      const reason=(row:Locator)=>row.locator("[data-sender-protection-reason]");
      const warning=(row:Locator)=>row.locator("[data-sender-protection-advisory]");
      const countRow=(row:Locator,key:string)=>row.locator('[data-sender-evidence-count="'+key+'"] dd');
      const tagRow=(row:Locator)=>row.locator("[data-campaign-optout-tag]");
      const release=async(row:Locator,label:string)=>expect(row.getByRole("button",{name:label,exact:true})).toBeVisible();
      const noActions=async(row:Locator)=>expect(row.getByRole("button")).toHaveCount(0);
      const refresh=async(next:Mode)=>{mode=next;await safety.getByRole("button",{name:t.refresh,exact:true}).click();};
      await expect(scope.locator("[data-selected-campaign-state]")).toHaveText(t.state);
      for(const row of [a,b]){
        await expect(row).toContainText(t.allowed);
        await expect(row.locator("[data-effective-optout-threshold]")).toContainText("5%");
        await expect(warning(row)).toContainText(t.advisory);
        await expect(warning(row).locator("[data-sender-protection-rate-unavailable]")).toHaveText(t.rateUnavailable);
        await expect(row.locator("[data-sender-protection-ratio]")).toHaveCount(0); // no fabricated 0% or denominator
        await expect(tagRow(row)).toContainText(t.tag);
        await noActions(row);
      }
      await expect(reason(a)).toHaveText(t.insufficient);await expect(reason(b)).toHaveText(t.unmatched);
      await expect(warning(b)).toContainText(t.insufficient); // concurrent evidence advisory is visible
      for(const row of [a,b]){
        for(const [key,expected] of [["attributed",t.attributedCount],["unmatched",t.unmatchedCount],["unattributed",t.unattributedCount],["unresolved",t.unresolvedCount]])
          await expect(row.locator('[data-sender-evidence-count="'+key+'"] dt')).toHaveText(expected);
      }
      await expect(countRow(a,"attributed")).toHaveText("3");
      await expect(countRow(a,"unmatched")).toHaveText("0");
      await expect(countRow(b,"attributed")).toHaveText("1");
      await expect(countRow(b,"unmatched")).toHaveText("2");
      await expect(tagRow(a)).toContainText(t.tagged);await expect(tagRow(a).locator("bdi")).toHaveText("2");
      await expect(tagRow(b).locator("bdi")).toHaveText("1");
      await expect(safety.getByText(t.noHolds,{exact:true})).toBeVisible();
      if(cell.evidence){
        if(await fit(page,[scope,a,b]))await capture("allowed-numbers-with-campaign-state",[scope,a,b]);
        else {
          await captureTogether("allowed-mebi-with-campaign-state",[scope,a]);
          await captureTogether("allowed-chabad-with-campaign-state",[scope,b]);
        }
      }

      // Independent synthetic readback: stored, already-suppressed observations
      // are not inferred to be an active hold. Genuine unresolved flags remain reviewable.
      await refresh("history");
      const global=safety.locator("[data-global-identity-hold]");
      await expect(global).toHaveAttribute("data-global-identity-hold","historical");
      await expect(global).toContainText(t.globalHistory);await noActions(global);
      await expect(a).toContainText(t.allowed);await expect(b).toContainText(t.allowed);
      await expect(a.locator("[data-sender-identity-history]")).toContainText(t.senderHistory);
      await expect(countRow(a,"unattributed")).toHaveText("1");
      await expect(countRow(a,"unresolved")).toHaveText("0");
      await noActions(a);await noActions(b);
      await expect(safety.getByText(t.noHolds,{exact:true})).toBeVisible();

      // Measured crossing, durable pause and independent active identity
      // hold are different controls; an advisory never releases any of them.
      await refresh("measured");
      await expect(a).toContainText(t.pauseRequired);
      await expect(a.locator("[data-sender-protection-ratio]")).toContainText("1 / 20");
      await expect(a.locator("[data-sender-protection-ratio]")).toContainText("5%");
      await expect(warning(a)).toContainText(t.separate);
      await expect(warning(a)).toContainText(t.unmatched);
      await expect(warning(a).locator("[data-sender-protection-rate-unavailable]")).toHaveCount(0);
      await noActions(a); // read-only prediction has no durable release action
      await expect(b).toContainText(t.paused);
      await expect(b.locator("[data-historical-optout-threshold]")).toContainText("5%");
      await expect(b.locator("[data-sender-protection-ratio]")).toHaveCount(0);
      await release(b,t.reviewPause);await release(b,t.reviewHold); // concurrent genuine identity hold
      const c=card(names.residual);
      await expect(c).toContainText(t.held);await expect(reason(c)).toHaveText(t.residual);
      await expect(countRow(c,"unresolved")).toHaveText("1");await expect(tagRow(c).locator("bdi")).toHaveText("0");
      await expect(c.locator("[data-sender-protection-ratio]")).toHaveCount(0);await release(c,t.reviewHold);
      if(cell.locale==="en"&&cell.device==="desktop")await captureTogether("measured-and-durable-pause",[a,b]);
      await refresh("global-residual");
      await expect(global).toHaveAttribute("data-global-identity-hold","active");
      await expect(global).toContainText(t.globalActive);await release(global,t.reviewGlobal);

      await nav.getByRole("button",{name:t.replies,exact:true}).click();
      const board=page.getByRole("complementary",{name:t.board});
      const attributed=board.getByRole("button",{name:/12025550154/}),onlyGlobal=board.getByRole("button",{name:/12025550155/}),
        legacy=board.getByRole("button",{name:/12025550156/});
      await expect(attributed).toContainText(names.mebi);
      await expect(attributed.locator("[data-global-optout]")).toHaveText(t.recipientSuppression);
      await expect(attributed.locator('[data-campaign-optout-recipient-tag="applied"]')).toHaveText(t.tag);
      await expect(onlyGlobal.locator('[data-campaign-optout-recipient-tag="not-attributed"]')).toHaveText(t.notAttributed);
      await expect(onlyGlobal.locator('[data-campaign-optout-recipient-tag="applied"]')).toHaveCount(0);
      await expect(legacy.locator('[data-campaign-optout-recipient-tag="unavailable"]')).toHaveText(t.tagUnavailable);
      await captureTogether("recipient-tag-original-sender",[attributed,onlyGlobal]);
      await attributed.click();
      const detail=page.getByRole("article",{name:t.detail}),header=detail.locator("header");
      await expect(header).toContainText(names.mebi);
      await expect(header.locator('[data-campaign-optout-recipient-tag="applied"]')).toHaveText(t.tag);
      await expect(header.locator("[data-global-optout]")).toHaveText(t.recipientSuppression);
      const disabled=detail.getByText(t.disabled,{exact:true});
      await expect(disabled).toBeVisible();
      await expect(detail.locator("[data-reply-composer] textarea")).toHaveCount(0);
      await captureTogether("attributed-recipient-replies-disabled",[header,disabled]);
      expect(blockedWrites).toEqual([]);
    } finally {await context.close();}
  }
  expect(frames.length).toBeGreaterThanOrEqual(12);
  expect(blockedWrites).toEqual([]);
  await writeFile(join(directory,"manifest.json"),JSON.stringify({
    purpose:"5.6.10 current-round synthetic UI visual evidence; no live settings, recipient, contact or delivery represented",
    fixture:{campaignState:"running",numbers:[{name:names.mebi,decision:"allowed",reason:"insufficient_evidence",taggedRecipients:2},
      {name:names.chabad,decision:"allowed",reason:"unmatched_suppression",taggedRecipients:1}],measuredRate:"unavailable in advisory cases",tagType:"internal sender-scoped, not WhatsApp label/block"},
    nonReadRequests:blockedWrites.length,externalOriginRequestsBlocked:externalBlocked,frames
  },null,2)+"\n");
});
