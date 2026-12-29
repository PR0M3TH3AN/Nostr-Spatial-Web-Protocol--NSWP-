// node trials/forge-cast.mjs <dist built with --cast> <out> desk|headset
// The ordinary guest draft in a fresh context. Aim with a mouse or IWER,
// hit the moving dog and size track by ray, then reopen the saved guest draft.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve,join } from "node:path";
import { chromium } from "playwright-core";
import { SEALED,GRAPHICS } from "./lib.mjs";
import { origin,headset,serveForge } from "./forge-seat-page.mjs";

const [folder,pictures,mode]=process.argv.slice(2);
assert(folder&&pictures&&["desk","headset"].includes(mode),"Give dist, out and desk or headset");
const dist=resolve(folder),out=resolve(pictures),xr=mode==="headset";
mkdirSync(out,{recursive:true});
const report={mode,ok:false,errors:[],shots:[],stages:{},started:Date.now()};
const write=()=>writeFileSync(join(out,mode+"-results.json"),JSON.stringify({...report,ms:Date.now()-report.started},null,2));
const timer=setTimeout(()=>{report.errors.push("Time limit");write();process.exit(2);},190000);
let browser,page;
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1500,height:930}});
  await ctx.routeWebSocket(/^wss?:\/\//,socket=>socket.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,dist);
  page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror",e=>report.errors.push(e.message));
  page.on("console",m=>{
    if(m.type()==="error"||/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))
      report.errors.push(m.text().slice(0,600));
  });
  const ev=(fn,arg)=>page.evaluate(fn,arg);
  const until=(fn,arg,timeout=12000)=>page.waitForFunction(fn,arg,{timeout});
  const frames=async(n=2)=>{
    const before=await ev(()=>window.__nswpTest.framesDrawn());
    await until(last=>window.__nswpTest.framesDrawn()>=last,before+n);
  };
  const ready=()=>until(()=>{
    const f=window.__forge?.theForge?.();
    return window.__nswpTest?.state["forge-ready"]&&f?.ready&&!f.switching&&!f.transitioning&&!!f.camera;
  },null,36000);
  const state=()=>ev(()=>window.__forge.theForge().cast.stats());
  const shot=async name=>{
    await frames();
    const path=join(out,mode+"-"+name+".png");
    report.stages[name]=await state();
    await page.screenshot({path});report.shots.push(path);write();
  };
  const toolbar=page.getByLabel("Forge workspace",{exact:true});
  const panel=page.getByLabel("Forge inspector",{exact:true});
  const wrist=async id=>{
    await until(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);
    assert(await ev(id=>window.__nswpTest.controls.run(id),id),id);
  };
  const key=async name=>{
    if(xr)await wrist("arm-"+name.toLowerCase());
    else await toolbar.locator('[data-tool="'+name+'"]').click();
    await frames();
  };
  const act=async suffix=>{
    const id="fg-cast-"+suffix;
    if(xr)await wrist(id);
    else await panel.locator('button[data-id="'+id+'"]').click();
    await frames();
  };
  const count=async n=>until(n=>{
    const f=window.__forge.theForge(),s=f.cast.stats();
    return f.ready&&!f.switching&&s.characters.length===n&&(s.count??0)===n&&
      (!n||s.members.every(m=>!m.hidden&&!m.planning));
  },n,22000);
  async function arm(up){
    if(!xr)return;
    await ev(up=>{
      const t=window.__nswpTest,l=window.__xr.controllers.left;
      if(up){
        l.position.set(.17,1.24,-.43);
        l.quaternion.set(-.270598,-.653281,.270598,.653281);
        if(!t.console.section)t.controls.signal("show:forge");
      }else{
        l.position.set(-.36,.75,-.15);l.quaternion.set(0,0,0,1);
      }
    },up);
    await frames(4);
  }
  // Start each gesture on the real table, in its current orientation.
  async function point(x,z){
    const pixel=await ev(({x,z,xr})=>{
      const f=window.__forge.theForge(),camera=f.camera;
      const p=f.group.localToWorld(f.group.position.clone().set(x,f.recipe().terrain.baseMm/1000,z));
      if(!xr){
        p.project(camera);
        const r=f.renderer.domElement.getBoundingClientRect();
        return [r.x+(1+p.x)*r.width/2,r.y+(1-p.y)*r.height/2];
      }
      const h=window.__xr.controllers.right;
      h.position.set(.15,1.35,-.24);
      const rot=camera.getWorldQuaternion(camera.quaternion.clone()).invert();
      const dir=p.sub(f.kit.head).applyQuaternion(rot).add(window.__xr.position).sub(h.position).normalize();
      const q=rot.setFromUnitVectors(dir.clone().set(0,0,-1),dir);
      h.quaternion.set(q.x,q.y,q.z,q.w);
    },{x,z,xr});
    if(pixel)await page.mouse.move(...pixel);
    await frames(3);
  }
  const press=async down=>{
    if(xr)await ev(v=>window.__xr.controllers.right.updateButtonValue("trigger",v),Number(down));
    else if(down)await page.mouse.down();else await page.mouse.up();
    await frames(3);
  };
  // Aim at the actual painted workspace after it settles over the wrist.
  // A missing or clipped target must fail here, even if its action exists.
  async function wristRay(label){
    await until(label=>!!window.__nswpTest.console.sheet?.whereIs(label),label);
    let previous,stable=0;
    for(let n=0;n<24&&stable<2;n++){
      const spot=await ev(label=>{
        const con=window.__nswpTest.console,at=con.sheet.whereIs(label);
        if(!at)return null;
        let root=con.group,camera;
        while(root.parent)root=root.parent;
        root.traverse(o=>{if(!camera&&o.isPerspectiveCamera&&o.parent&&o.parent!==root)camera=o;});
        const rig=camera.parent,right=window.__xr.controllers.right;
        rig.updateMatrixWorld(true);
        const eye=camera.getWorldPosition(camera.position.clone());
        const hand=rig.worldToLocal(eye.clone().set(eye.x+.2,eye.y-.2,eye.z-.1));
        const dir=rig.worldToLocal(eye.clone().set(...at)).sub(hand).normalize();
        const q=camera.quaternion.clone().setFromUnitVectors(eye.set(0,0,-1),dir);
        right.position.set(hand.x,hand.y,hand.z);
        right.quaternion.set(q.x,q.y,q.z,q.w);
        return at;
      },label);
      assert(spot,"Missing wrist target "+label);
      stable=previous&&Math.hypot(...spot.map((v,i)=>v-previous[i]))<.002?stable+1:0;
      previous=spot;
      await frames(3);
    }
    assert(stable===2,"Wrist still moving at "+label);
    await press(true);await press(false);
  }
  async function drag(from,to,preview=false){
    await arm(false);
    await point(...from);
    if(preview){
      await until(()=>!!window.__forge.theForge().cast.stats().preview);
      await shot("preview");
    }
    await press(true);
    await until(()=>window.__forge.theForge().cast.dragging);
    await point(...to);
    await press(false);
    await until(()=>!window.__forge.theForge().cast.dragging);
    await ready();
    await arm(true);
  }
  await page.goto(origin+"/");
  await ready();
  assert(await ev(()=>window.__forge.theForge().cast?.writable),"Use a --cast build");
  if(xr){
    await ev(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
    await until(()=>window.__nswpTest.state.xr==="presenting");
    await frames(6);
    await arm(true);
  }else{
    const start=page.getByRole("button",{name:"Start creating"});
    await page.waitForTimeout(1300);
    if(await start.isVisible())await start.click();
  }
  await key("Characters");
  await until(()=>!!window.__forge.theForge().cast.stats().pictures,null,25000);
  await shot("moving");
  if(xr)await wristRay("Dog");
  else await act("character-moving-dog");
  await until(()=>window.__forge.theForge().cast.stats().ready);
  await drag([-4,0],[-1,0],true);
  await count(1);
  const placed=(await state()).characters[0];
  assert.equal(placed.who,"dog");assert.equal(placed.mode,"roam");
  assert(Math.abs(placed.turn-90)<15,"drag faces right");
  await shot("walking");
  await key("Undo");await count(0);
  await key("Redo");await count(1);
  assert.deepEqual((await state()).characters,[placed]);
  await act("pick-0");
  const home=[placed.x/1000,placed.z/1000];
  await act("ring");
  await drag([home[0]+3,home[1]],[home[0]+5,home[1]]);
  await count(1);
  assert((await state()).characters[0].ring>4100);
  await shot("ring");
  await act("stay");await count(1);
  await act("move");await drag([-3,-2],[-3,0]);await count(1);
  await act("turn");await drag([-3,-4],[-3,-5]);await count(1);
  const moved=(await state()).characters[0];
  assert.equal(moved.mode,"stay");assert(Math.abs(moved.turn-180)<20);
  assert(Math.hypot(moved.x-placed.x,moved.z-placed.z)>1000);
  const sizeId="fg-cast-size";
  if(xr)await wristRay("Size@0.5");
  else await panel.locator('input[type="range"][data-id="'+sizeId+'"]').press("ArrowRight");
  await until(()=>window.__forge.theForge().recipe().studio.cast[0].size>100);
  await count(1);
  await act("follow");await count(1);
  await act("back");await act("standing");await shot("standing");
  await act("character-standing-mara");
  await until(()=>window.__forge.theForge().cast.stats().ready);
  await drag([3,-1],[3,1]);
  await count(2);
  assert.equal((await state()).characters[1].mode,"stay");
  await act("remove");await count(1);
  await key("Undo");await count(2);
  const saved=(await state()).characters;
  assert.equal(saved[0].mode,"follow");
  await until(()=>window.__forge.theForge().displayed.saved);
  await shot("two");
  await key("Explore");
  await until(()=>{const f=window.__forge.theForge();return f.playing&&!f.view.active&&!f.transitioning;});
  await until(()=>{
    const s=window.__forge.theForge().cast.stats(),dog=s.members[0],a=s.characters[0];
    return Math.hypot(dog.x-a.x/1000,dog.z-a.z/1000)>.5;
  });
  await shot("following");
  if(xr)await ev(()=>window.__forge.theForge().renderer.xr.getSession().end());
  await page.goto(origin+"/?resume=1");
  await ready();await count(2);
  assert.deepEqual((await state()).characters,saved);
  assert.equal(await ev(()=>window.__forge.theForge().cast.followed(1)),false);
  const dog=(await state()).members[0];
  assert(Math.hypot(dog.x-saved[0].x/1000,dog.z-saved[0].z/1000)<.01);
  await shot("returned");
  assert.deepEqual(report.errors,[]);
  report.ok=true;
}catch(e){
  report.errors.push(String(e));
  if(page&&!page.isClosed()){
    await page.screenshot({path:join(out,mode+"-failure.png"),timeout:4000}).catch(()=>{});
    report.last=await page.evaluate(()=>window.__forge?.theForge?.()?.cast?.stats()).catch(()=>null);
  }
  throw e;
}finally{
  write();await browser?.close();clearTimeout(timer);
}
