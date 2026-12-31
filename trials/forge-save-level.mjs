// node --import tsx trials/forge-save-level.mjs <dist> <out> desk|phone|headset
// Build the Quest tour with --save-levels. Only the made-up account survives the first context.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { simulateAccount } from "./forge-private.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { GRAPHICS, SEALED } from "./lib.mjs";

const [dist,out,mode]=process.argv.slice(2),xr=mode==="headset";
assert.ok(dist&&out&&["desk","phone","headset"].includes(mode));
mkdirSync(out,{recursive:true});
setTimeout(()=>{console.error("Save a world took over 190 seconds");process.exit(2);},190000).unref();
const errors=[];
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
async function device(path){
  const ctx=await browser.newContext({serviceWorkers:"block",...(mode==="phone"
    ?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:900}})});
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  await simulateAccount(ctx);
  const page=await ctx.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.goto(origin+path);
  await ready(page);
  return page;
}
async function ready(page){
  await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]&&window.__forge?.theForge?.()?.ready,null,{timeout:60000});
  const begin=page.getByRole("button",{name:/^(Start creating|Continue on mobile)$/}).first();
  if(await begin.isVisible())await begin.click();
  if(xr){
    await page.evaluate(()=>{
      if(window.__nswpTest.state.xr!=="presenting")window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
}
async function menu(page,tour=false){
  if(xr)await page.evaluate(()=>{
    window.__nswpTest.console.setOpen(true,"here");
    window.__nswpTest.controls.signal("show:my-worlds");
  });
  else if(tour)await page.locator("[data-id=fg-tour-worlds]").first().click();
  else await page.evaluate(()=>window.__forge.theForge().openWorlds());
}
async function shown(page,id,words=""){
  await page.waitForFunction(([id,words])=>{
    const value=v=>typeof v==="function"?v():v;
    const row=window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(r=>r.id===id&&!value(r.hidden));
    return !!row&&[value(row.label),value(row.detail)].join(" ").includes(words);
  },[id,words],{timeout:40000});
}
async function press(page,id){
  await shown(page,id);
  await page.evaluate(id=>{window.__nswpTest.controls.run(id);},id);
}
async function edit(page,id){
  await Promise.all([page.waitForURL(/\?my-level=/),press(page,id)]);
  await ready(page);
}
async function picture(page,name){
  await page.waitForTimeout(400);
  const path=join(out,mode+"-"+name+".png");
  const image=xr&&await page.evaluate(()=>{
    let best;
    window.__nswpTest.console.group?.traverse(o=>{
      const c=o.material?.map?.image;
      if(o.visible&&c?.toDataURL&&(!best||c.width*c.height>best.width*best.height))best=c;
    });
    return best?.toDataURL();
  });
  if(image)writeFileSync(path,Buffer.from(image.split(",")[1],"base64"));
  else await page.screenshot({path});
}
const drawing=page=>page.evaluate(()=>{
  const f=window.__forge.theForge(),s=f.recipe().studio;
  return {root:f.root,spawn:s.entities.find(e=>e.kind==="spawn"),crate:s.effects.find(e=>e.kind==="Crate")};
});
const loaded=(page,root)=>page.waitForFunction(root=>{
  const f=window.__forge.theForge();
  return f.ready&&f.root===root;
},root,{timeout:40000});

try{
  const first=await device("/?tour=guard");
  const original=await drawing(first);
  assert.ok(original.crate&&original.root);
  assert.deepEqual([original.spawn.x,original.spawn.z,original.spawn.yaw],[4400,7200,275]);
  await menu(first,true);
  await shown(first,"fg-level-account","Signed in as");
  await shown(first,"fg-level-save","Save X10 to My Worlds");
  await press(first,"fg-level-save");
  await shown(first,"fg-level-note","live light");
  await picture(first,"review");
  await press(first,"fg-level-confirm");
  await shown(first,"fg-level-status","Saved to your account");
  await shown(first,"fg-level-edit-0","Edit my X10");
  await picture(first,"saved");
  await edit(first,"fg-level-edit-0");
  await loaded(first,original.root);
  assert.deepEqual(await drawing(first),original);
  // Use the editor's ordinary undoable drawing change and toolbar save.
  await first.evaluate(async()=>{
    const f=window.__forge.theForge(),s=structuredClone(f.recipe().studio);
    s.effects.find(e=>e.kind==="Crate").x+=100;
    await f.change(s);
  });
  await first.waitForFunction(root=>{const f=window.__forge.theForge();return f.ready&&f.root&&f.root!==root;},original.root);
  const changed=await drawing(first);
  assert.equal(changed.crate.x,original.crate.x+100);
  assert.deepEqual(changed.spawn,original.spawn);
  await first.evaluate(()=>{window.__forge.theForge().saveNow();});
  await first.waitForFunction(()=>window.__forge.theForge().saveState().kept==="account",null,{timeout:40000});
  await first.context().close();

  const second=await device("/");
  await menu(second);
  await press(second,"fg-dev");
  await shown(second,"dev-door-guard","Yours, saved");
  await shown(second,"dev-original-guard","Open the original");
  await picture(second,"door");
  await edit(second,"dev-door-guard");
  await loaded(second,changed.root);
  assert.deepEqual(await drawing(second),changed);
  await picture(second,"returned");
  await second.context().close();
  assert.deepEqual(errors,[]);
  console.log("PASS",mode,"second device opened the moved crate and the same entrance",changed.root);
}finally{
  if(errors.length)console.error(errors.slice(0,5));
  await browser.close();
}
