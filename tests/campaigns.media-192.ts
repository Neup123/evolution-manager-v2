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
  await expect(kind.locator("option[value=image]")).toBeEnabled();
  await expect(kind.locator("option[value=video]")).toBeEnabled();
  await expect(kind.locator("option[value=document]")).toBeEnabled();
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
    await expect(selector.locator("option[value=image]")).toBeDisabled();
    await expect(page.locator("section[dir]").first()).toHaveAttribute("dir",dir);
    await selector.scrollIntoViewIfNeeded();
    expect((await selector.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({path:"screenshots/campaign-media-192-"+locale+".png",fullPage:false});
  }
  expect(unexpected).toEqual([]);expect(uploads).toBe(1);expect(writes).toBe(1);
});
