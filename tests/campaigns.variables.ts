import {test,expect} from "@playwright/test";

test("campaign variable picker keeps unavailable catalog honest and inserts draft defaults",async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem("apiUrl",location.origin);
    localStorage.setItem("token","test-only");
    localStorage.setItem("version","2.4.0");
    localStorage.setItem("provider","api");
    localStorage.setItem("i18nextLng","en-US");
  });
  const writes:string[]=[];
  await page.route("**/campaigns/**",async route=>{
    if(route.request().method()!=="GET")writes.push(route.request().url());
    await route.fulfill({status:404,json:{message:"Unavailable"}});
  });
  await page.route("**/instance/fetchInstances",route=>route.fulfill({json:[]}));
  await page.route("**/campaigns/",route=>route.fulfill({json:{campaigns:[]}}));
  await page.goto("/manager/campaigns");
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  const draft=page.getByRole("region",{name:"Campaign creation draft"});
  const picker=draft.getByRole("region",{name:"Campaign variables"});
  await expect(picker.getByRole("status")).toContainText("Database fields unavailable");
  await expect(picker.locator("optgroup[label='Database fields'] option")).toHaveCount(1);
  await expect(picker.locator("optgroup[label='Database fields'] option")).toHaveJSProperty("disabled",true);
  await expect(picker.getByLabel("Variable source")).toHaveValue("new");
  const insert=picker.getByRole("button",{name:"Insert variable"});
  const name=picker.getByLabel("Variable name");
  await expect(insert).toBeDisabled();
  for(const invalid of ["two words","__proto__","constructor","prototype"]){
    await name.fill(invalid);
    await expect(insert).toBeDisabled();
  }
  await draft.getByLabel("Message template").fill("Hello ");
  await name.fill("greeting_name");
  await picker.getByLabel("Default value").fill("friend");
  await insert.click();
  await expect(draft.getByLabel("Message template")).toHaveValue("Hello {{greeting_name}}");
  await expect(picker.getByText("friend",{exact:true})).toBeVisible();
  await expect(name).toHaveValue("");
  await expect(picker.getByLabel("Default value")).toHaveValue("");
  await name.fill("optional.detail");
  await insert.click();
  await expect(draft.getByLabel("Message template")).toHaveValue("Hello {{greeting_name}}{{optional.detail}}");
  await expect(picker.getByText("(empty)",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Replies",exact:true}).click();
  await page.getByRole("button",{name:"Create campaign",exact:true}).click();
  await expect(draft.getByLabel("Message template")).toHaveValue("Hello {{greeting_name}}{{optional.detail}}");
  await expect(picker.getByText("friend",{exact:true})).toBeVisible();
  expect(writes).toEqual([]);
  await page.screenshot({path:"screenshots/manager-variable-picker.png",fullPage:true});
});
