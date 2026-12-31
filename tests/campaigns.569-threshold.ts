import { expect, test, type Locator, type Page } from "@playwright/test";

// One focused synthetic save/readback journey for the shared threshold inputs.
// No provider, real campaign/phone, release action, dispatch change or live send.
type Body=Record<string,unknown>;
type TemplateRow={id:string;name:string;settings:Body;createdAt:string;updatedAt:string};
const stamp="2027-01-03T00:00:00Z";
const defaults={en:{text:"To opt out, reply STOP.",keyword:"STOP"},he:{text:"להסרה, השיבו הסר.",keyword:"הסר"},el:{text:"Για εξαίρεση, απαντήστε παύση.",keyword:"παύση"}};
const draftBase={
  name:"Synthetic legacy threshold",defaultDailyCap:10,cooldownDays:14,fallbackLanguage:"en",
  templates:{en:{text:"Synthetic archived draft text"}},variableDefaults:{},audience:{sources:["imported"],combine:"OR"},
  participatingInstances:"all",routingRules:[],optOutKeywords:{},editability:{editable:true,reason:null,lockedOutcomeStatusIds:[]},
};
const own=(x:unknown,key:string)=>!!x&&typeof x==="object"&&Object.prototype.hasOwnProperty.call(x,key);
const policy=(row:TemplateRow)=>row.settings.campaigns as {dailyCap?:number;optOutPausePercent?:unknown};
const templateField="Pause number at opt-out percentage",campaignField="Opt-out pause threshold (%)";
const thresholdError="Enter a percentage greater than 0 and at most 100";
const help=(scope:Locator)=>scope.locator("[data-optout-threshold-help]");
function fixtureTemplate(row:TemplateRow){return {id:row.id,name:row.name,settings:row.settings,createdAt:row.createdAt,updatedAt:row.updatedAt};}

async function setup(page:Page, baseURL:string){
  const origin=new URL(baseURL).origin;
  const templates:TemplateRow[]=[{id:"legacy-number-template",name:"Synthetic invalid number setting",createdAt:stamp,updatedAt:stamp,
    settings:{campaigns:{allowed:false,region:"",languages:[],dailyCap:4,optOutPausePercent:"5"},localReadTtlSeconds:null,localReadTtlOverrides:null,
      automationSafety:null,mistakesGenerator:null}}];
  const campaigns=new Map<string,Body>([["legacy-null",{id:"legacy-null",...draftBase,optOutPausePercent:null}]]);
  const writes:{path:string;body:Body}[]=[],unexpected:string[]=[];
  let scopedResponseMismatch=false;
  await page.addInitScript(()=>{
    for(const [key,value] of Object.entries({apiUrl:location.origin,token:"synthetic-threshold-fixture",version:"2.4.0",provider:"api"}))localStorage.setItem(key,value);
    if(!localStorage.getItem("i18nextLng"))localStorage.setItem("i18nextLng","en-US");
  });
  await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
    if(url.origin!==origin)return route.abort();
    const json=(data:unknown,status=200)=>route.fulfill({status,json:data});
    if(p==="/instance/fetchInstances"&&m==="GET")return json([]);
    if(p==="/settings-template/list"&&m==="GET")return json(templates.map(fixtureTemplate));
    if(p==="/settings-template/create"&&m==="POST"){
      const body=req.postDataJSON() as Body;writes.push({path:p,body});
      const row={id:"created-number-template",name:String(body.name),settings:body.settings as Body,createdAt:stamp,updatedAt:stamp};
      templates.push(row);return json(fixtureTemplate(row),201);
    }
    if(p==="/settings-template/edit"&&m==="POST"){
      const body=req.postDataJSON() as Body;writes.push({path:p,body});
      const row=templates.find(r=>r.id===body.templateId);if(!row)return json({},404);
      if(typeof body.name==="string")row.name=body.name;
      if(body.settings&&typeof body.settings==="object")row.settings=body.settings as Body;
      return json(fixtureTemplate(row));
    }
    if(p==="/campaigns/"&&m==="GET")return json({campaigns:[...campaigns].map(([id,d])=>({id,name:d.name,state:"draft"}))});
    if(p==="/campaigns/variable-fields"&&m==="GET")return json({fields:[]});
    if(p==="/campaigns/opt-out-line-defaults"&&m==="GET")return json(defaults);
    if(p==="/campaigns/create"&&m==="POST"){
      const body=req.postDataJSON() as Body;writes.push({path:p,body});
      const saved={...body,id:"created-campaign",editability:{editable:true,reason:null,lockedOutcomeStatusIds:[]}};
      campaigns.set("created-campaign",saved);return json(saved,201);
    }
    if(p==="/campaigns/operator/sender-protection"&&m==="GET"){
      const campaignId=url.searchParams.get("campaignId");
      return json({...(campaignId?{campaignId:scopedResponseMismatch?"different":campaignId}:{}),
        numbers:[
          {instanceId:"synthetic-evidence-hold",name:"Synthetic evidence hold",decision:"hold",reason:"unmatched_suppression",
            numberThreshold:5,numberThresholdSource:"default",threshold:campaignId?2:5,thresholdSource:campaignId?"campaign":"default",unmatchedSuppressions:2},
          {instanceId:"synthetic-invalid",name:"Synthetic invalid threshold",decision:"hold",reason:"invalid_threshold",
            numberThreshold:null,numberThresholdSource:null,threshold:null,thresholdSource:null},
          {instanceId:"synthetic-measured",name:"Synthetic measured crossing",decision:"paused",reason:"threshold_crossed",
            numberThreshold:5,numberThresholdSource:"default",threshold:campaignId?2:5,thresholdSource:campaignId?"campaign":"default",
            numerator:1,denominator:10}
        ]});
    }
    if(p==="/campaigns/operator/follow-ups"&&m==="GET")return json([]);
    if(p.startsWith("/campaigns/")){
      const parts=p.split("/"),id=parts[2],saved=campaigns.get(id);
      // The old neutral initialization endpoint is intercepted only for backwards fixture compatibility;
      // it must not be used by the current ordinary reply-list fetch.
      if(p.endsWith("/initialize-outcomes")){unexpected.push(m+" "+p);return json({},409);}
      if(m==="GET"){
        if(p.endsWith("/replies"))return json({conversations:[]});
        if(p.endsWith("/senders"))return json({senders:[]});
        if(p.endsWith("/outcome-statuses"))return json([{id:"pending",name:"Pending",color:"#64748b",countsAsSuccess:false}]);
        if(parts.length===3&&saved)return json(saved);
        return json({},404);
      }
      if(m==="PATCH"&&parts.length===3&&saved){
        const body=req.postDataJSON() as Body;writes.push({path:p,body});
        for(const [k,v] of Object.entries(body)){if(v===null)delete saved[k];else saved[k]=v;}
        return json({id});
      }
      unexpected.push(m+" "+p);return json({},409);
    }
    if(p.startsWith("/instance/")||p.startsWith("/settings-template/")||p.startsWith("/chat/")||m!=="GET"){
      if(m!=="GET")unexpected.push(m+" "+p);
      return json({},404);
    }
    return route.continue();
  });
  return {templates,campaigns,writes,unexpected,mismatch:()=>{scopedResponseMismatch=true;}};
}

