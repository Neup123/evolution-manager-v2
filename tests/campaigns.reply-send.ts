import { expect,test } from "@playwright/test";

// Focused synthetic browser gate. Intercept exact API paths, no live provider,
// no real recipients, no implicit retries. One representative viewport per UI
// language rather than re-running the unrelated campaign screenshot matrix.
const labels={
  en:{width:1280,board:"Campaign conversations",detail:"Selected conversation",group:"Reply composer",write:"Write a reply",send:"Send from Synthetic sender",sending:"Sending reply… Wait for confirmation.",blocked:"Reply was blocked",minimum:"The minimum interval between messages to this recipient has not elapsed.",seconds:"37 seconds",uncertain:"Reply send result not confirmed",refresh:"Refresh conversation",verified:"I verified this reply was not sent",recordedRefresh:"Reply recorded; conversation not verified",recorded:"Reply recorded by the server."},
  he:{width:360,board:"שיחות קמפיין",detail:"השיחה שנבחרה",group:"כתיבת תשובה",write:"כתיבת תשובה",send:"שליחה מ־ Synthetic sender",sending:"שולח תשובה… המתינו לאישור.",blocked:"שליחת התשובה נחסמה",minimum:"פרק הזמן המזערי בין הודעות לאותו נמען עדיין לא חלף.",seconds:"37 שניות",uncertain:"תוצאת שליחת התשובה לא אומתה",refresh:"רענון השיחה",verified:"אימתתי שהתשובה הזו לא נשלחה",recordedRefresh:"התשובה נרשמה; השיחה טרם אומתה",recorded:"התשובה נרשמה בשרת."},
  el:{width:768,board:"Συνομιλίες καμπάνιας",detail:"Επιλεγμένη συνομιλία",group:"Σύνταξη απάντησης",write:"Γράψτε απάντηση",send:"Αποστολή από Synthetic sender",sending:"Αποστολή απάντησης… Περιμένετε επιβεβαίωση.",blocked:"Η αποστολή της απάντησης αποκλείστηκε",minimum:"Δεν έχει παρέλθει το ελάχιστο διάστημα μεταξύ μηνυμάτων προς τον ίδιο παραλήπτη.",seconds:"37 δευτερόλεπτα",uncertain:"Το αποτέλεσμα αποστολής δεν επιβεβαιώθηκε",refresh:"Ανανέωση συνομιλίας",verified:"Επαλήθευσα ότι αυτή η απάντηση δεν στάλθηκε",recordedRefresh:"Η απάντηση καταγράφηκε· η συνομιλία δεν επαληθεύτηκε",recorded:"Η απάντηση καταγράφηκε στον διακομιστή."},
} as const;
const phone="+12025550154";
const instanceId="synthetic-sender";
const campaignId="synthetic-reply";
const sentAt="2026-12-29T10:00:00Z";
const inbound={id:"synthetic-in",direction:"inbound",text:"Synthetic question",createdAt:"2026-12-29T10:05:00Z"};
type Receipt={id:string;campaignId:string;phone:string;instanceId:string;messageId:string;direction:"outbound";text:string;createdAt:string};
type Body={phone:string;instanceId:string;text:string};

