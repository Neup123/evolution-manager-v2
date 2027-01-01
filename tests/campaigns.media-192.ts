import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { readCampaignMediaPolicy, sameCampaignTemplateMedia, validCampaignMessageTemplate } from "../src/lib/campaign-media";

// One synthetic browser smoke. No live API, WhatsApp, provider upload, start,
// recipient import or transport. The actual upload endpoint is mocked here;
// its native validation/persistence remains the API builder's responsibility.
test("campaign media preparation: bounded upload, localized draft and held delivery",async({page})=>{
  test.setTimeout(60_000);
  const bytes=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==","base64");
  const reference={id:"10000000-0000-4000-8000-000000000192",type:"image",mimeType:"image/png",
    fileName:"synthetic-192.png",sizeBytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
  const policy={uploadAvailable:true,dispatchAvailable:false,types:{
    image:{maxBytes:8388608,mimeTypes:["image/jpeg","image/png"],extensions:[".jpg",".jpeg",".png"]},
    video:{maxBytes:16777216,mimeTypes:["video/mp4"],extensions:[".mp4"]},
    document:{maxBytes:16777216,mimeTypes:["application/pdf"],extensions:[".pdf"]},
  }};
  const checkedPolicy=readCampaignMediaPolicy(policy);
  expect(checkedPolicy).toBeDefined();
  const image={text:"Caption",type:"image" as const,media:reference as {id:string;type:"image";mimeType:string;fileName:string;sizeBytes:number;sha256:string}};
  const video={text:"Caption",type:"video" as const,media:{...image.media,type:"video" as const,mimeType:"video/mp4",fileName:"synthetic.mp4"}};
  const document={text:"Caption",type:"document" as const,media:{...image.media,type:"document" as const,mimeType:"application/pdf",fileName:"synthetic.pdf"}};
  expect([image,video,document].every(template=>validCampaignMessageTemplate(template,checkedPolicy))).toBe(true);
  expect(validCampaignMessageTemplate(image,undefined)).toBe(false);
  expect(validCampaignMessageTemplate({...image,text:"x".repeat(1025)},checkedPolicy)).toBe(false);
  expect(validCampaignMessageTemplate({...image,linkPreview:true},checkedPolicy)).toBe(false);
  expect(validCampaignMessageTemplate({...image,buttons:[{id:"x",label:"x"}]},checkedPolicy)).toBe(false);
  expect(validCampaignMessageTemplate({...image,media:{...image.media,mimeType:"image/svg+xml"}},checkedPolicy)).toBe(false);
  expect(sameCampaignTemplateMedia(image,{...image,text:"Future caption"})).toBe(true);
  expect(sameCampaignTemplateMedia(image,{...image,media:{...image.media,sha256:"f".repeat(64)}})).toBe(false);
  const defaults={en:{text:"To opt out, reply STOP.",keyword:"STOP"},he:{text:"להסרה השיבו הסר.",keyword:"הסר"},el:{text:"Για εξαίρεση, απαντήστε ΔΙΑΚΟΠΗ.",keyword:"ΔΙΑΚΟΠΗ"}};
  const fields=[{name:"contact.pushName",defaultAllowed:true,model:"Contact",field:"pushName",group:"recipient",
    label:{en:"WhatsApp name",he:"שם בוואטסאפ",el:"Όνομα WhatsApp"},example:{en:"Synthetic guest",he:"דוגמה",el:"Δοκιμή"}}];
  let uploads=0,metadataReads=0,writes=0,policyReady=true;
  let saved:Record<string,unknown>|null=null;
  const unexpected:string[]=[];
  const base=process.env.PLAYWRIGHT_TEST_BASE_URL??"http://127.0.0.1:4173";
  const origin=new URL(base).origin;
  await page.setViewportSize({width:1280,height:900});
  await page.addInitScript(()=>{
    localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");
    localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");
    if(!localStorage.getItem("i18nextLng"))localStorage.setItem("i18nextLng","en-US");
  });
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url()),path=url.pathname,method=route.request().method();
    if(url.origin!==origin){unexpected.push("external "+method);return route.abort();}
    if(path==="/instance/fetchInstances"&&method==="GET")return route.fulfill({json:[]});
    if(path==="/campaigns/media/policy"&&method==="GET")return route.fulfill({json:{...policy,uploadAvailable:policyReady}});
    if(path==="/campaigns/media"&&method==="POST"){
      uploads++;
      expect(route.request().headers()["content-type"]).toContain("multipart/form-data");
      return route.fulfill({status:201,json:{media:reference}});
    }
    if(path==="/campaigns/media/"+reference.id&&method==="GET"){metadataReads++;return route.fulfill({json:{media:reference}});}
    if(path==="/campaigns/create"&&method==="POST"){
      writes++;
      const draft=route.request().postDataJSON();
      expect(draft.templates.en).toEqual({text:"Synthetic caption {{contact.pushName}}\nTo opt out, reply STOP.",type:"image",media:reference});
      expect(draft.templates.he).toEqual({text:"הודעת טקסט לדוגמה"});
      expect(JSON.stringify(draft)).not.toContain("blob:");
      expect(JSON.stringify(draft)).not.toContain(bytes.toString("base64"));
      saved={...draft,id:"synthetic-media-192"};
      return route.fulfill({status:201,json:{id:"synthetic-media-192"}});
    }
    if(path==="/campaigns/synthetic-media-192"&&method==="GET"&&saved)return route.fulfill({json:saved});
    if(path==="/campaigns/"&&method==="GET")return route.fulfill({json:{campaigns:saved?[{id:"synthetic-media-192",name:"Synthetic media draft",state:"draft"}]:[]}});
    if(path.endsWith("/replies")&&method==="GET")return route.fulfill({json:{conversations:[]}});
    if(path==="/campaigns/opt-out-line-defaults"&&method==="GET")return route.fulfill({json:defaults});
    if(path==="/campaigns/variable-fields"&&method==="GET")return route.fulfill({json:{fields}});
    if(path.startsWith("/campaigns/")||!["GET","HEAD"].includes(method)){
      unexpected.push(method+" "+path);return route.fulfill({status:405,json:{message:"Synthetic smoke: not authorized"}});
    }
    return route.fallback();
  });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const creation=page.getByRole("region",{name:"Campaign creation draft"});
  const kind=creation.getByRole("combobox",{name:"Message type (en)"});
  await expect(kind).toHaveValue("text");
  expect(await kind.locator("option[value=image]").evaluate(option=>(option as HTMLOptionElement).disabled)).toBe(false);
  expect(await kind.locator("option[value=video]").evaluate(option=>(option as HTMLOptionElement).disabled)).toBe(false);
  expect(await kind.locator("option[value=document]").evaluate(option=>(option as HTMLOptionElement).disabled)).toBe(false);
  await expect(creation.getByLabel("Request link preview (en)",{exact:true})).toBeEnabled();
  await kind.selectOption("image");
  await expect(creation.getByLabel("Request link preview (en)",{exact:true})).toBeDisabled();
  await expect(creation.getByLabel("Caption",{exact:true})).toHaveAttribute("maxlength","1024");
  await expect(creation.locator("[data-campaign-media-availability]")).toContainText("Media campaign sending is not enabled");
  const file=creation.getByLabel("Choose media file (en)",{exact:true});
  await file.setInputFiles({name:"synthetic-wrong.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4")});
  await expect(creation.locator("[data-campaign-media-fields]").getByRole("alert")).toContainText("not allowed");
  expect(uploads).toBe(0);
  await creation.getByRole("button",{name:"Cancel selected file",exact:true}).click();
  const selected={name:reference.fileName,mimeType:reference.mimeType,buffer:bytes};
  await file.setInputFiles(selected);
  await expect(creation.locator("[data-campaign-local-file-preview]")).toBeVisible();
  expect(uploads).toBe(0);
  expect(await page.evaluate(()=>sessionStorage.getItem("campaign.creationDraft.v1"))).not.toContain("blob:");
  await creation.getByRole("button",{name:"Cancel selected file",exact:true}).click();
  await expect(creation.locator("[data-campaign-local-file-preview]")).toHaveCount(0);
  expect(uploads).toBe(0);
  await file.setInputFiles(selected);
  await creation.getByRole("button",{name:"Upload and verify file",exact:true}).click();
  await expect(creation.getByText("File verified and attached to this language's unsaved draft.",{exact:true})).toBeVisible();
  expect(uploads).toBe(1);expect(metadataReads).toBe(1);
  await creation.getByLabel("Caption",{exact:true}).fill("Synthetic caption {{contact.pushName}}\nTo opt out, reply STOP.");
  const bubble=creation.locator('aside[aria-label="Message preview"]');
  await expect(bubble.getByText("To opt out, reply STOP.",{exact:true})).toHaveCount(1);
  await expect(bubble.getByText(reference.fileName,{exact:true})).toBeVisible();
  await creation.locator("[data-campaign-media-fields]").scrollIntoViewIfNeeded();
  await page.screenshot({path:"screenshots/campaign-media-192-en.png",fullPage:false});
  await creation.getByLabel("Add language code",{exact:true}).fill("he");
  await creation.getByRole("button",{name:"Add language",exact:true}).click();
  await expect(creation.getByRole("combobox",{name:"Message type (he)"})).toHaveValue("text");
  await creation.getByLabel("Message template",{exact:true}).fill("הודעת טקסט לדוגמה");
  await creation.locator("label").filter({hasText:/^Template language/}).locator("select").selectOption("en");
  await expect(kind).toHaveValue("image");
  await expect(creation.locator("[data-campaign-media-fields]").getByText(reference.fileName,{exact:true})).toBeVisible();
  await creation.getByLabel("Campaign name",{exact:true}).fill("Synthetic media draft");
  await creation.getByLabel("Daily cap per number",{exact:true}).fill("12");
  await creation.getByLabel("Cross-campaign cooldown (days)",{exact:true}).fill("7");
  await creation.getByRole("button",{name:"Save campaign",exact:true}).click();
  await expect(creation.getByText("Media campaign sending is not enabled. This is a saved draft only.",{exact:false})).toBeVisible();
  expect(writes).toBe(1);expect(uploads).toBe(1);expect(metadataReads).toBe(2);

  // Two representative localized view cells, not a full device matrix.
  // An unavailable upload policy is deliberately fail-closed in both.
  policyReady=false;
  for(const [locale,width,nav,region,label,dir] of [
    ["he",360,"יצירת קמפיין","טיוטת קמפיין","סוג הודעה (en)","rtl"],
    ["el",768,"Δημιουργία καμπάνιας","Πρόχειρο καμπάνιας","Τύπος μηνύματος (en)","ltr"],
  ] as const){
    await page.evaluate(lang=>{localStorage.setItem("i18nextLng",lang);},locale);
    await page.setViewportSize({width,height:900});
    await page.reload();
    await page.getByRole("button",{name:nav,exact:true}).click();
    const view=page.getByRole("region",{name:region,exact:true}),selector=view.getByRole("combobox",{name:label,exact:true});
    await expect(selector).toHaveValue("text");
    expect(await selector.locator("option[value=image]").evaluate(option=>(option as HTMLOptionElement).disabled)).toBe(true);
    await expect(page.locator("section[dir]").first()).toHaveAttribute("dir",dir);
    await selector.scrollIntoViewIfNeeded();
    expect((await selector.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({path:"screenshots/campaign-media-192-"+locale+".png",fullPage:false});
  }
  expect(unexpected).toEqual([]);expect(uploads).toBe(1);expect(writes).toBe(1);
});


