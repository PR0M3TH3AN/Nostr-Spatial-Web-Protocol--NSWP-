// After building Forge, node --import tsx trials/forge-new-world.mjs [desk|phone|headset]
// For Rename, Delete and Undo too: node --import tsx trials/forge-new-world.mjs <dist> <out> desk|phone|headset
// SHOTS selects the picture folder. VIEW=1280x800 overrides desktop size.
// TIMES=1 measures draft and full frames for each map size. Every request stays in the local fixture.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { newLandscape } from "../sites/forge/src/new-landscape.ts";
import { recipeText } from "../sites/forge/src/voxel/recipe.ts";
const devices=["desk","phone","headset"];
const restore=process.argv.length===5&&!devices.includes(process.argv[2])&&devices.includes(process.argv[4]);
if(restore)setTimeout(()=>{console.error("Rename, Delete and Undo timed out");process.exit(1);},190000).unref();
const origin="https://forge.bitblocks.network",dist=restore?process.argv[2]:process.env.DIST??join(ROOT,"sites/forge/dist");
const app=readFileSync(join(dist,"app.js"),"utf8"),opened=app.replace(/groundHere:\(\)=>([\w$]+)\?\./,"theForge:()=>$1,$&");
assert.ok(opened!==app,"This build's page has no way in for the trial.");
const view=process.env.VIEW?.split("x").map(Number),times=!!process.env.TIMES;
const shots=restore?process.argv[3]:process.env.SHOTS??mkdtempSync(join(tmpdir(),"forge-new-world-"));
mkdirSync(shots,{recursive:true});
console.log("Pictures",shots);
const types={".html":"text/html",".js":"text/javascript",".json":"application/json",".wasm":"application/wasm",".png":"image/png",".webp":"image/webp",".ogg":"audio/ogg",".glb":"model/gltf-binary",".svg":"image/svg+xml"};
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
async function walk(device,desktop=view){
  const xr=device==="headset",phone=device==="phone";
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:phone?{width:375,height:812}:desktop?{width:desktop[0],height:desktop[1]}:{width:1440,height:960},isMobile:phone,hasTouch:phone});
  if(xr)await ctx.addInitScript(readFileSync(join(ROOT,"node_modules/iwer/build/iwer.min.js"),"utf8")+
    "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  if(times)await ctx.addInitScript(()=>{
    const W=window.Worker;window.__models=[];
    window.Worker=class extends W{
      constructor(...a){super(...a);this.addEventListener("message",()=>{const j=this.job;this.job=undefined;if(j){j.back=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>j.shown=performance.now()));}});}
      postMessage(m,...a){if(m?.model)window.__models.push(this.job={quality:m.model.quality,side:m.model.settings[1],asked:performance.now()});return super.postMessage(m,...a);}
    };
  });
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  await ctx.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.protocol==="blob:"||u.protocol==="data:")return route.continue();
    const file=normalize(join(dist,u.pathname.endsWith("/")?u.pathname+"index.html":u.pathname));
    if(u.origin!==origin||!file.startsWith(dist+sep)||!existsSync(file))return route.abort();
    return fulfill(route,{status:200,headers:siteRules(dist)(u.pathname),contentType:types[extname(file)]??"application/octet-stream",body:u.pathname==="/app.js"?opened:readFileSync(file)});
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  if(restore)page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  const panel=page.getByLabel("Forge worlds",{exact:true});
  const el=id=>panel.locator('[data-id="'+id+'"]');
  const wait=id=>page.waitForFunction(id=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")?.items.some(i=>i.id===id),id,{timeout:30000});
  const run=async(id,value)=>{
    await wait(id);
    assert.ok(await page.evaluate(([id,v])=>window.__nswpTest.controls.run(id,v),[id,value]),id);
    await page.waitForTimeout(80);
  };
  /** One step up on a slider, by the action that a drag and a typed number end in. */
  const step=async(id,by)=>{
    await wait(id);
    const next=await page.evaluate(([id,by])=>{
      const s=window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds").items.find(i=>i.id===id).slider;
      return Math.min(s.max(),s.value()+by);
    },[id,by]);
    await run(id,String(next));
  };
  const press=async id=>{
    await wait(id);
    if(!xr)return phone?el(id).tap():el(id).click();
    // Use the tracked trigger on the gallery. The
    // remaining controls use the kit's own press-by-label test path.
    if(["fg-flat","fg-terrain-alpine"].includes(id)){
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
  async function checkPanel(name){
    const errors=await panel.evaluate((host,shot)=>{
      const root=host.shadowRoot,bad=[];
      function hit(selector){
        const b=root.querySelector(selector);
        if(!b)return bad.push("Missing "+selector);
        const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        const front=document.elementFromPoint(x,y);
        if(!r.width||!r.height||front!==host||!b.contains(root.elementFromPoint(x,y)))
          bad.push(selector+" blocked at "+x+","+y+" by "+front?.tagName);
      }
      hit('button[aria-label="Close"]');
      if(shot==="3-editor"||shot==="5-create"||root.querySelector("[data-id=fg-new]"))hit('[data-id="fg-new"]');
      const hud=document.querySelector("nswp-hud")?.shadowRoot;
      for(const line of hud?.querySelectorAll(".says .say")??[]){
        const r=line.getBoundingClientRect();
        if(r.width && r.height)bad.push("Floating notice over Worlds");
      }
      if(root.querySelector(".maker,.gallery")&&root.textContent.includes("Local only · Sign in with BitLogin to sync."))
        bad.push("Guest prompt in creation");
      if(shot==="2-landscapes"){
        const tiles=root.querySelectorAll(".gallery button.world");
        if(tiles.length!==14)bad.push("Expected 14 landscapes, got "+tiles.length);
        for(const tile of tiles){
          const label=tile.querySelector("span"),canvas=tile.querySelector("canvas");
          const bounds=tile.getBoundingClientRect();
          const inside=r=>r.width>0&&r.height>0&&r.left>=bounds.left-1&&r.right<=bounds.right+1&&
            r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1;
          const range=document.createRange();range.selectNodeContents(label);
          if(!label.textContent.trim()||!inside(range.getBoundingClientRect())||!inside(canvas.getBoundingClientRect())||
              range.getBoundingClientRect().top<canvas.getBoundingClientRect().bottom-1)
            bad.push("Incomplete landscape "+tile.dataset.id);
        }
      }
      const chosen=root.querySelector(".sizes [aria-pressed=true]");
      // The pointer still lies on it after a press, and that has a colour of its own.
      if(chosen){
        const light=c=>c.match(/[\d.]+/g).slice(0,3).reduce((n,v)=>n+ +v/3,0),s=getComputedStyle(chosen);
        if(Math.abs(light(s.color)-light(s.backgroundColor))<90)bad.push("The chosen size can't be read: "+s.color+" on "+s.backgroundColor);
      }
      const shown=root.querySelector("main.details>button.world"),beside=root.querySelector("main.details>article");
      if(shown&&beside){
        const a=shown.getBoundingClientRect(),b=beside.getBoundingClientRect(),name=shown.querySelector("span").getBoundingClientRect();
        if(a.right>b.left+1&&a.bottom>b.top+1)bad.push("A world's details lie on its picture");
        if(name.bottom>a.bottom+1)bad.push("A world's name is cut off");
      }
      if(shot==="3-editor"&&innerWidth>=1280&&innerHeight>=800){
        const graph=root.querySelector("canvas[data-elevation]").getBoundingClientRect();
        if(graph.bottom>root.querySelector("article").getBoundingClientRect().bottom+1)
          bad.push("Gradient cut off at "+graph.bottom);
      }
      return bad;
    },name);
    assert.deepEqual(errors,[],device+" "+name+" "+errors.join(", "));
  }
  async function picture(name){
    await page.waitForTimeout(450);
    const path=join(shots,device+"-"+name+".png");
    if(!xr){
      assert.ok(await panel.evaluate(p=>p.getBoundingClientRect().width>=innerWidth*.85));
      assert.ok(await panel.locator("main").evaluate(m=>m.scrollWidth<=m.clientWidth+1));
      await page.screenshot({path});
      return checkPanel(name);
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
    const start=page.getByRole("button",{name:/^(Start creating|Continue on mobile)$/});
    if(await start.waitFor({timeout:4000}).then(()=>true,()=>false))await start.click();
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
    if(times){
      for(const size of ["fg-world-size-320","fg-world-size-640","fg-world-size"])for(const [id,v] of [[size,""],["fg-relief","80"],["fg-relief","120"],["fg-roughness","40"],["fg-roughness","70"],["fg-rainfall","60"],["fg-rainfall","0"]]){
        const at=await page.evaluate(([id,v])=>{window.__models.length=0;const t=performance.now();return window.__nswpTest.controls.run(id,v)?t:0;},[id,v]).catch(()=>0);
        if(!at){console.log("TIME",id,v,"not taken");continue;}
        const got=await page.waitForFunction(()=>{const f=window.__models.find(m=>m.quality==="final"&&m.shown);return f&&window.__models;},null,{timeout:30000}).then(h=>h.jsonValue(),()=>null);
        const d=got?.find(m=>m.quality==="draft"),f=got?.findLast(m=>m.quality==="final"&&m.shown);
        console.log("TIME",f?.side+" m",id,v,got?"rough "+Math.round(d.shown-at)+" ms, full "+Math.round(f.shown-at)+" ms (worker "+Math.round(d.back-d.asked)+" and "+Math.round(f.back-f.asked)+")":"no full picture within 30 s");
        await page.waitForTimeout(300);
      }
      console.log(device,"TIMES DONE");return;
    }
    if(xr){
      // Typed on the headset's number keys: what is written is what the slider then shows.
      await run("fg-relief-exact","105");
      await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")
        .items.find(i=>i.id==="fg-relief").slider.text()==="105%");
      await step("fg-spin",15);
      await press("fg-new-elevation-graph");
      await step("fg-new-elevation-output",5);
    }else{
      const canvas=el("fg-terrain-preview");
      const original=await canvas.locator("canvas").elementHandle();
      await el("fg-relief").press("ArrowRight");
      const b=await canvas.boundingBox();
      assert.ok(b?.width && b.height,"Preview lost its box after slider input");
      await wait("fg-new");
      assert.ok(await original.evaluate(c=>c.isConnected && c.getBoundingClientRect().width>0),"Preview canvas was replaced");
      await canvas.press("ArrowRight");
      await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")
        .items.find(i=>i.id==="fg-spin").slider.value()===47);
      await press("fg-reset-view");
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
    await press("fg-world-size-320");await run("fg-roughness","75");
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
    if(restore){
      const label=async id=>{
        await wait(id);
        return page.evaluate(id=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds").items.find(i=>i.id===id).label,id);
      };
      await press("fg-tile-0");
      await press("fg-delete");
      assert.equal(await label("fg-delete-yes"),"Delete The lookout");
      assert.match(await label("fg-delete-ask"),/The lookout.*High country/);
      await picture("9-confirm");
      await press("fg-delete-yes");
      assert.match(await label("fg-undelete"),/The lookout/);
      await picture("10-undo");
      await press("fg-undelete");
      assert.ok((await label("fg-tile-0")).startsWith("The lookout · "));
      assert.equal(recipeText(await page.evaluate(()=>window.__forge.recipe())),recipeText(r));
      await picture("11-restored");
    }
    if(!xr){
      const more=panel.locator("details");
      assert.equal(await more.evaluate(d=>d.open),false);
      await more.locator("summary").click();
      await el("fg-refresh").waitFor();
      const done=panel.getByRole("button",{name:"Close",exact:true});
      await (phone?done.tap():done.click());
      await panel.waitFor({state:"hidden"});
    }
    assert.deepEqual(errors,[]);
    console.log(device,"OK");
  }finally{await ctx.close();}
}
try{
  for(const d of restore?[process.argv[4]]:process.argv.length>2?process.argv.slice(2):times?["desk"]:devices){
    await walk(d);
    if(!restore&&d==="desk"&&!view&&!times)await walk("desk-1280x800",[1280,800]);
  }
}
finally{await browser.close();}
