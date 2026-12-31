import { expect,test,type Page,type Locator } from "@playwright/test";

// Real Manager controls against fully intercepted synthetic API contracts.
// No provider, initialization POST, dispatch, or live record can be reached.
const words={
  en:{all:"All",withReplies:"With replies",board:"Campaign conversations",detail:"Selected conversation",status:"Status",replied:"Replied",unmarked:"Unmarked",followUp:"Needs follow-up",optedOut:"Opted out",outcome:"Outcome status",actor:"Marked by",save:"Save outcome",back:"Back",pending:"Outcome label pending",count:(n:number,total:number)=>n+" of "+total+" conversations"},
  he:{all:"הכול",withReplies:"עם תשובות",board:"שיחות קמפיין",detail:"השיחה שנבחרה",status:"סטטוס",replied:"התקבלה תשובה",unmarked:"טרם סומן",followUp:"דורש מעקב",optedOut:"הוסר מרשימת התפוצה",outcome:"סטטוס טיפול",actor:"סומן על ידי",save:"שמירה",back:"חזרה",pending:"עדכון תווית הסטטוס ממתין",count:(n:number,total:number)=>n+" מתוך "+total+" שיחות"},
  el:{all:"Όλες",withReplies:"Με απαντήσεις",board:"Συνομιλίες καμπάνιας",detail:"Επιλεγμένη συνομιλία",status:"Κατάσταση",replied:"Ελήφθη απάντηση",unmarked:"Χωρίς σήμανση",followUp:"Χρειάζεται παρακολούθηση",optedOut:"Εξαίρεση",outcome:"Κατάσταση αποτελέσματος",actor:"Σημειώθηκε από",save:"Αποθήκευση αποτελέσματος",back:"Πίσω",pending:"Εκκρεμεί ενημέρωση ετικέτας αποτελέσματος",count:(n:number,total:number)=>n+" από "+total+" συνομιλίες"},
} as const;
type Locale=keyof typeof words;
const sentAt="2026-12-29T10:00:00Z";
const inbound={id:"in",direction:"inbound",text:"Hello!",createdAt:"2026-12-29T10:05:00Z"};
const outbound={id:"out",direction:"outbound",text:"Thank you for writing.",createdAt:"2026-12-29T10:06:00Z"};
const statuses=[
  {id:"needs-follow-up",name:"Needs follow-up",color:"#b45309",countsAsSuccess:false},
  {id:"reply:neutral",name:"Custom callback",color:"#16804b",countsAsSuccess:true},
  {id:"unmarked",name:"Custom unmarked outcome",color:"#16804b",countsAsSuccess:false},
];
type FixtureRow={
  campaignId:string;instanceId:string;phone:string;name:string;language:string;sentAt:string;
  optedOut:boolean;replied:boolean;replyEvidence:"attributed"|"activity"|null;
  outcomeStatusId:string|null;outcomeStatusName:string|null;outcomeStatusSource:"operator"|"legacy-automatic"|null;
  outcomeLabelPending:boolean;replies:Array<{id:string;direction:string;text:string;createdAt:string}>;
};
function row(phone:string,name:string,change:Partial<FixtureRow>={}):FixtureRow {
  return {campaignId:"demo",instanceId:"sender-a",phone,name,language:"en",sentAt,
    optedOut:false,replied:false,replyEvidence:null,outcomeStatusId:null,outcomeStatusName:null,
    outcomeStatusSource:null,outcomeLabelPending:false,replies:[],...change};
}
const fixtureRows=[
  // Explicit false must win over an inconsistent legacy preview. This earlier
  // inbound is not evidence that the recipient replied to the campaign.
  row("+12025550101","No reply",{outcomeStatusSource:"legacy-automatic",replies:[{...inbound,createdAt:"2026-12-28T10:05:00Z",text:"Earlier message"}]}),
  row("+12025550102","Miriam Cohen",{replied:true,replyEvidence:"attributed",outcomeStatusSource:"legacy-automatic",replies:[inbound]}),
  row("+12025550103","David Cohen",{replied:true,replyEvidence:"attributed",outcomeStatusId:"needs-follow-up",outcomeStatusName:"Needs follow-up",outcomeStatusSource:"operator",replies:[inbound,outbound]}),
  row("+12025550104","Opt-out reply",{replied:true,replyEvidence:"attributed",optedOut:true,replies:[{...inbound,text:"STOP"}]}),
  row("+12025550105","Earlier opt-out",{optedOut:true}),
  // Custom persisted outcome whose ID is identical to the UI-neutral filter
  // key; the tagged operator namespace must keep it independently selectable.
  row("+12025550106","Answered callback",{replied:true,replyEvidence:"attributed",outcomeStatusId:"reply:neutral",outcomeStatusName:"Custom callback",outcomeStatusSource:"operator",replies:[inbound,outbound],instanceId:"sender-b"}),
  row("+12025550107","Verified chat activity",{replied:true,replyEvidence:"activity",replies:[],campaignId:"other",instanceId:"sender-b"}),
  row("+12025550108","Label update pending",{replied:true,replyEvidence:"attributed",outcomeStatusSource:"legacy-automatic",outcomeLabelPending:true,replies:[inbound],campaignId:"other",instanceId:"sender-b"}),
];
async function installFixture(page:Page,baseURL:string,locale:Locale,rows:FixtureRow[],writes:string[],resetFilters:boolean) {
  const origin=new URL(baseURL).origin;
  await page.addInitScript(({language,reset})=>{
    for(const [key,value] of Object.entries({apiUrl:location.origin,token:"synthetic-replies",version:"2.4.0",provider:"api",i18nextLng:language}))localStorage.setItem(key,value);
    if(reset)localStorage.removeItem("campaign.replyFilters.v1:"+location.origin);
  },{language:locale==="en"?"en-US":locale,reset:resetFilters});
  await page.route("**/*",async route=>{
    const request=route.request(),url=new URL(request.url()),p=url.pathname,method=request.method();
    if(url.origin!==origin)return route.abort();
    const json=(data:unknown,status=200)=>route.fulfill({status,json:data});
    if(method!=="GET") {writes.push(method+" "+p);return json({message:"Unexpected synthetic write"},409);}
    if(p==="/instance/fetchInstances")return json([{id:"sender-a",name:"Sender A"},{id:"sender-b",name:"Sender B"}]);
    if(p==="/campaigns/")return json({campaigns:[{id:"demo",name:"Synthetic campaign"},{id:"other",name:"Other campaign"}]});
    if(p.startsWith("/campaigns/")){
      const campaign=p.split("/")[2];
      if(p.endsWith("/replies"))return json({conversations:rows.filter(r=>r.campaignId===campaign)});
      if(p.endsWith("/outcome-statuses"))return json(statuses);
      if(p.endsWith("/outcome")){
        const phone=decodeURIComponent(p.split("/")[4]),r=rows.find(item=>item.campaignId===campaign&&item.phone===phone);
        if(!r)return json({},404);
        const current=r.outcomeStatusId?{phone,statusId:r.outcomeStatusId,note:"",markedBy:"Test operator",markedAt:sentAt,source:"operator"}:null;
        const legacy=r.outcomeStatusSource==="legacy-automatic"?[{phone,statusId:"needs-follow-up",markedBy:"system",markedAt:sentAt}]:[];
        return json({current,effectiveCurrent:current,history:current?[...legacy,current]:legacy,outcomeStatusSource:r.outcomeStatusSource,outcomeLabelPending:r.outcomeLabelPending});
      }
      if(p.endsWith("/history"))return json({messages:[{id:"campaign",sentAt,fromMe:true,messageType:"conversation",deletedAt:null,projection:{text:"Synthetic campaign message"},campaignStart:true}],nextCursor:null});
      if(p.endsWith("/reply-variables"))return json({values:{},imported:{},timezoneKnown:true});
      if(p==="/campaigns/variable-fields")return json({fields:[]});
      if(p.endsWith("/stats")){
        const totals={recipients:3,sent:3,failed:0,replied:2,optOuts:1,successes:0,replyRate:2/3,optOutRate:1/3,successRate:0};
        return json({totals,outcomes:[{statusId:null,name:"Unmarked",color:null,count:2,rate:2/3},{statusId:"unmarked",name:"Custom unmarked outcome",color:"#16804b",count:1,rate:1/3}],byInstance:[{...totals,instanceId:"sender-a"}],byLanguage:[{...totals,language:"en"}],timeSeries:[]});
      }
      return json({},404);
    }
    if(p.startsWith("/instance/")||p.startsWith("/chat/")||p.startsWith("/settings-template/"))return json({},404);
    return route.continue();
  });
}