test("Evolution 5.6.9 threshold: synthetic default and explicit save/readback",async({page,baseURL})=>{
  test.setTimeout(180000);
  const f=await setup(page,baseURL??"http://127.0.0.1:4173");
  const templateDialog=(creating=false)=>page.getByRole("dialog",{name:creating?"New template":"Edit template",exact:true});
  const templateEdit=async(name:string)=>{
    await page.locator("article").filter({has:page.getByRole("heading",{name,exact:true})}).getByRole("button",{name:"Edit",exact:true}).click();
    const dialog=templateDialog();await expect(dialog).toBeVisible();return dialog;
  };
  const saveNumber=async(dialog:Locator)=>{
    await dialog.getByRole("button",{name:"Save template",exact:true}).click();await expect(dialog).toBeHidden();
  };
  const campaignSave=(manage:Locator)=>manage.getByRole("button",{name:"Save changes",exact:true});
  const editDraft=async(manage:Locator)=>{
    await manage.getByRole("button",{name:"Edit draft",exact:true}).click();
    await expect(manage.getByLabel(campaignField,{exact:true})).toBeVisible();
  };
  await test.step("Number template: blank stays omitted, invalid cannot become blank, explicit preserved and cleared",async()=>{
    await page.goto("/manager/settings-templates");
    await page.getByRole("button",{name:"New template",exact:true}).click();
    let dialog=templateDialog(true);
    await dialog.getByLabel("Template name",{exact:true}).fill("Synthetic threshold rule");
    await dialog.getByRole("switch",{name:"Configure campaign number policy",exact:true}).click();
    await dialog.getByRole("switch",{name:"Allow campaigns to use this number",exact:true}).click();
    let field=dialog.getByLabel(templateField,{exact:true});
    await expect(field).toHaveValue("");await expect(field).toHaveAttribute("placeholder","Default 5%");
    await expect(help(dialog)).toContainText("Leave blank to use the 5% default.");
    await field.fill("0");await dialog.getByRole("button",{name:"Save template",exact:true}).click();
    await expect(dialog.getByText(thresholdError,{exact:true})).toBeVisible();
    expect(f.writes).toHaveLength(0);
    await field.fill("");await saveNumber(dialog);
    const created=f.templates.find(t=>t.id==="created-number-template")!;
    expect(f.writes).toHaveLength(1);expect(own(policy(created),"optOutPausePercent")).toBe(false);
    expect(created.name).toBe("Synthetic threshold rule");
    dialog=await templateEdit(created.name);field=dialog.getByLabel(templateField,{exact:true});
    await expect(field).toHaveValue("");await field.fill("3,5");await saveNumber(dialog);
    expect(policy(created).optOutPausePercent).toBe(3.5);
    dialog=await templateEdit(created.name);field=dialog.getByLabel(templateField,{exact:true});
    await expect(field).toHaveValue("3.5");
    // Editing another field in the same policy cannot replace an explicit value with default.
    await dialog.getByLabel("Number cold-opening cap (optional)",{exact:true}).fill("12");await saveNumber(dialog);
    expect(policy(created)).toMatchObject({dailyCap:12,optOutPausePercent:3.5});
    dialog=await templateEdit(created.name);field=dialog.getByLabel(templateField,{exact:true});
    await field.fill("101");await dialog.getByRole("button",{name:"Save template",exact:true}).click();
    await expect(dialog.getByText(thresholdError,{exact:true})).toBeVisible();expect(f.writes).toHaveLength(3);
    await field.fill("");await saveNumber(dialog);
    expect(own(policy(created),"optOutPausePercent")).toBe(false);expect(policy(created).dailyCap).toBe(12);
    dialog=await templateEdit(created.name);await expect(dialog.getByLabel(templateField,{exact:true})).toHaveValue("");
    await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
    const legacy=f.templates.find(t=>t.id==="legacy-number-template")!;
    dialog=await templateEdit(legacy.name);field=dialog.getByLabel(templateField,{exact:true});
    await expect(field).toHaveValue("—"); // explicit legacy string is invalid, NOT inherited or a number
    await dialog.getByRole("button",{name:"Save template",exact:true}).click();
    await expect(dialog.getByText(thresholdError,{exact:true})).toBeVisible();
    expect(f.writes).toHaveLength(4);expect(policy(legacy).optOutPausePercent).toBe("5");
    await field.fill("");await saveNumber(dialog);
    expect(own(policy(legacy),"optOutPausePercent")).toBe(false);expect(policy(legacy).dailyCap).toBe(4);
  });

  await test.step("Campaign creation and draft settings: exact blank/explicit clear/readback, no default materialization",async()=>{
    await page.goto("/manager/campaigns");
    await page.getByRole("button",{name:"Create campaign",exact:true}).click();
    const draft=page.getByRole("region",{name:"Campaign creation draft",exact:true}),create=draft.getByRole("button",{name:"Save campaign",exact:true});
    await draft.getByLabel("Campaign name",{exact:true}).fill("Synthetic threshold campaign");
    await draft.getByLabel("Daily cap per number",{exact:true}).fill("10");
    await draft.getByLabel("Cross-campaign cooldown (days)",{exact:true}).fill("14");
    await draft.getByLabel("Message template",{exact:true}).fill("Synthetic outreach");
    let field=draft.getByLabel(campaignField,{exact:true});
    await expect(field).toHaveValue("");await expect(field).toHaveAttribute("placeholder","Default 5%");
    await expect(help(draft)).toContainText("5% when the number has no explicit threshold");
    await expect(help(draft)).toContainText("it cannot raise the number threshold");
    for(const invalid of ["not-a-number","0","101"," "]){
      await field.fill(invalid);await expect(field).toHaveAttribute("aria-invalid","true");
      await expect(draft.getByText(thresholdError,{exact:true})).toBeVisible();await expect(create).toBeDisabled();
    }
    expect(f.writes).toHaveLength(5);await field.fill("");await expect(create).toBeEnabled();await create.click();
    await expect(draft.getByText("Campaign saved and templates verified:",{exact:false})).toContainText("created-campaign");
    const created=f.campaigns.get("created-campaign")!;
    expect(f.writes).toHaveLength(6);expect(own(created,"optOutPausePercent")).toBe(false);
    expect(own(f.writes.at(-1)?.body,"optOutPausePercent")).toBe(false);
    await page.getByRole("button",{name:"Manage campaigns",exact:true}).click();
    const manage=page.getByRole("region",{name:"Manage campaigns",exact:true});
    await manage.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("created-campaign");await editDraft(manage);
    field=manage.getByLabel(campaignField,{exact:true});
    await expect(field).toHaveValue("");await expect(field).toHaveAttribute("placeholder","Default 5%");
    await field.fill("2.5");await campaignSave(manage).click();
    await expect(manage.getByText("Draft saved.",{exact:true})).toBeVisible();
    expect(f.writes.at(-1)?.body).toEqual({optOutPausePercent:2.5});
    await editDraft(manage);field=manage.getByLabel(campaignField,{exact:true});await expect(field).toHaveValue("2.5");
    await field.fill("broken");await expect(campaignSave(manage)).toBeDisabled();expect(f.writes).toHaveLength(7);
    await field.fill("");await campaignSave(manage).click();
    await expect(manage.getByText("Draft saved.",{exact:true})).toBeVisible();
    expect(f.writes.at(-1)?.body).toEqual({optOutPausePercent:null});expect(own(created,"optOutPausePercent")).toBe(false);
    await editDraft(manage);await expect(manage.getByLabel(campaignField,{exact:true})).toHaveValue("");
    await manage.getByRole("button",{name:"Cancel edit",exact:true}).click();
    // A stored explicit null is corrupt, unlike absence; clearing must actually PATCH null
    // and verify the wire readback omits the property. No silent default on unrelated save.
    await manage.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("legacy-null");await editDraft(manage);
    field=manage.getByLabel(campaignField,{exact:true});await expect(field).toHaveValue("—");
    await expect(campaignSave(manage)).toBeDisabled();expect(f.writes).toHaveLength(8);
    await field.fill("");await campaignSave(manage).click();await expect(manage.getByText("Draft saved.",{exact:true})).toBeVisible();
    expect(f.writes.at(-1)?.body).toEqual({optOutPausePercent:null});
    expect(own(f.campaigns.get("legacy-null"),"optOutPausePercent")).toBe(false);
    await editDraft(manage);await expect(manage.getByLabel(campaignField,{exact:true})).toHaveValue("");
    await manage.getByRole("button",{name:"Cancel edit",exact:true}).click();
  });

  await test.step("Effective server threshold: invalid source stays unavailable, evidence hold never offers release",async()=>{
    const manage=page.getByRole("region",{name:"Manage campaigns",exact:true});
    await manage.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("");
    const safety=manage.getByRole("region",{name:"Safety review",exact:true});
    await safety.getByRole("button",{name:"Review number holds and follow-ups",exact:true}).click();
    const invalid=safety.locator("[data-sender-protection-card]").filter({hasText:"Synthetic invalid threshold"});
    const held=safety.locator("[data-sender-protection-card]").filter({hasText:"Synthetic evidence hold"});
    await expect(invalid.locator("[data-effective-optout-threshold]")).toContainText("Unavailable");
    await expect(invalid.locator("[data-effective-optout-threshold]")).not.toContainText("5%");
    await expect(held.locator("[data-effective-optout-threshold]")).toContainText("5%");
    await expect(held.locator("[data-effective-optout-threshold]")).toContainText("Source: Default");
    await expect(held).toContainText("This evidence hold cannot be released here.");
    await expect(held.getByRole("button",{name:"Review keep evidence hold",exact:true})).toBeVisible();
    await expect(held.getByRole("button",{name:/release/i})).toHaveCount(0);
    const measured=safety.locator("[data-sender-protection-card]").filter({hasText:"Synthetic measured crossing"});
    await expect(measured).toContainText("Pause required");
    await expect(measured).toContainText("This read has not recorded a durable pause");
    await expect(measured.locator("[data-historical-optout-threshold]")).toHaveCount(0);
    await expect(measured.getByRole("button",{name:/release/i})).toHaveCount(0);
    f.mismatch();
    await manage.getByRole("combobox",{name:"Campaign",exact:true}).selectOption("created-campaign");
    await safety.getByRole("button",{name:"Review number holds and follow-ups",exact:true}).click();
    await expect(safety.getByText("Safety review could not be loaded.",{exact:true})).toBeVisible();
    await expect(safety.locator("[data-sender-protection-card]")).toHaveCount(0);
    expect(f.writes).toHaveLength(9);
  });

  await test.step("Greek label, default and validation, without additional save or screenshot matrix",async()=>{
    await page.evaluate(()=>localStorage.setItem("i18nextLng","el"));
    await page.reload();
    await page.getByRole("button",{name:"Δημιουργία καμπάνιας",exact:true}).click();
    const draft=page.getByRole("region",{name:"Πρόχειρο καμπάνιας",exact:true});
    const field=draft.getByLabel("Όριο παύσης εξαιρέσεων (%)",{exact:true});
    await expect(field).toHaveValue("");await expect(field).toHaveAttribute("placeholder","Προεπιλογή 5%");
    await expect(help(draft)).toContainText("5% όταν δεν έχει οριστεί ρητό όριο");
    await field.fill("0");await expect(draft.getByText("Εισαγάγετε ποσοστό μεγαλύτερο από 0 και έως 100",{exact:true})).toBeVisible();
    expect(f.writes).toHaveLength(9);
  });
  expect(f.unexpected).toEqual([]);
});
