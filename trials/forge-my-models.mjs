// node trials/forge-my-models.mjs <dist> <out> desk|phone|headset
// Build with --library --my-models. Reuse the Library walk, its deadline,
// isolated browser, console checks and real pointer, finger and trigger presses.
import assert from "node:assert/strict";
import {runLibrary} from "./forge-library.mjs";

await runLibrary("mine",async({page,enter,open,press,settle,place,shot,rows,state,panel,lower})=>{
  const xr=process.argv[4]==="headset";
  const old=JSON.stringify({version:1,next:2,parts:[{id:1,name:"Box",shape:"Box",finish:"Porcelain",
    x:0,y:150,z:0,width:350,height:300,depth:200,yaw:0}]});
  await page.addInitScript(raw=>{
    if(window===top&&!localStorage.getItem("forge/studio/lantern/1"))localStorage.setItem("forge/studio/lantern/1",raw);
  },old);
  const control=async(id,value)=>{
    assert.ok(await page.evaluate(([id,value])=>window.__nswpTest.controls.run(id,value),[id,value]),id);
    await settle();
  };
  const mine=async()=>{
    await open();await press("Mine");
    await page.waitForFunction(()=>window.__forge.theForge().library?.page.items.length>0);
  };
  const close=async()=>{await press(xr?"All tools":"Close Library");await lower();};
  await enter("example=cabin-cuts");
  await mine();
  assert.deepEqual(await rows(),["Studio model"]);
  await press("Studio model");await shot("first-model");await press("Duplicate");
  await press("Copy of Studio model");
  if(xr)await control("fg-library-mine-rename","Blue box");
  else{
    await panel.getByRole("textbox",{name:"Model name"}).fill("Blue box");
    await press("Rename");
  }
  assert.deepEqual((await rows()).sort(),["Blue box","Studio model"]);
  await shot("mine");
  await press("Blue box");await press("Delete");
  assert.deepEqual(await rows(),["Studio model"]);
  await press("Undo");assert.equal((await rows()).length,2);
  const n=await state("models");
  await press("Blue box");await press("Place");
  assert.equal(await state("models"),n);
  await lower();await place([-4.1,0,-1.6]);
  assert.equal(await state("models"),n+1);
  const world=()=>page.evaluate(()=>JSON.stringify(window.__forge.theForge().blockout.state.models));
  const before=await world();await shot("placed");
  await mine();await press("Blue box");await press("Change");
  await page.waitForFunction(()=>window.__forge.theForge().bench?.active);
  await control("fg-studio-name","Block");
  await control("fg-studio-add");
  await shot("changed");
  assert.equal(await world(),before,"Changing a card touched placed copies");
  await control("fg-studio-new");
  await control("fg-studio-name","New design");
  await page.waitForFunction(()=>window.__forge.theForge().bench?.kept==="Kept in Mine");
  await enter("example=cabin-cuts");
  await mine();
  assert.deepEqual((await rows()).sort(),["Block","New design","Studio model"]);
  assert.equal(await page.evaluate(()=>localStorage.getItem("forge/studio/lantern/1")),old);
  await shot("reopened");await close();
});
