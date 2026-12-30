// node --import tsx trials/forge-far-scenery.mjs <dist> <out> desk|headset [--speed-tests]
// Only this sealed fixture supplies the next release's field or changes Y separately.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { pressTool } from "./forge-tools.mjs";
import { FORMAT_WAITING } from "../sites/forge/src/far-switch.ts";
import { newRecipe } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";

const [dist,dir,mode]=process.argv.slice(2);
assert.ok(dist && dir && ["desk","headset"].includes(mode));
const xr=mode==="headset", start=Date.now(), errors=[], results=[];
mkdirSync(dir,{recursive:true});
const out=id=>join(dir,"far-"+mode+"-"+id);
const deadline=setTimeout(()=>{console.error("Far scenery exceeded 190 seconds");process.exit(2);},190000);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1280,height:900}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr) await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))errors.push(m.text().slice(0,900));});
  const press=async(id,v)=>assert.ok(await page.evaluate(([id,v])=>window.__nswpTest.controls.run(id,v),[id,v]),id);
  const ready=()=>page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"] && window.__forge?.theForge()?.ready && window.__forge.theForge().root,null,{timeout:25000});
  const has=id=>page.waitForFunction(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(r=>r.id===id)),id);
  const root=()=>page.evaluate(()=>window.__forge.theForge().root);
  const waitRoot=key=>page.waitForFunction(key=>window.__forge.theForge().ready && window.__forge.theForge().root===key,key);
  const shot=async name=>{
    await page.waitForTimeout(320);
    await page.screenshot({path:out(name+".png")});
  };
  const sky=async()=>{
    if(xr) await press("arm-sky");
    else await pressTool(page.getByLabel("Forge workspace",{exact:true}),"Sky");
    await has("fg-far-use");
  };
  const click=async id=>{
    await has(id);
    if(xr)await press(id);
    else await page.getByLabel("Forge inspector",{exact:true}).locator('[data-id="'+id+'"]').click();
  };
  const base=side=>{
    const r=newRecipe(27,side);
    r.terrain.heightMm=0;
    r.studio={...studio(),surface:"natural",sky:0xbdd7df,sun:255,fill:121,azimuth:48,elevation:41};
    return r;
  };
  const load=async r=>{
    await ready();
    await page.evaluate(async r=>{
      const f=window.__forge.theForge();
      await f.load(r,"forge:far-trial:");
    },r);
    await ready();
  };
  await page.goto(origin+"/?recipe=/ravine.json",{timeout:20000});
  await ready();
  assert.ok(await page.evaluate(()=>window.__forge.recipe().edits.length>0 && !!window.__forge.theForge().far),"Use --far-scenery");
  await has("fg-as");
  await press("fg-as","Far ridges");
  await has("fg-tile-0");
  await load(base(64));
  if(xr){
    await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
    if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await press("vr");
    await page.waitForFunction(()=>window.__forge.theForge().inXR);
    await page.evaluate(()=>window.__forge.freezeBudget(true));
  }
  await sky();
  await click("fg-far-use");
  await has("fg-far-tile-0");
  if(!xr)await page.locator('[data-id="fg-far-tile-0"]').first().scrollIntoViewIfNeeded();
  await shot("picker");
  await click("fg-far-tile-0");
  // Its mesh is ready before the world has it. What Undo goes back to is the world with it.
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.ready && f.skybox.triangles>0 && f.recipe().studio?.backdrop;
  });
  const initial=await root();
  const backdrop=await page.evaluate(()=>window.__forge.recipe().studio.backdrop);
  assert.equal(backdrop.fit,undefined);
  assert.equal(backdrop.scale,8);
  await click("fg-far-move");
  const grips=()=>page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.ready && f.view.active && f.handles.visible && f.handles.source?.heightDot && f.skybox.mesh.visible;
  });
  await grips();
  await shot("table");
  // Hit the projected ring and dot. Desk uses pointer events. The simulated wrist
  // uses the same rays directly so a missing trigger between frames cannot cancel them.
  async function drag(lift) {
    await grips();
    const ends=await page.evaluate(([xr,lift])=>{
      // As the Forge does before each press and in each picture of the headset: the grips of what stands there now.
      const f=window.__forge.theForge(), h=f.handles;
      f.syncHandles();
      const span=h.root.children[0].scale.x;
      const point=v=>f.group.localToWorld(v.multiplyScalar(span).add(h.source.center));
      // The ring lies flat round the upright axis: from its right side a quarter turn on. The dot goes up the screen.
      const side=h.right.clone().setY(0).normalize(), on=side.clone().set(side.z,0,-side.x);
      const pts=lift?[point(h.corner),point(h.corner.addScaledVector(h.up,.59))]:[side,on].map(v=>point(v.multiplyScalar(1.22)));
      if(xr){
        const origin=f.group.localToWorld(h.eye.clone());
        const ray=p=>f.ray.ray.clone().set(origin,p.sub(origin).normalize());
        if(!h.point(ray(pts[0]),-1,true))throw Error("Grip missed");
        h.move(ray(pts[1]),-1);
        h.end(-1);
        return [];
      }
      const box=f.renderer.domElement.getBoundingClientRect();
      return pts.map(p=>{p.project(f.editorCamera);return [box.left+(1+p.x)*box.width/2,box.top+(1-p.y)*box.height/2];});
    },[xr,lift]);
    if(!xr){
      await page.mouse.move(...ends[0]);await page.mouse.down();
      await page.mouse.move(...ends[1],{steps:5});await page.mouse.up();
    }
    await page.waitForFunction(([y,lift])=>{
      const f=window.__forge.theForge(),v=f.blockout.state.backdrop;
      return f.ready && (lift?v.y<y:Math.abs(v.yaw-90)<=2);
    },[backdrop.y,lift]);
  }
  await drag(false);
  const turned=await root();
  await drag(true);
  await shot("lifted");
  await press("forge-undo"); await waitRoot(turned);
  await press("forge-undo"); await waitRoot(initial);
  await press("fg-far-size","6");
  await page.waitForFunction(()=>window.__forge.recipe().studio.backdrop.scale===10 && window.__forge.theForge().ready);
  const adjusted=await root();
  await press("fg-as","Framed hills");
  await has("fg-tile-1");
  await press("fg-far-clear");
  await page.waitForFunction(()=>!window.__forge.recipe().studio.backdrop && window.__forge.theForge().ready);
  await press("fg-tile-0");await has("fg-open");await press("fg-open");
  await waitRoot(adjusted);
  results.push({initial,turned,adjusted,reopened:await root()});
  if(!await page.evaluate(()=>window.__forge.theForge().exploring))await press(xr?"arm-explore":"fg-explore");
  await page.waitForFunction(()=>window.__forge.theForge().exploring && !window.__forge.theForge().view.active && window.__forge.theForge().ready);
  for(const side of [64,320,640]){
    const r=base(side);
    r.studio.backdrop=backdrop;
    await load(r);
    await page.evaluate(()=>{
      window.__nswpTest.teleport(0,0);window.__nswpTest.face(0,15);
      if(window.__xr)window.__xr.quaternion.set(Math.sin(Math.PI/24),0,0,Math.cos(Math.PI/24));
    });
    await page.waitForFunction(()=>window.__forge.theForge().skybox.mesh.visible);
    assert.equal(await page.evaluate(()=>window.__forge.theForge().skybox.mesh.scale.x),8);
    await shot(side+"-legacy");
    const before=await root();
    r.format=FORMAT_WAITING;
    r.studio.backdrop={...backdrop,fit:true};
    await load(r);
    const after=await root();
    assert.notEqual(before,after);
    const info=await page.evaluate(()=>{
      const f=window.__forge.theForge(),m=f.skybox.mesh;
      if(!f.recipe().studio.backdrop.fit||m.frustumCulled||!m.visible)throw Error("Fitted map not drawn");
      return {scale:m.scale.toArray(),triangles:f.skybox.triangles,far:f.camera.far,
        eyes:f.inXR?f.renderer.xr.getCamera().cameras.length:1,draws:f.renderer.info.render.calls};
    });
    assert.deepEqual(info.scale,Array(3).fill(side/8));
    assert.equal(info.eyes,xr?2:1);
    assert.ok(info.triangles>0 && info.triangles<=32000);
    results.push({side,before,after,...info});
    await shot(side+"-fit");
    if(side>64){
      await page.evaluate(()=>{
        const f=window.__forge.theForge(),r=f.recipe(),m=f.skybox.mesh;
        m.scale.y=8;m.position.y=(r.terrain.baseMm-8*r.studio.backdrop.y)/1000;
      });
      await shot(side+"-wide-only");
      await page.evaluate(()=>{
        const f=window.__forge.theForge(),r=f.recipe();
        f.skybox.place(r,r.studio.backdrop);
      });
    }
  }
  // The dedicated screen belongs to the joined build. Standalone scenery
  // has no alternative entry in Settings, Travel, or My Worlds.
  const visibleRows=()=>page.evaluate(()=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items.map(r=>r.id)));
  assert.deepEqual((await visibleRows()).filter(id=>id?.endsWith("-scenery")),[]);
  await page.goto(origin+"/?speed=1",{timeout:20000});
  await ready();
  const joined=await page.evaluate(()=>typeof window.__forge.theForge().speedCommand==="function");
  if(process.argv.includes("--speed-tests"))assert.ok(joined,"Missing joined Speed tests screen");
  if(joined){
    await page.waitForFunction(()=>window.__forge.theForge().speedExtras?.());
    const r=base(64);
    r.studio.backdrop=backdrop;
    await load(r);
    if(xr){
      await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
      if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await press("vr");
      await page.waitForFunction(()=>window.__forge.theForge().inXR);
    }
    await page.waitForFunction(()=>window.__forge.theForge().skybox.mesh.visible);
    const id="fg-speed-here-scenery";
    await has(id);
    assert.deepEqual((await visibleRows()).filter(id=>id?.endsWith("-scenery")),[id]);
    await press(id);
    await page.waitForFunction(()=>!!window.__forge.theForge().sceneFrame && !window.__forge.theForge().skybox.mesh.visible);
    await press(id);
    await page.waitForFunction(()=>!window.__forge.theForge().sceneFrame && window.__forge.theForge().skybox.mesh.visible);
    results.push({speedStop:true});
  }else results.push({speedStop:"Requires the joined Speed tests screen"});
  assert.deepEqual(errors,[]);
} finally {
  writeFileSync(out("results.json"),JSON.stringify({mode,elapsedMs:Date.now()-start,results,errors},null,2));
  await browser.close();
  clearTimeout(deadline);
}
