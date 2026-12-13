import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
const root=process.env.PLAYWRIGHT_FIXTURE_ROOT;
assert(root);
const { chromium }=createRequire(resolve(root,"package.json"))("playwright");
test("actual target picker searches names and phones, preserves exact IDs, supports manual fallback", {timeout:60000}, async()=>{
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage();
  const base="http://127.0.0.1:4173";
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
  await page.goto(base+"/scripts/fixtures/template-target-picker-browser.html");
  const search=page.getByRole("searchbox",{name:"Search saved contacts"});
  await search.fill("Alice");
  const select=page.getByRole("combobox",{name:"Choose contact"});
  assert.equal(await select.locator("option").count(),3);
  await search.fill("+1 23");
  assert.equal(await select.locator("option").count(),2);
  await select.selectOption("123@s.whatsapp.net");
  assert.equal(await page.getByTestId("selected").textContent(),"123@s.whatsapp.net");
  await page.getByRole("button",{name:"Group mode"}).click();
  await page.getByRole("searchbox",{name:"Search saved groups"}).fill("comm");
  await page.getByRole("combobox",{name:"Choose group"}).selectOption("789@g.us");
  assert.equal(await page.getByTestId("selected").textContent(),"789@g.us");
  await page.getByRole("button",{name:"Simulate load failure"}).click();
  await page.getByRole("status").getByText("Saved contacts could not be loaded.",{exact:false}).waitFor();
  await page.getByRole("button",{name:"Enter ID manually"}).click();
  await page.getByRole("textbox",{name:"Group ID"}).fill("987@g.us");
  assert.equal(await page.getByTestId("selected").textContent(),"987@g.us");
  assert.deepEqual(errors,[]);
 } finally {await browser.close();}
});