const rowButton=(board:Locator,phone:string)=>board.getByRole("button",{name:new RegExp(phone.slice(1))});
for(const locale of ["en","he","el"] as const)test("reply evidence and neutral outcome matrix: "+locale,async({page,baseURL})=>{
  test.setTimeout(180000);
  const t=words[locale],writes:string[]=[];
  await installFixture(page,baseURL??"http://127.0.0.1:4173",locale,fixtureRows,writes,true);
  for(const width of [360,768,1280]){
    await page.setViewportSize({width,height:900});
    await page.goto("/manager/campaigns");
    await expect(page.locator("section[dir]").first()).toHaveAttribute("dir",locale==="he"?"rtl":"ltr");
    const board=page.getByRole("complementary",{name:t.board});
    const all=board.getByRole("radio",{name:t.all,exact:true});
    const withReplies=board.getByRole("radio",{name:t.withReplies,exact:true});
    const status=board.getByRole("combobox",{name:t.status,exact:true});
    const count=(n:number)=>board.getByText(t.count(n,8),{exact:true});
    const item=(n:number)=>rowButton(board,fixtureRows[n].phone);
    await expect(withReplies).toBeChecked();
    await expect(count(6)).toBeVisible();
    expect(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    // Hit areas are the whole labeled controls, not only the native small radios.
    for(const control of [all,withReplies]){
      const target=control.locator("..");
      const box=await target.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(await target.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    }
    const capture=async (state:"all"|"with-replies",n:number)=>{
      await expect(count(n)).toBeVisible();
      await board.getByRole("radio",{name:state==="all"?t.all:t.withReplies,exact:true}).evaluate(el=>el.closest("fieldset")?.scrollIntoView({block:"start"}));
      await count(n).scrollIntoViewIfNeeded();
      await expect(count(n)).toBeInViewport();
      await expect(state==="all"?all:withReplies).toBeInViewport();
      await page.screenshot({path:"screenshots/replies-filter-"+state+"-"+locale+"-"+width+".png",animations:"disabled"});
      // Scroll the actual nested list into view; prove the focal statuses are
      // visible in the viewport before recording the list comparison.
      await item(state==="all"?0:1).evaluate(el=>el.scrollIntoView({block:"start"}));
      await expect(item(state==="all"?0:1)).toBeInViewport();
      await expect(item(1).getByText(t.replied,{exact:true})).toBeInViewport();
      await expect(item(2).getByText(t.followUp,{exact:true})).toBeInViewport();
      await expect(item(3).getByText(t.optedOut,{exact:true})).toBeInViewport();
      await page.screenshot({path:"screenshots/replies-list-"+state+"-"+locale+"-"+width+".png",animations:"disabled"});
    };
    await all.check();
    await expect(count(8)).toBeVisible();
    await expect(board.locator("button[aria-pressed]")).toHaveCount(8);
    await expect(item(0).getByText(t.unmarked,{exact:true})).toBeVisible();
    await expect(item(0).getByText(t.replied,{exact:true})).toHaveCount(0);
    await expect(item(1).getByText(t.replied,{exact:true})).toBeVisible();
    await expect(item(1).getByText(t.followUp,{exact:true})).toHaveCount(0);
    await expect(item(1).getByText(locale==="en"?"Waiting":locale==="he"?"ממתין":"Σε αναμονή",{exact:true})).toHaveCount(0);
    await expect(item(2).getByText(t.followUp,{exact:true})).toBeVisible();
    await expect(item(3).getByText(t.optedOut,{exact:true})).toBeVisible();
    await expect(item(3).getByText(t.replied,{exact:true})).toBeVisible();
    await expect(item(4).getByText(t.replied,{exact:true})).toHaveCount(0);
    await expect(item(5).getByText("Custom callback",{exact:true})).toBeVisible();
    await expect(item(6).getByText(t.replied,{exact:true})).toBeVisible();
    await expect(item(7).getByText(t.pending,{exact:true})).toBeVisible();
    await capture("all",8);

    await withReplies.check();
    await expect(count(6)).toBeVisible();
    await expect(board.locator("button[aria-pressed]")).toHaveCount(6);
    await expect(item(0)).toHaveCount(0);
    await expect(item(4)).toHaveCount(0);
    for(const n of [1,2,3,5,6,7])await expect(item(n)).toBeVisible();
    await capture("with-replies",6);

    await status.selectOption("reply:neutral");
    await expect(count(4)).toBeVisible();
    await expect(item(5)).toHaveCount(0);
    await expect(item(2)).toHaveCount(0);
    await status.selectOption("outcome:reply:neutral");
    await expect(count(1)).toBeVisible();
    await expect(item(5)).toBeVisible();
    await status.selectOption("outcome:needs-follow-up");
    await expect(count(1)).toBeVisible();
    await expect(item(2)).toBeVisible();
    await all.check();
    await status.selectOption("reply:unmarked");
    await expect(count(2)).toBeVisible();
    await withReplies.check();
    await expect(count(0)).toBeVisible();
    await expect(withReplies).toBeChecked();
    await expect(all).toBeVisible();
    await status.selectOption("");

    // Old automatic status remains raw history on the server, not a selected
    // operator outcome. Pending label reconciliation is separate and save-safe.
    await item(1).click();
    const detail=page.getByRole("article",{name:t.detail});
    await expect(detail.locator("header").getByText(t.replied,{exact:true})).toBeVisible();
    await expect(detail.getByLabel(t.outcome,{exact:true})).toHaveValue("");
    await detail.getByRole("button",{name:t.back,exact:true}).click();
    await item(2).click();
    await expect(detail.locator("header").getByText(t.followUp,{exact:true})).toBeVisible();
    await expect(detail.getByLabel(t.outcome,{exact:true})).toHaveValue("needs-follow-up");
    await detail.getByRole("button",{name:t.back,exact:true}).click();
    await item(7).click();
    await expect(detail.locator("header").getByText(t.replied,{exact:true})).toBeVisible();
    await detail.getByLabel(t.outcome,{exact:true}).selectOption("needs-follow-up");
    await detail.getByLabel(t.actor,{exact:true}).fill("Synthetic operator");
    await expect(detail.getByRole("button",{name:t.save,exact:true})).toBeDisabled();
    await detail.getByRole("button",{name:t.back,exact:true}).click();
    expect(writes).toEqual([]);
  }
});

test("replies pagination applies after campaign sender status and live search; stats null is not a custom ID",async({page,baseURL})=>{
  const writes:string[]=[];
  const bulk=Array.from({length:28},(_,index)=>row("+1202555"+(1000+index),"Candidate "+(index+1),{
    campaignId:index>=26?"other":"demo",instanceId:index===27?"sender-b":"sender-a",
    replied:true,replyEvidence:"attributed",replies:index===27?[inbound,outbound]:[inbound],
    outcomeStatusId:index===27?"needs-follow-up":null,
    outcomeStatusName:index===27?"Needs follow-up":null,
    outcomeStatusSource:index===27?"operator":null,
  }));
  await installFixture(page,baseURL??"http://127.0.0.1:4173","en",[...bulk,fixtureRows[0]],writes,false);
  await page.goto("/manager/campaigns");
  const board=page.getByRole("complementary",{name:"Campaign conversations"});
  const count=(n:number)=>board.getByText(n+" of 29 conversations",{exact:true});
  await expect(count(28)).toBeVisible();
  await expect(board.locator("button[aria-pressed]")).toHaveCount(25);
  await expect(rowButton(board,bulk[0].phone)).toBeVisible();
  await expect(rowButton(board,bulk[27].phone)).toHaveCount(0);
  await board.getByRole("button",{name:"Next",exact:true}).click();
  await expect(board.getByText("Page 2 of 2",{exact:true})).toBeVisible();
  await expect(board.locator("button[aria-pressed]")).toHaveCount(3);
  await expect(rowButton(board,bulk[0].phone)).toHaveCount(0);
  await expect(rowButton(board,bulk[27].phone)).toBeVisible();
  const search=board.getByLabel("Search phone or name");
  await search.fill(bulk[0].phone);
  await expect(count(1)).toBeVisible();
  await expect(rowButton(board,bulk[0].phone)).toBeVisible();
  await expect(board.getByRole("navigation",{name:"Conversation pages"})).toHaveCount(0);
  await search.clear();
  await expect(board.getByText("Page 1 of 2",{exact:true})).toBeVisible();
  await board.getByLabel("Campaign",{exact:true}).selectOption("other");
  await expect(count(2)).toBeVisible();
  await board.getByLabel("Sending number",{exact:true}).selectOption("sender-b");
  await expect(count(1)).toBeVisible();
  await board.getByLabel("Status",{exact:true}).selectOption("outcome:needs-follow-up");
  await expect(rowButton(board,bulk[27].phone)).toBeVisible();
  await search.fill("Candidate 27");
  await expect(count(0)).toBeVisible();
  await expect(board.getByRole("radio",{name:"With replies",exact:true})).toBeVisible();
  await search.fill("Candidate 28");
  await expect(count(1)).toBeVisible();
  await expect(rowButton(board,bulk[27].phone)).toBeVisible();
  await board.getByRole("button",{name:"Clear filters",exact:true}).click();
  await expect(board.getByRole("radio",{name:"All",exact:true})).toBeChecked();
  await expect(count(29)).toBeVisible();
  await expect(board.getByText("Page 1 of 2",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Statistics",exact:true}).click();
  await expect(page.getByText(/Unmarked: 2/)).toBeVisible();
  await expect(page.getByText(/Custom unmarked outcome: 1/)).toBeVisible();
  expect(writes).toEqual([]);
});

// In targeted settings-remedy CI, collect new-head representative evidence
// without replaying the previously verified 3×3 Replies acceptance matrix.
if(process.env.EVOLUTION_FOCUSED_SETTINGS==="1")for(const locale of ["en","he","el"] as const)test("focused Replies representative evidence: "+locale,async({page,baseURL})=>{
  const t=words[locale],writes:string[]=[];
  await installFixture(page,baseURL??"http://127.0.0.1:4173",locale,fixtureRows,writes,true);
  await page.setViewportSize({width:1280,height:900});
  await page.goto("/manager/campaigns");
  const board=page.getByRole("complementary",{name:t.board});
  const filter=board.getByRole("radio",{name:t.withReplies,exact:true});
  const count=board.getByText(t.count(6,8),{exact:true});
  await expect(filter).toBeChecked();
  await expect(count).toBeVisible();
  await filter.evaluate(el=>el.closest("fieldset")?.scrollIntoView({block:"start"}));
  await count.scrollIntoViewIfNeeded();
  await expect(filter).toBeInViewport();
  await expect(count).toBeInViewport();
  await page.screenshot({path:"screenshots/focused-replies-filter-"+locale+"-1280.png",animations:"disabled"});
  const item=rowButton(board,fixtureRows[1].phone);
  await item.evaluate(el=>el.scrollIntoView({block:"start"}));
  await expect(item.getByText(t.replied,{exact:true})).toBeInViewport();
  await expect(rowButton(board,fixtureRows[2].phone).getByText(t.followUp,{exact:true})).toBeInViewport();
  await page.screenshot({path:"screenshots/focused-replies-neutral-"+locale+"-1280.png",animations:"disabled"});
  expect(writes).toEqual([]);
});
