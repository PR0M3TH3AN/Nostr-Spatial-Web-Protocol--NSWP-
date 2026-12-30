// node trials/forge-shape-world.mjs <dist> <out> desk|phone|headset
// Open a saved grove, grow the full-size pine with one dab, then undo.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";
import "tsx/esm";

const [site,out,device]=process.argv.slice(2);
assert(site&&out&&["desk","phone","headset"].includes(device),"Expected <dist> <out> desk|phone|headset");
const {recipeText}=await import("../sites/forge/src/voxel/recipe.ts");
const {studio}=await import("../sites/forge/src/voxel/studio.ts");
const grove=recipeText({seed:4,terrain:{baseMm:4000,heightMm:0},studio:{...studio(),surface:"natural",
  plants:[{kind:"pine",scale:540,x:0,z:0},{kind:"fern",x:9000,z:0}]}});
const xr=device==="headset",phone=device==="phone",start=Date.now();
const results={device,errors:[],shots:[]};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const timer=setTimeout(()=>{results.errors.push("Timed out");void browser.close();},180000);
try{
  const ctx=await browser.newContext({serviceWorkers:"block",hasTouch:phone,isMobile:phone,
    viewport:phone?{width:412,height:900}:{width:xr?1600:1280,height:900}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(site));
  await ctx.route(origin+"/grove.json",r=>r.fulfill({contentType:"application/json",body:grove}));
  await ctx.addInitScript(()=>{if(window===top)localStorage.setItem("kit:seen","1");});
  const page=await ctx.newPage();
  page.on("pageerror",e=>results.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/WebGLProgram|shader error|GL_INVALID/i.test(m.text()))results.errors.push(m.text().slice(0,500));});
  const ev=(fn,a)=>page.evaluate(fn,a);
  const rest=()=>page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.ready&&!f.pending&&!f.switching&&!f.transitioning&&!f.kit.crossingActive?.();
  });
  const press=async(id,value)=>{
    assert(await ev(([id,v])=>window.__nswpTest.controls.run(id,v),[id,value]),id);
    await page.waitForTimeout(350);
    await rest();
  };
  const photo=async name=>{
    const file=device+"-grove-"+name+".png";
    await page.screenshot({path:join(out,file)});
    results.shots.push({file,ms:Date.now()-start,plants:await ev(()=>window.__forge.theForge().blockout.state.plants)});
  };
  await page.goto(origin+"/?recipe=/grove.json");
  const welcome=page.getByRole("button",{name:/^(Start creating|Continue on mobile)$/});
  if(await welcome.isVisible())await (phone?welcome.tap():welcome.click());
  await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"],null,{timeout:60000});
  if(await welcome.isVisible())await (phone?welcome.tap():welcome.click());
  await rest();
  if(xr){
    await ev(()=>{
      window.__xr.position.set(0,1.6,0);
      window.__xr.quaternion.set(-.19,0,0,.982);
      if(window.__nswpTest.state.xr!=="presenting")window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await ev(()=>{
    const f=window.__forge.theForge();
    window.__nswpTest.console?.setOpen(false);
    if(!f.view.active)f.toggleView(true);
    if(f.inXR)f.wrist.home();
  });
  await page.waitForFunction(()=>window.__forge.theForge().view.active);
  await rest();
  await press("fg-tab-nature");
  if(xr)await press("fg-wrist-forest");
  await press("fg-land-grow");
  // Radius 4 m. The other plant is well outside the brush.
  await press("fg-range-land","15");
  await page.waitForTimeout(700);
  const drawing=()=>ev(()=>window.__forge.theForge().recipe());
  const before=await drawing();
  assert.equal(before.studio.plants.find(p=>p.kind==="pine").scale,540);
  await photo("before");
  const [x,y]=await ev(xr=>{
    const f=window.__forge.theForge(),cam=xr?f.kit.drawnWith.camera:f.camera;
    const point=f.group.localToWorld(cam.position.clone().set(0,f.blockout.soil(0,0)/1000,0));
    if(xr){
      const hand=window.__xr.controllers.right,from=point.clone().set(.2,1.35,-.3);
      const q=cam.quaternion.clone().setFromUnitVectors(point.clone().set(0,0,-1),cam.parent.worldToLocal(point).sub(from).normalize());
      hand.position.set(from.x,from.y,from.z);hand.quaternion.set(q.x,q.y,q.z,q.w);
      return [0,0];
    }
    const v=point.project(cam),rect=f.renderer.domElement.getBoundingClientRect();
    return [rect.left+rect.width*(1+v.x)/2,rect.top+rect.height*(1-v.y)/2];
  },xr);
  if(xr){
    const trigger=n=>ev(n=>window.__xr.controllers.right.updateButtonValue("trigger",n),n);
    await page.waitForTimeout(400);await trigger(1);await page.waitForTimeout(280);await trigger(0);
  }else if(phone)await page.touchscreen.tap(x,y);
  else {await page.mouse.move(x,y);await page.mouse.click(x,y,{delay:180});}
  await page.waitForFunction(()=>window.__forge.theForge().blockout.state.marks?.at(-1)?.kind==="grow");
  await rest();await photo("grown");
  const next=await drawing(),plants=next.studio.plants;
  assert.equal(next.studio.marks.length,1);
  assert.equal(next.studio.marks[0].radius,4000);
  assert.equal(plants.find(p=>p.kind==="pine").scale,675);
  assert.deepEqual(plants.find(p=>p.kind==="fern"),before.studio.plants.find(p=>p.kind==="fern"));
  await press("forge-undo");
  await page.waitForFunction(()=>!window.__forge.theForge().blockout.state.marks?.length);
  await rest();await photo("undo");
  assert.equal(recipeText(await drawing()),recipeText(before));
  assert.deepEqual(results.errors,[]);
  results.passed=true;
}finally{
  clearTimeout(timer);
  await writeFile(join(out,device+"-grove.json"),JSON.stringify({...results,ms:Date.now()-start},null,2));
  await browser.close();
}
