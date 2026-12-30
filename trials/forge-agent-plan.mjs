// node trials/forge-agent-plan.mjs <dist> <out> desk|phone|headset
// Imported ordinary drawing in an isolated browser context. No seat or signer.
import assert from "node:assert/strict";
import { mkdirSync,writeFileSync } from "node:fs";
import { resolve,join } from "node:path";
import { chromium } from "playwright-core";
import { SEALED,GRAPHICS,fulfill,siteRules } from "./lib.mjs";
import { clearing } from "./forge-agent-clearing.mjs";
import { headset,origin,serveForge } from "./forge-seat-page.mjs";

const [folder,out,mode]=process.argv.slice(2);
assert.ok(folder&&out&&["desk","phone","headset"].includes(mode));
const dist=resolve(folder),xr=mode==="headset",phone=mode==="phone",file=name=>join(out,"agent-plan-"+mode+"-"+name);
mkdirSync(out,{recursive:true});
const errors=[],states=[],started=Date.now();
let passed=false,browser;
const save=()=>writeFileSync(file("results.json"),JSON.stringify({mode,passed,ms:Date.now()-started,errors,states},null,2));
const deadline=setTimeout(()=>{errors.push("Exceeded 190 seconds");save();process.exit(2);},190000);
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",hasTouch:phone,isMobile:phone,viewport:phone?{width:390,height:844}:{width:xr?1600:1360,height:900}});
  await ctx.routeWebSocket(/^wss?:/,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,dist);
  await ctx.route(origin+"/clearing.json",route=>fulfill(route,{status:200,headers:siteRules(dist)("/clearing.json"),
    contentType:"application/json",body:JSON.stringify(clearing)}));
  const page=await ctx.newPage(),ev=(fn,arg)=>page.evaluate(fn,arg);
  page.setDefaultTimeout(18000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/THREE\.WebGLProgram|GL_INVALID|shader error/i.test(m.text()))errors.push(m.text().slice(0,500));});
  const open=async query=>{
    await page.goto(origin+query,{timeout:30000});
    await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:35000});
    const start=page.getByRole("button",{name:"Start creating",exact:true});
    if(await start.isVisible())await start.click();
    if(xr){
      await ev(()=>{
        window.__xr.position.set(0,1.6,0);
        if(window.__nswpTest.state.xr!=="presenting")window.__nswpTest.controls.run("vr");
      });
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await ev(()=>{
      const f=window.__forge.theForge(),c=window.__nswpTest.controls;
      if(f.exploring)c.run("fg-explore");
      if(f.view.active)c.run("forge-view");
    });
    await page.waitForFunction(()=>{const f=window.__forge.theForge();return !f.view.active&&!f.playing&&f.ready&&!f.transitioning;});
    await ev(()=>{
      const t=window.__nswpTest;
      t.teleport(0,4.5);t.face(0,-16);
      if(window.__xr){
        const angle=-Math.PI/22;
        window.__xr.quaternion.set(Math.sin(angle),0,0,Math.cos(angle));
        const l=window.__xr.controllers.left;
        l.position.set(.17,1.24,-.43);l.quaternion.set(-.270598,-.653281,.270598,.653281);
        t.controls.signal("show:forge");
      }
    });
    await page.waitForTimeout(600);
    await page.waitForFunction(()=>!!window.__forge.theForge().standing);
  };
  const button=key=>page.locator('.local-plan [data-id="fg-agent-plan-'+key+'"]');
  async function ready(key){
    if(!xr){await button(key).waitFor({state:"visible"});return;}
    await page.waitForFunction(key=>{
      const get=v=>typeof v==="function"?v():v;
      return window.__nswpTest.controls.view().sections.flatMap(s=>s.items).some(i=>(i.id==="fg-agent-plan-"+key||i.id.startsWith("fg-agent-plan-"+key+"-"))&&!get(i.hidden));
    },key);
  }
  const press=async key=>{
    await ready(key);
    if(!xr)return phone?button(key).tap():button(key).click();
    // Hold the controller still on the drawn row, then squeeze once.
    const label=await ev(key=>{
      const t=window.__nswpTest;
      if(!t.console.section)t.controls.signal("show:forge");
      const i=t.controls.view().sections.flatMap(s=>s.items).find(i=>(i.id==="fg-agent-plan-"+key||i.id.startsWith("fg-agent-plan-"+key+"-")));
      return typeof i.label==="function"?i.label():i.label;
    },key);
    await page.waitForFunction(label=>window.__nswpTest.console.sheet?.whereIs(label),label);
    for(let i=0;i<2;i++){
      await ev(label=>{
        const con=window.__nswpTest.console,at=con.sheet.whereIs(label);
        let top=con.group;while(top.parent)top=top.parent;
        let camera;top.traverse(o=>{if(!camera&&o.isPerspectiveCamera&&o.parent&&o.parent!==top)camera=o;});
        const rig=camera.parent;rig.updateMatrixWorld(true);
        const eye=camera.getWorldPosition(camera.position.clone());
        const p=rig.worldToLocal(eye.clone().set(eye.x+.2,eye.y-.2,eye.z-.1));
        const d=rig.worldToLocal(eye.clone().set(...at)).sub(p).normalize(),w=1-d.z,n=Math.hypot(d.y,-d.x,w)||1;
        const right=window.__xr.controllers.right;
        right.position.set(p.x,p.y,p.z);right.quaternion.set(d.y/n,-d.x/n,0,w/n);
      },label);
      await page.waitForTimeout(280);
    }
    await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",1));
    await page.waitForTimeout(220);
    await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",0));
  };
  async function picture(name){
    await page.waitForTimeout(240);
    const state=await ev(()=>{
      const f=window.__forge.theForge(),s=f.recipe().studio;
      return {root:f.root,steps:f.steps,kept:f.workshopPage().kept(),outlines:!!f.group.getObjectByName("forge-plan"),
        fires:s?.effects?.filter(e=>e.burst==="Fire").length??0,plants:s?.plants?.length,models:s?.models?.flatMap(m=>m.poses).length??0,
        guests:f.guest?.allowed.open};
    });
    states.push({name,...state});
    assert.equal(state.guests,false);
    await page.screenshot({path:file(name+".png")});
    if(xr&&name==="preview"){
      const png=await ev(()=>{
        let best;
        window.__nswpTest.console.group.traverse(o=>{
          const c=o.material?.map?.image;
          if(c?.toDataURL&&(!best||c.width*c.height>best.width*best.height))best=c;
        });
        return best?.toDataURL();
      });
      assert.ok(png);writeFileSync(file("wrist.png"),Buffer.from(png.split(",")[1],"base64"));
    }
    return state;
  }
  const idle=async()=>{
    await page.locator(".local-plan").waitFor({state:"detached"});
    // The strip is never there in a headset, and taking back takes its time. The rows on the wrist go once it is done.
    if(xr)await page.waitForFunction(()=>!window.__nswpTest.controls.view().sections.flatMap(s=>s.items).some(i=>i.id.startsWith("fg-agent-plan-")),null,{timeout:5000}).catch(()=>{});
    const rows=await ev(()=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items).filter(i=>i.id.startsWith("fg-agent-plan-")).map(i=>i.label));
    assert.equal(rows.length>0,false,"still there: "+rows.join(" · "));
  };
  const offer=async()=>{
    const answer=await ev(()=>window.__forge.theForge().offerCamp());
    assert.ok(answer.ok,answer.error);
    await ready("build");
  };
  await open("/?recipe=/clearing.json");await idle();
  const before=await picture("before");
  assert.equal(before.plants,2);
  await offer();
  if(!xr){
    const bounds=await page.locator(".local-plan").boundingBox();
    assert.ok(bounds.x>=0&&bounds.x+bounds.width<=page.viewportSize().width);
  }
  const dry=await picture("preview");
  assert.ok(dry.outlines);assert.equal(dry.root,before.root);assert.equal(dry.steps,before.steps);
  if(xr){
    await ev(()=>window.__nswpTest.console.setOpen(false));
    await page.waitForTimeout(400);
    await page.screenshot({path:file("outlines.png")});
  }
  await press("change");await press("vary");await ready("build");await picture("smaller");
  await press("no");await idle();
  assert.equal((await picture("declined")).root,before.root);
  await offer();
  await ev(()=>{
    const f=window.__forge.theForge();window.roots=[];
    function sample(){
      if(window.roots.at(-1)!==f.root)window.roots.push(f.root);
      if(!window.recorded)(window.__xr?f.renderer.xr.getSession():window).requestAnimationFrame(sample);
    }
    sample();
  });
  await press("build");await ready("back");
  const built=await picture("camp");
  const stages=await ev(()=>{window.recorded=true;return window.roots;});
  states.push({stages});
  assert.ok(stages.length>=3);assert.equal(built.steps,before.steps+1);assert.equal(built.plants,2);
  assert.equal(built.fires,1);assert.equal(built.models,13);assert.ok(built.kept&&!built.outlines);
  await press("back");await idle();
  assert.equal((await picture("taken-back")).root,before.root);
  await offer();await press("build");await ready("back");
  await press("keep");await idle();
  const final=await picture("kept");assert.equal(final.root,built.root);
  await open("/?resume=1");
  const returned=await picture("reopened");
  assert.equal(returned.root,final.root);assert.equal(returned.fires,1);
  assert.deepEqual(errors,[]);
  passed=true;
}catch(error){
  errors.push(String(error));throw error;
}finally{
  save();await browser?.close();clearTimeout(deadline);
}