// A separate tiny next-slice smoke. The only POST is a synthetic capacity
// rejection; reviewing a saved original uses local hashing and metadata GET.
test("campaign media original review: immutable stored file and capacity",async({page})=>{
  test.setTimeout(45_000);
  const bytes=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==","base64");
  const reference={id:"10000000-0000-4000-8000-000000000193",type:"image",mimeType:"image/png",
    fileName:"synthetic-original.png",sizeBytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
  const capacity={maxBytes:1048576,maxAssets:1,usedBytes:1048576,assetCount:1,newAssetsAvailable:false};
  const policy={uploadAvailable:true,dispatchAvailable:false,storageCapacity:capacity,types:{
    image:{maxBytes:8388608,mimeTypes:["image/jpeg","image/png"],extensions:[".jpg",".jpeg",".png"]},
    video:{maxBytes:16777216,mimeTypes:["video/mp4"],extensions:[".mp4"]},
    document:{maxBytes:16777216,mimeTypes:["application/pdf"],extensions:[".pdf"]},
  }};
  expect(readCampaignMediaPolicy(policy)?.storageCapacity).toEqual(capacity);
  expect(readCampaignMediaPolicy({...policy,storageCapacity:{...capacity,newAssetsAvailable:true}})).toBeUndefined();
  expect(readCampaignMediaPolicy({...policy,storageCapacity:{...capacity,usedBytes:capacity.maxBytes+1}})?.storageCapacity?.newAssetsAvailable).toBe(false);
  expect(readCampaignMediaPolicy({...policy,uploadAvailable:false,storageCapacity:null})?.storageCapacity).toBeNull();
  expect(readCampaignMediaPolicy({...policy,storageCapacity:null})).toBeUndefined();

  const id="synthetic-media-review";
  const definition={id,name:"Synthetic existing media",contentRevision:"synthetic-media-revision-one",
    editability:{editable:false,contentEditable:true,reason:"sealed-after-start",lockedOutcomeStatusIds:[]},
    sendingWindow:{startHour:9,endHour:22},defaultDailyCap:12,cooldownDays:7,
    audience:{sources:["imported"],combine:"OR"},participatingInstances:"all",
    fallbackLanguage:"en",routingRules:[],optOutKeywords:{},optOutLines:{},variableDefaults:{},
    templates:{en:{text:"Existing synthetic caption",type:"image",media:reference}}};
  const defaults={en:{text:"To opt out, reply STOP.",keyword:"STOP"}};
  const unexpected:string[]=[];
  let metadataReads=0;
  let rejectedUploads=0;
  let metadataAvailable=true;
  const origin=new URL(process.env.PLAYWRIGHT_TEST_BASE_URL??"http://127.0.0.1:4173").origin;
  await page.setViewportSize({width:1280,height:900});
  await page.addInitScript(()=>{
    localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");
    localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");
  });
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    const method=route.request().method();
    const path=url.pathname;
    if(url.origin!==origin){unexpected.push("external "+method);return route.abort();}
    if(path==="/instance/fetchInstances"&&method==="GET")return route.fulfill({json:[]});
    if(path==="/campaigns/media/policy"&&method==="GET")return route.fulfill({json:policy});
    if(path==="/campaigns/media/"+reference.id&&method==="GET"){
      metadataReads++;
      return metadataAvailable?route.fulfill({json:{media:reference}}):route.fulfill({status:404,json:{message:"Synthetic unavailable"}});
    }
    if(path==="/campaigns/media"&&method==="POST"){
      rejectedUploads++;
      expect(route.request().headers()["content-type"]).toContain("multipart/form-data");
      return route.fulfill({status:507,json:{reason:"campaign_media_capacity_reached",message:"Campaign media storage capacity reached"}});
    }
    if(path==="/campaigns/"&&method==="GET")return route.fulfill({json:{campaigns:[{id,name:definition.name,state:"running"}]}});
    if(path==="/campaigns/"+id&&method==="GET")return route.fulfill({json:definition});
    if(path.endsWith("/replies")&&method==="GET")return route.fulfill({json:{conversations:[]}});
    if(path.endsWith("/senders")&&method==="GET")return route.fulfill({json:{senders:[]}});
    if(path==="/campaigns/variable-fields"&&method==="GET")return route.fulfill({json:{fields:[]}});
    if(path==="/campaigns/opt-out-line-defaults"&&method==="GET")return route.fulfill({json:defaults});
    if(!["GET","HEAD"].includes(method)||path.startsWith("/campaigns/media/")){
      unexpected.push(method+" "+path);return route.fulfill({status:405,json:{message:"No synthetic effect"}});
    }
    if(path.startsWith("/campaigns/"))return route.fulfill({json:[]});
    return route.fallback();
  });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Manage campaigns",exact:true}).click();
  const management=page.getByRole("region",{name:"Manage campaigns",exact:true});
  await management.getByRole("combobox",{name:"Campaign",exact:true}).selectOption(id);
  const edit=management.getByRole("button",{name:"Edit text for future sends",exact:true});
  await edit.click();
  const editor=management.getByRole("region",{name:"Edit text for future sends",exact:true});
  await expect(editor.getByRole("textbox",{name:"Caption (en)",exact:true})).toBeEditable();
  await expect(editor.getByText("The media file is immutable after start.",{exact:false})).toBeVisible();
  await expect(editor.getByLabel("Choose media file (en)",{exact:true})).toHaveCount(0);
  await expect(editor.locator("[data-campaign-media-fields]").getByText("Stored file reference. File content is not reloaded here",{exact:false})).toBeVisible();
  await expect(editor.locator("[data-campaign-media-storage-capacity]")).toContainText("New files cannot be added");
  const review=editor.locator("[data-campaign-original-file-review]");
  const input=review.getByLabel("Review original file (local only) (en)",{exact:true});
  const wrong=Buffer.from(bytes);
  wrong[wrong.length-1]^=1;
  await input.setInputFiles({name:reference.fileName,mimeType:reference.mimeType,buffer:wrong});
  await expect(review.getByRole("alert")).toContainText("does not exactly match");
  await expect(review.locator("[data-campaign-local-file-preview]")).toHaveCount(0);
  expect(metadataReads).toBe(0);
  const original={name:reference.fileName,mimeType:reference.mimeType,buffer:bytes};
  await input.setInputFiles(original);
  await expect(review.getByText("The original file matches the stored reference.",{exact:false})).toBeVisible();
  await expect(review.locator("[data-campaign-local-file-preview]")).toBeVisible();
  expect(metadataReads).toBe(1);expect(rejectedUploads).toBe(0);
  await review.scrollIntoViewIfNeeded();
  await page.screenshot({path:"screenshots/campaign-media-192-original-review.png"});
  await review.getByRole("button",{name:"Clear local review",exact:true}).click();
  await expect(review.locator("[data-campaign-local-file-preview]")).toHaveCount(0);
  metadataAvailable=false;
  await input.setInputFiles(original);
  await expect(review.getByRole("alert")).toContainText("could not be verified against fresh stored metadata");
  await expect(review.locator("[data-campaign-local-file-preview]")).toHaveCount(0);
  expect(metadataReads).toBe(2);
  metadataAvailable=true;
  await input.setInputFiles(original);
  await expect(review.getByText("The original file matches the stored reference.",{exact:false})).toBeVisible();
  await editor.getByRole("button",{name:"Close text editor",exact:true}).click();
  await edit.click();
  await expect(review.locator("[data-campaign-local-file-preview]")).toHaveCount(0);
  expect(metadataReads).toBe(3);expect(rejectedUploads).toBe(0);
  await editor.getByRole("button",{name:"Close text editor",exact:true}).click();

  // Full capacity is advisory for file selection because exact dedup can still
  // succeed. A known 507 rejection never attaches a new reference.
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft",exact:true});
  const type=draft.getByRole("combobox",{name:"Message type (en)",exact:true});
  await expect(type).toHaveValue("text");
  await expect.poll(()=>type.locator("option[value=image]").evaluate(option=>(option as HTMLOptionElement).disabled)).toBe(false);
  await type.selectOption("image");
  await expect(draft.locator("[data-campaign-media-storage-capacity]")).toContainText("An exact previously stored file may still be reused");
  await draft.getByLabel("Choose media file (en)",{exact:true}).setInputFiles({...original,name:"synthetic-new.png"});
  await draft.getByRole("button",{name:"Upload and verify file",exact:true}).click();
  await expect(draft.locator("[data-campaign-media-fields]").getByRole("alert")).toContainText("media storage capacity has been reached");
  await expect(draft.locator("[data-campaign-media-fields]").getByText("No verified file is attached yet.",{exact:true})).toBeVisible();
  expect(rejectedUploads).toBe(1);expect(metadataReads).toBe(3);
  await draft.getByRole("button",{name:"Cancel selected file",exact:true}).click();
  await expect(draft.locator("[data-campaign-local-file-preview]")).toHaveCount(0);
  expect(unexpected).toEqual([]);
});


