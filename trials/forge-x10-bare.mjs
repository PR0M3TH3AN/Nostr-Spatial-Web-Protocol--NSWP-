// node trials/forge-x10-bare.mjs <joined dist> <out> headset
// A closed, synthetic session. Record actual direct draws under the material
// switch, before the real Forge frame callback advances the turn.
import assert from "node:assert/strict";
import {existsSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

function observe(){
  const f=window.__forge.theForge(),r=f.renderer,scene=f.kit.scene,gl=r.getContext();
  const {costs,x10Tour:tour}=f.group.userData, camera=f.kit.drawnWith.camera;
  const b=f.blockout,shade=b.coatings.shade;
  const methods=()=>[shade.rooms.sharpen,shade.probes.render,f.fx.roomCapture,f.fx.probe.step,
    f.surroundings?.step,b.water.ripples?.frame,b.atmosphere.rain.update,r.shadowMap.render,b.atmosphere.clouds?.air.sheet?.step];
  const normal=methods(),held=()=>methods().map((m,i)=>normal[i] && m!==normal[i]);
  const pose=()=>[...camera.parent.position.toArray(),...camera.parent.quaternion.toArray(),f.groundOffset,f.group.position.y]
    .map(n=>+n.toFixed(5));
  const before=pose(),budget=f.frameBudget.holding;
  const frames=[],compiles=[],direct=r.renderBufferDirect,after=scene.onAfterRender;
  for(const key of ["compileShader","linkProgram"]){
    const old=gl[key];
    gl[key]=function(...args){
      const run=costs.run;
      if(run?.running)compiles.push({key,phase:run.phase,at:run.at});
      return old.apply(this,args);
    };
  }
  function empty(){return {compact:0,water:0,draws:0,triangles:0,gray:0,solid:[],sides:[],eyes:[0,0]};}
  let frame=empty();
  r.renderBufferDirect=function(c,s,g,m,o,...args){
    const eye=r.xr.enabled ? r.xr.getCamera().cameras.indexOf(c) : -1;
    const info=r.info.render,calls=info.calls,tri=info.triangles;
    const result=direct.call(this,c,s,g,m,o,...args);
    const draws=info.calls-calls,triangles=info.triangles-tri;
    if(!draws)return result;
    if(eye<0){
      const t=r.getRenderTarget();
      if(t && !t.isXRRenderTarget)frame.sides.push([t.texture.name||o.name||"unnamed",draws,triangles]);
    }else if(s===scene){
      frame.eyes[eye]+=draws;
      if(o.wallSource)frame.compact+=triangles;
      if(o.name==="forge-water")frame.water+=triangles;
      frame.draws+=draws;frame.triangles+=triangles;
      if(o.isMesh && !m.transparent && m.colorWrite && !m.isShadowMaterial){
        frame.solid.push([eye,o.id,g.id,draws,triangles].join("/"));
        if(m===costs.room.picture?.gray){
          if(!m.isMeshBasicMaterial||m.map||m.lightMap||m.fog||m.color.getHex()!==0x888888)throw Error("Unexpected gray material");
          frame.gray++;
        }
      }
    }
    return result;
  };
  const observed=r.renderBufferDirect;
  scene.onAfterRender=function(...args){
    if(r.xr.enabled && args[2]===r.xr.getCamera()){
      const run=costs.run;
      if(run?.phase==="count"){
        const spot=tour.spot;
        if(spot?.id!=="control"||Math.hypot(f.localEye.x-spot.x,f.localEye.z-spot.z)>.15)throw Error("Wrong measuring position");
        frames.push({...frame,once:f.roomView.wallsOnce,solid:frame.solid.sort(),held:held(),programs:r.info.programs.length,at:run.at,
          name:run.order[run.at],away:costs.room.now,views:r.xr.getCamera().cameras.map(c=>c.viewport.toArray())});
      }
      frame=empty();
    }
    return after.apply(this,args);
  };
  window.bareReport=()=>({before,after:pose(),frames,compiles,turns:costs.run?.turns,
    restored:f.roomView.wallsOnce&&!f.sceneFrame&&!f.standingTest&&!tour.running&&!costs.room.picture&&f.frameBudget.holding===budget&&
      r.renderBufferDirect===observed&&!held().some(Boolean)});
  const controls=window.__nswpTest.controls,items=controls.view().sections.flatMap(s=>s.items);
  const label=id=>{const v=items.find(i=>i.id===id)?.label;return typeof v==="function"?v():v;};
  if(!label("fg-x10-bare-how")?.includes("The room turns gray for a few seconds at a time. That is the test.") ||
    label("fg-x10-bare")!=="What the bare room costs · about 1 minute")throw Error("Missing Travel notice or action");
  if(!controls.run("fg-x10-bare"))throw Error("Cannot start the test");
}

const [dist,out,mode]=process.argv.slice(2);
assert.ok(dist&&out&&mode==="headset"&&existsSync(resolve(dist,"x10/index.html"))&&existsSync(resolve(dist,"vercel.json")),
  "Expected <joined dist> <out> headset");
mkdirSync(out,{recursive:true});
const order=["full","plain","side-pictures","walls-once","walls-once","side-pictures","plain","full"],errors=[],pieces=[];
const save=data=>writeFileSync(resolve(out,"bare.json"),JSON.stringify({errors,pieces,...data},null,2));
const limit=setTimeout(()=>{errors.push("190 s deadline");save({});process.exit(2);},190000);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
let data={};
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:900},
    userAgent:"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 Chrome/150.0.0.0 OculusBrowser/41.0 Safari/537.36"});
  await ctx.routeWebSocket(/^wss?:/,s=>s.close());
  await headset(ctx);
  await serveForge(ctx,resolve(dist));
  await ctx.route("https://collect.relay.bitblocks.network/v1/automatic",route=>{
    const req=route.request();
    if(req.method()==="POST"){
      const body=req.postDataJSON();
      if(body.v===16)pieces.push(body);
    }
    return route.fulfill({status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST","access-control-allow-headers":"content-type"}});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(85000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text()))errors.push((m.text()+" "+m.location().url).slice(0,300));});
  await page.goto(origin+"/x10/#diagnostics");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]&&window.__forge.theForge().group.userData.costs);
  await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return window.__nswpTest.state.xr==="presenting"&&f.blockout.coatings.shade.rooms.place.ready&&!f.settling&&!f.group.userData.x10Tour.host.busy();
  });
  await page.evaluate(observe);
  await page.waitForFunction(()=>window.__forge.theForge().group.userData.x10Tour.running);
  for(const [i,name] of order.entries()){
    await page.waitForFunction(i=>{
      const {costs,x10Tour}=window.__forge.theForge().group.userData;
      return !x10Tour.running||costs.run?.phase==="count"&&costs.run.at===i;
    },i);
    await page.screenshot({path:resolve(out,(i+1)+"-"+name+".png")});
    assert.ok(await page.evaluate(i=>{
      const r=window.__forge.theForge().group.userData.costs.run;
      return r.running&&r.at===i&&r.phase==="count";
    },i),"No stable screenshot for turn "+(i+1));
  }
  await page.waitForFunction(()=>!window.__forge.theForge().group.userData.x10Tour.running);
  data=await page.evaluate(()=>window.bareReport());
  assert.deepEqual(data.after,data.before);
  assert.ok(data.restored);
  assert.deepEqual(data.turns.map(t=>t.name),order);
  assert.ok(data.turns.every(t=>t.seconds>=6));
  assert.deepEqual(data.compiles.filter(x=>x.phase!=="warm"),[]);
  assert.equal(new Set(data.frames.map(f=>f.programs)).size,1);
  const common=new Map();
  for(const [i,name] of order.entries()){
    const rows=data.frames.filter(f=>f.at===i);
    assert.ok(rows.length>0);
    for(const f of rows){
      assert.equal(f.away,name);
      assert.equal(f.once,name==="walls-once");
      assert.equal(f.compact>0,f.once);
      assert.equal(f.water===0,f.once);
      if(f.once)assert.ok(f.triangles<data.frames[0].triangles);
      assert.equal(f.name,name);
      assert.deepEqual(f.views,data.frames[0].views);
      assert.ok(f.solid.length&&f.eyes.every(n=>n>0));
      assert.equal(f.gray,name==="plain"?f.solid.length:0);
      if(name==="side-pictures"){
        assert.deepEqual(f.sides,[]);
        assert.ok(f.held[0]&&f.held[1]&&f.held[2]&&f.held[3]&&f.held[6]&&f.held[7]);
      }else assert.ok(!f.held.some(Boolean));
      // Geometry IDs, eyes, calls and actual triangle totals must coincide
      // on at least one steady frame of every turn.
      const signature=f.solid.join(",");
      common.set(signature,(common.get(signature)??0)|(1<<i));
    }
    console.log(i+1,name,rows.length,"frames",rows[0].draws,"eye draws",rows[0].triangles,"triangles",rows[0].programs,"programs");
  }
  assert.ok([...common.values()].includes(231),"Baseline solid lists differ");
  assert.ok([...common.values()].includes(24),"Compact solid lists differ");
  assert.equal(pieces.length,1);
  assert.equal(pieces[0].map,"x10-control");
  assert.ok(pieces[0].synthetic);
  assert.deepEqual(pieces[0].turns.map(t=>t[0]),order);
  assert.deepEqual(errors,[]);
}catch(e){errors.push(String(e));throw e;}
finally{clearTimeout(limit);save(data);await browser.close();}
