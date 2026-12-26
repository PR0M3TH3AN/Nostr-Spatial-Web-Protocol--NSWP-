// After building Forge, node --import tsx trials/forge-new-world.mjs [desk|phone|headset]
// SHOTS selects the picture folder. Every request stays in the local fixture.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { newLandscape } from "../sites/forge/src/new-landscape.ts";
import { recipeText } from "../sites/forge/src/voxel/recipe.ts";
const origin="https://forge.bitblocks.network",dist=process.env.DIST??join(ROOT,"sites/forge/dist");
const shots=process.env.SHOTS??mkdtempSync(join(tmpdir(),"forge-new-world-"));
mkdirSync(shots,{recursive:true});
console.log("Pictures",shots);
const types={".html":"text/html",".js":"text/javascript",".json":"application/json",".wasm":"application/wasm",".png":"image/png",".webp":"image/webp",".ogg":"audio/ogg",".glb":"model/gltf-binary",".svg":"image/svg+xml"};
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
async function walk(device){
  const xr=device==="headset",phone=device==="phone";
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:phone?{width:375,height:812}:{width:1440,height:960},isMobile:phone,hasTouch:phone});
  if(xr)await ctx.addInitScript(readFileSync(join(ROOT,"node_modules/iwer/build/iwer.min.js"),"utf8")+
    "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  await ctx.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.protocol==="blob:"||u.protocol==="data:")return route.continue();
    const file=normalize(join(dist,u.pathname.endsWith("/")?u.pathname+"index.html":u.pathname));
    if(u.origin!==origin||!file.startsWith(dist+sep)||!existsSync(file))return route.abort();
    return fulfill(route,{status:200,headers:siteRules(dist)(u.pathname),contentType:types[extname(file)]??"application/octet-stream",body:readFileSync(file)});
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const panel=page.getByLabel("Forge worlds",{exact:true});
  const el=id=>panel.locator('[data-id="'+id+'"]');
  const wait=id=>page.waitForFunction(id=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")?.items.some(i=>i.id===id),id,{timeout:30000});
  const run=async(id,value)=>{
    await wait(id);
    assert.ok(await page.evaluate(([id,v])=>window.__nswpTest.controls.run(id,v),[id,value]),id);
    await page.waitForTimeout(80);
  };
  const press=async id=>{
    await wait(id);
    if(!xr)return phone?el(id).tap():el(id).click();
    // Use the tracked trigger on the gallery and a step button. The
    // remaining controls use the kit's own press-by-label test path.
    if(["fg-flat","fg-terrain-alpine","fg-relief-step-up"].includes(id)){
      await page.waitForFunction(id=>{
        const t=window.__nswpTest, item=t.controls.view().sections.find(s=>s.id==="my-worlds").items.find(i=>i.id===id);
        const spot=item&&t.console.sheet.whereIs(item.label);
        if(!spot)return false;
        let scene=t.console.group;
        while(scene.parent)scene=scene.parent;
        let camera;
        scene.traverse(o=>{if(!camera&&o.isPerspectiveCamera&&o.parent&&o.parent!==scene)camera=o;});
        if(!camera)return false;
        const rig=camera.parent,eyes=camera.getWorldPosition(camera.position.clone());
        const at=rig.worldToLocal(eyes.clone().set(eyes.x+.2,eyes.y-.2,eyes.z-.1));
        const d=rig.worldToLocal(eyes.clone().set(...spot)).sub(at).normalize();
        const w=1-d.z,n=Math.hypot(d.y,-d.x,w)||1,right=window.__xr.controllers.right;
        right.position.set(at.x,at.y,at.z);right.quaternion.set(d.y/n,-d.x/n,0,w/n);
        return true;
      },id);
      await page.waitForTimeout(600);
      for(const value of [1,0]){
        await page.evaluate(v=>window.__xr.controllers.right.updateButtonValue("trigger",v),value);
        await page.waitForTimeout(450);
      }
      return;
    }
    const hit=await page.evaluate(id=>{
      const t=window.__nswpTest,i=t.controls.view().sections.find(s=>s.id==="my-worlds").items.find(i=>i.id===id);
      return t.console.pressLabelled(i.label);
    },id);
    assert.ok(hit,"sheet press "+id);
    await page.waitForTimeout(240);
  };
  async function picture(name){
    await page.waitForTimeout(450);
    const path=join(shots,device+"-"+name+".png");
    if(!xr){
      assert.ok(await panel.evaluate(p=>p.getBoundingClientRect().width>=innerWidth*.85));
      assert.ok(await panel.locator("main").evaluate(m=>m.scrollWidth<=m.clientWidth+1));
      return page.screenshot({path});
    }
    const url=await page.evaluate(()=>{
      let best;
      window.__nswpTest.console.group.traverse(o=>{
        const c=o.material?.map?.image;
        if(o.visible&&c?.toDataURL&&(!best||best.width*best.height<c.width*c.height))best=c;
      });
      return best?.toDataURL();
    });
    assert.ok(url);writeFileSync(path,Buffer.from(url.split(",")[1],"base64"));
  }
  try{
    await page.goto(origin+"/");
    await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:90000});
    await page.getByRole("button",{name:/^(Start creating|Continue on mobile)$/}).click();
    if(xr){
      await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
      await page.waitForTimeout(1500);
      await page.evaluate(()=>{const left=window.__xr.controllers.left;
        left.position.set(.17,1.24,-.43);
        left.quaternion.set(-.270598,-.653281,.270598,.653281);
        window.__nswpTest.controls.signal("show:my-worlds");});
    }else{
      const worlds=page.getByLabel("Forge workspace").locator('[data-tool="Worlds"]');
      await (phone?worlds.tap():worlds.click());
    }
    await wait("fg-flat");
    const root=()=>page.evaluate(()=>window.__nswpTest.state.forge.root),before=await root();
    await picture("1-library");
    await press("fg-flat");
    await page.waitForTimeout(1000);
    await picture("2-landscapes");
    await press("fg-terrain-alpine");
    await wait("fg-new");
    await picture("3-editor");
    if(xr){
      await press("fg-relief-step-up");
      await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")
        .items.find(i=>i.id==="fg-relief").slider.text()==="105%");
      await press("fg-spin-step-up");
      await press("fg-new-elevation-graph");
      await press("fg-new-elevation-output-step-up");
    }else{
      await el("fg-relief").press("ArrowRight");
      const canvas=el("fg-terrain-preview");
      const b=await canvas.boundingBox();
      await page.mouse.move(b.x+b.width*.4,b.y+b.height*.5);await page.mouse.down();
      await page.mouse.move(b.x+b.width*.7,b.y+b.height*.6,{steps:6});await page.mouse.up();
      await el("fg-new-elevation-graph").scrollIntoViewIfNeeded();
      const a=await el("fg-new-elevation-graph").boundingBox();
      await page.mouse.move(a.x+a.width*.62,a.y+a.height*.49);await page.mouse.down();
      await page.mouse.move(a.x+a.width*.62,a.y+a.height*.40,{steps:5});await page.mouse.up();
      await page.waitForFunction(()=>{
        const items=window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds").items;
        return items.find(i=>i.id==="fg-new-elevation-point").slider.value()===4 &&
          parseFloat(items.find(i=>i.id==="fg-new-elevation-output").slider.text())>50;
      });
    }
    await picture("4-gradient");
    await run("fg-reset-all");
    if(xr)await run("fg-seed","73");
    else {
      await el("fg-seed").fill("73");
      await el("fg-seed").press("Enter");
      await wait("fg-new");
      assert.equal(await el("fg-seed").inputValue(),"73");
    }
    await press("fg-another");await press("fg-seed-back");
    await run("fg-world-size","1");await run("fg-roughness","75");
    await run("fg-auto-rivers");await run("fg-auto-vegetation");
    await wait("fg-new");
    assert.equal(await root(),before);
    await picture("5-create");
    await press("fg-new");
    await page.waitForFunction(()=>window.__forge.recipe().seed===73&&window.__nswpTest.state.forge.ready,null,{timeout:60000});
    const r=await page.evaluate(()=>window.__forge.recipe());
    assert.equal(recipeText(r),recipeText(newLandscape(73,320,"alpine",100,75,{erosion:0,rivers:true,vegetation:true,sea:null})));
    await run("fg-as","High country");
    await wait("fg-tile-0");
    await page.evaluate(xr=>{
      if(xr)window.__nswpTest.controls.signal("show:my-worlds");
      else window.__forge.theForge().openWorlds();
    },xr);
    await picture("6-saved");
    await press("fg-tile-0");
    await wait("fg-rename");
    await picture("7-details");
    await run("fg-rename","The lookout");
    await press("fg-back");
    await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")
      .items.some(i=>i.id==="fg-tile-0"&&i.label.startsWith("The lookout · ")));
    assert.equal(recipeText(await page.evaluate(()=>window.__forge.recipe())),recipeText(r));
    await picture("8-renamed");
    assert.deepEqual(errors,[]);
    console.log(device,"OK");
  }finally{await ctx.close();}
}
try{for(const d of process.argv.length>2?process.argv.slice(2):["desk","phone","headset"])await walk(d);}
finally{await browser.close();}