// Intentional hypothetical available marker tests presentation only. The real
// source remains default-off; no activation action or provider call is present.
test("campaign media planning readiness: explicit gate and no rendered captions",async({page})=>{
  test.setTimeout(30_000);
  const policy={uploadAvailable:true,dispatchAvailable:true,storageCapacity:{
    maxBytes:1048576,maxAssets:10,usedBytes:100,assetCount:1,newAssetsAvailable:true,
  },types:{
    image:{maxBytes:8388608,mimeTypes:["image/jpeg","image/png"],extensions:[".jpg",".jpeg",".png"]},
    video:{maxBytes:16777216,mimeTypes:["video/mp4"],extensions:[".mp4"]},
    document:{maxBytes:16777216,mimeTypes:["application/pdf"],extensions:[".pdf"]},
  }};
  const campaigns=[
    {id:"synthetic-media-available",name:"Synthetic available marker",state:"draft"},
    {id:"synthetic-media-held",name:"Synthetic held marker",state:"draft"},
    {id:"synthetic-media-invalid",name:"Synthetic invalid reference",state:"draft"},
  ];
  const unexpected:string[]=[];
  const origin=new URL(process.env.PLAYWRIGHT_TEST_BASE_URL??"http://127.0.0.1:4173").origin;
  await page.addInitScript(()=>{
    localStorage.setItem("apiUrl",location.origin);localStorage.setItem("token","test-only");
    localStorage.setItem("version","2.4.0");localStorage.setItem("provider","api");localStorage.setItem("i18nextLng","en-US");
  });
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    const method=route.request().method();
    const path=url.pathname;
    if(url.origin!==origin){unexpected.push("external "+method);return route.abort();}
    if(!["GET","HEAD"].includes(method)){unexpected.push(method+" "+path);return route.fulfill({status:405,json:{message:"No synthetic effect"}});}
    if(path==="/instance/fetchInstances")return route.fulfill({json:[]});
    if(path==="/campaigns/")return route.fulfill({json:{campaigns}});
    if(path==="/campaigns/media/policy")return route.fulfill({json:policy});
    if(path==="/campaigns/variable-fields")return route.fulfill({json:{fields:[]}});
    if(path==="/campaigns/synthetic-media-invalid/preview")return route.fulfill({status:409,json:{reason:"invalid_media_reference",message:"Raw server detail is not user copy"}});
    if(path==="/campaigns/synthetic-media-available/preview"||path==="/campaigns/synthetic-media-held/preview")
      return route.fulfill({json:{asOf:"2027-01-01T10:00:00Z",recipientCount:0,assignedCount:0,assignments:[],
        mediaDispatchAvailable:path.includes("available"),mediaPreviewIssues:[],variableSources:{}}});
    if(campaigns.some(c=>path==="/campaigns/"+c.id))return route.fulfill({json:{sendingWindow:{startHour:9,endHour:22}}});
    if(path.endsWith("/replies"))return route.fulfill({json:{conversations:[]}});
    if(path.startsWith("/campaigns/"))return route.fulfill({json:[]});
    return route.fallback();
  });
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Planning preview",exact:true}).click();
  const planning=page.getByRole("region",{name:"Planning preview",exact:true});
  const picker=planning.getByRole("combobox",{name:"Preview campaign",exact:true});
  const available=planning.locator("[data-media-planning-policy-available]");
  const held=planning.locator("[data-media-planning-held]");
  const untested=planning.locator("[data-media-planning-no-rendered-captions]");
  await expect(available).toContainText("Planning is not permission to start or resume.");
  await expect(untested).toContainText("recipient-specific captions have not been verified here.");
  await expect(held).toHaveCount(0);
  await expect(planning.getByRole("button",{name:/^(Start|Resume)/})).toHaveCount(0);
  await picker.selectOption("synthetic-media-held");
  await expect(held).toContainText("Media campaign sending is not enabled or verified.");
  await expect(untested).toBeVisible();
  await expect(available).toHaveCount(0);
  await picker.selectOption("synthetic-media-invalid");
  await expect(planning.getByRole("alert")).toContainText("A saved media file reference is invalid or unavailable.");
  await expect(planning).not.toContainText("Raw server detail is not user copy");
  await expect(available).toHaveCount(0);await expect(held).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