for(const locale of ["en","he","el"] as const)test("manual campaign reply: explicit safety rejection, uncertain result and verified readback "+locale,async({page,baseURL})=>{
  const t=labels[locale];
  const origin=new URL(baseURL??"http://127.0.0.1:4173").origin;
  const draft=locale==="he"?"תשובה סינתטית לבדיקה":locale==="el"?"Συνθετική απάντηση δοκιμής":"Synthetic reply for testing";
  let releaseFirst:()=>void=()=>{};
  const firstGate=new Promise<void>(resolve=>{releaseFirst=resolve;});
  let mode:"blocked"|"recipient-unverified"|"uncertain"|"malformed"|"accepted"|"recorded"="blocked";
  let receipt:Receipt|null=null;
  let failReadback=false;
  const writes:Body[]=[];
  const unexpected:string[]=[];
  await page.addInitScript(language=>{
    for(const [key,value] of Object.entries({apiUrl:location.origin,token:"synthetic-only",version:"2.4.0",provider:"api",i18nextLng:language}))localStorage.setItem(key,value);
    localStorage.removeItem("campaign.replyFilters.v1:"+location.origin);
  },locale==="en"?"en-US":locale);
  await page.route("**/*",async route=>{
    const request=route.request(),url=new URL(request.url()),p=url.pathname;
    if(url.origin!==origin)return route.abort();
    const json=(data:unknown,status=200)=>route.fulfill({status,json:data});
    if(p==="/campaigns/"+campaignId+"/replies"&&request.method()==="POST"){
      const body=request.postDataJSON() as Body;
      writes.push(body);
      if(mode==="blocked"){
        await firstGate;
        return json({status:429,error:"Too Many Requests",response:{message:[{code:locale==="he"?"sender_protection_hold":"minimum_interval",...(locale==="he"?{}:{retryAfterSeconds:37}),message:"PRIVATE_SERVER_DIAGNOSTIC"}]}},429);
      }
      if(mode==="recipient-unverified")return json({code:"campaign_reply_recipient_unverified",message:"PRIVATE_SERVER_DIAGNOSTIC",retryable:false},409);
      if(mode==="uncertain")return json({code:"campaign_reply_unexpected_queue",message:"PRIVATE_SERVER_DIAGNOSTIC",retryable:false},409);
      if(mode==="malformed")return json({id:"unverified",messageId:"unverified"},201);
      if(mode==="accepted")return json({code:"campaign_reply_history_unconfirmed",providerAccepted:true,messageId:"synthetic-accepted-id",retryable:false},409);
      receipt={id:"recorded-reply",campaignId,phone,instanceId,messageId:"provider-reply",direction:"outbound",text:body.text,createdAt:"2026-12-29T10:06:00Z"};
      failReadback=true;
      return json(receipt,201);
    }
    if(request.method()!=="GET"){unexpected.push(request.method()+" "+p);return json({},409);}
    if(p==="/instance/fetchInstances")return json([{id:instanceId,name:"Synthetic sender"}]);
    if(p==="/campaigns/")return json({campaigns:[{id:campaignId,name:"Synthetic campaign"}]});
    if(p==="/campaigns/variable-fields")return json({fields:[]});
    if(p==="/campaigns/"+campaignId+"/replies"){
      if(failReadback)return json({message:"Synthetic readback unavailable"},503);
      return json({conversations:[{campaignId,phone,instanceId,name:"Synthetic person",language:"en",sentAt,
        optedOut:false,replied:true,replyEvidence:"attributed",outcomeStatusId:null,outcomeStatusName:null,
        outcomeLabelPending:false,replies:receipt?[inbound,receipt]:[inbound]}]});
    }
    if(p.endsWith("/history")){
      if(failReadback)return json({message:"Synthetic history unavailable"},503);
      return json({messages:[{id:"sent-campaign",sentAt,fromMe:true,messageType:"conversation",deletedAt:null,projection:{text:"Synthetic campaign message"},campaignStart:true},
        ...(receipt?[{id:receipt.messageId,sentAt:receipt.createdAt,fromMe:true,messageType:"conversation",deletedAt:null,projection:{text:receipt.text},campaignStart:false}]:[])],nextCursor:null});
    }
    if(p.endsWith("/outcome-statuses"))return json([]);
    if(p.endsWith("/outcome"))return json({current:null,effectiveCurrent:null,history:[],outcomeLabelPending:false});
    if(p.endsWith("/reply-variables"))return json({values:{},imported:{},timezoneKnown:true});
    if(p.startsWith("/campaigns/")||p.startsWith("/instance/")||p.startsWith("/chat/")||p.startsWith("/settings-template/"))return json({},404);
    return route.continue();
  });
  await page.setViewportSize({width:t.width,height:900});
  await page.goto("/manager/campaigns");
  await page.getByRole("complementary",{name:t.board}).getByRole("button",{name:/12025550154/}).click();
  const detail=page.getByRole("article",{name:t.detail});
  const group=detail.getByRole("group",{name:t.group,exact:true});
  const composer=group.getByRole("textbox",{name:t.write});
  const send=group.getByRole("button",{name:t.send,exact:true});
  const alert=group.getByRole("alert");
  await composer.fill(draft);
  // Two Enter events in the same browser task, before React's busy render,
  // must still issue at most one POST (the synchronous lock is independent).
  await composer.evaluate(el=>{
    el.focus();
    for(let i=0;i<2;i++)el.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  });
  await expect(group.getByRole("status")).toContainText(t.sending);
  await expect(send).toBeDisabled();
  await expect.poll(()=>writes.length).toBe(1);
  releaseFirst();
  await expect(alert).toContainText(t.blocked);
  if(locale==="he")await expect(alert).toContainText("השרת חסם את התשובה לפי הגנת המספר. השהיית קמפיין אינה כשלעצמה חסימה של תשובה מורשית; בדקו את השיחה ואת ראיות ההגנה בפועל. אין לעקוף את החסימה.");
  else{await expect(alert).toContainText(t.minimum);await expect(alert).toContainText(t.seconds);}
  await expect(alert).not.toContainText("PRIVATE_SERVER_DIAGNOSTIC");
  await expect(composer).toHaveValue(draft);
  await expect(composer).toBeFocused();
  await expect(send).toBeEnabled();
  await group.scrollIntoViewIfNeeded();
  await expect(alert).toBeInViewport();
  await expect(composer).toBeInViewport();
  await page.screenshot({path:"screenshots/manual-reply-rejected-"+locale+"-"+t.width+".png",animations:"disabled"});
  expect(writes).toEqual([{phone,instanceId,text:draft}]);

  async function checkUncertain(expectedCount:number){
    await expect(alert).toContainText(t.uncertain);
    await expect(composer).toHaveValue(draft);
    await expect(send).toBeDisabled();
    await expect(composer).toBeFocused();
    expect(writes).toHaveLength(expectedCount);
    await expect(group.getByRole("button",{name:t.verified,exact:true})).toHaveCount(0);
    await group.getByRole("button",{name:t.refresh,exact:true}).click();
    const verified=group.getByRole("button",{name:t.verified,exact:true});
    await expect(verified).toBeVisible();
    await expect(send).toBeDisabled(); // successful GET is not proof of no send
    expect(writes).toHaveLength(expectedCount);
    await group.scrollIntoViewIfNeeded();
    await expect(alert).toBeInViewport();
    await expect(composer).toBeInViewport();
    if(mode==="uncertain")await page.screenshot({path:"screenshots/manual-reply-uncertain-"+locale+"-"+t.width+".png",animations:"disabled"});
    await verified.click();
    await expect(alert).toHaveCount(0);
    await expect(send).toBeEnabled();
    await expect(composer).toHaveValue(draft);
    expect(writes).toHaveLength(expectedCount); // operator check only unlocks, never sends
  }
  // Exact typed identity rejection: known not sent, no automatic retry or
  // change of original recipient/sender. A refresh is required before another
  // explicit attempt but is not itself proof of a verified recipient.
  mode="recipient-unverified";
  await send.click();
  await expect(alert).toContainText(t.blocked);
  await expect(alert).toContainText(locale==="he"?"השרת לא הצליח לאמת בבטחה את הנמען המקורי. התשובה לא נשלחה. רעננו את השיחה ואמתו את הנמען המקורי לפני ניסיון נוסף; אין להחליף נמען או מספר שולח.":locale==="el"?"Ο διακομιστής δεν μπόρεσε να επαληθεύσει με ασφάλεια τον αρχικό παραλήπτη. Αυτή η απάντηση δεν στάλθηκε. Ανανεώστε τη συνομιλία και επαληθεύστε τον αρχικό παραλήπτη πριν προσπαθήσετε ξανά· μην αλλάξετε παραλήπτη ή αποστολέα.":"The server could not safely verify the original recipient. This reply was not sent. Refresh the conversation and verify the original recipient before trying again; do not switch recipient or sender.");
  await expect(alert).not.toContainText("PRIVATE_SERVER_DIAGNOSTIC");
  await expect(composer).toHaveValue(draft);
  await expect(send).toBeDisabled();
  expect(writes).toHaveLength(2);
  await expect(group.getByRole("button",{name:t.verified,exact:true})).toHaveCount(0);
  await group.getByRole("button",{name:t.refresh,exact:true}).click();
  await expect(send).toBeEnabled();
  expect(writes).toHaveLength(2);
  mode="uncertain";
  await send.click();
  await checkUncertain(3);
  let attempts=3;
  let finalDraft=draft;
  if(locale==="en"){
    mode="malformed";
    await send.click();
    await checkUncertain(++attempts); // HTTP 201 alone is not a verified reply
    mode="accepted";
    await send.click();
    await expect(alert).toContainText("Reply accepted; history needs review");
    await expect(composer).toHaveValue(draft);
    await expect(composer).not.toBeEditable();
    await expect(send).toBeDisabled();
    expect(writes).toHaveLength(++attempts);
    await group.getByRole("button",{name:t.refresh,exact:true}).click();
    const clear=group.getByRole("button",{name:"Clear accepted draft (no send)",exact:true});
    await expect(clear).toBeVisible();
    await expect(group.getByRole("button",{name:t.verified,exact:true})).toHaveCount(0);
    await expect(send).toBeDisabled();
    await group.scrollIntoViewIfNeeded();
    await expect(alert).toBeInViewport();
    await page.screenshot({path:"screenshots/manual-reply-accepted-lock-en-1280.png",animations:"disabled"});
    await clear.click();
    await expect(composer).toHaveValue("");
    await expect(send).toBeDisabled();
    expect(writes).toHaveLength(attempts);
    finalDraft=draft+" - a different new message";
    await composer.fill(finalDraft);
  }
  mode="recorded";
  await send.click();
  await expect(alert).toContainText(t.recordedRefresh);
  await expect(composer).toHaveValue("");
  await expect(send).toBeDisabled();
  expect(writes).toHaveLength(++attempts);
  await group.scrollIntoViewIfNeeded();
  await expect(alert).toBeInViewport();
  await page.screenshot({path:"screenshots/manual-reply-recorded-refresh-"+locale+"-"+t.width+".png",animations:"disabled"});
  failReadback=false;
  await group.getByRole("button",{name:t.refresh,exact:true}).click();
  await expect(group.getByRole("status")).toContainText(t.recorded);
  await expect(detail.getByRole("log")).toContainText(finalDraft);
  await expect(composer).toHaveValue("");
  await expect(send).toBeDisabled();
  expect(writes).toHaveLength(attempts);
  expect(writes.every(body=>body.phone===phone&&body.instanceId===instanceId)).toBe(true);
  expect(writes.slice(0,-1).every(body=>body.text===draft)).toBe(true);
  expect(writes.at(-1)?.text).toBe(finalDraft);
  expect(unexpected).toEqual([]);
});
