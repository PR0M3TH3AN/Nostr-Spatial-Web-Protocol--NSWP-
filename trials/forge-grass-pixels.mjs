// node trials/forge-grass-pixels.mjs <joined-dist> <candidate-dist> <out> desk|headset
// Independent loads of a pre-choice world. Never set the grass switch,
// cycle the drawing mode or use a candidate's "before" as the reference.
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,ROOT,SEALED} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";
import {grassField} from "./forge-grass-field.mjs";

const [joined,candidate,output,device]=process.argv.slice(2);
assert(joined && candidate && output && ["desk","headset"].includes(device),
  "Expected <joined-dist> <candidate-dist> <out> desk|headset");
assert.notEqual(resolve(joined),resolve(candidate),"Use separate builds");
assert(!readFileSync(join(joined,"app.js")).equals(readFileSync(join(candidate,"app.js"))),"Identical bundles");
const source="examples/fern-falls.json";
const world=grassField(JSON.parse(readFileSync(join(existsSync(join(joined,source))?joined:join(ROOT,"sites/forge"),source),"utf8")));
assert(!("newGrass" in world.studio || "cover" in world.studio));
const out=resolve(output), xr=device==="headset", rows=[], errors=[];
mkdirSync(out,{recursive:true});
const started=Date.now();
const save=()=>writeFileSync(join(out,device+"-pixels.json"),JSON.stringify({
  device,joined,candidate,elapsedMs:Date.now()-started,rows,errors,
},null,2));
const timer=setTimeout(()=>{errors.push("Timed out");save();process.exit(2);},59000).unref();

// Decode the PNGs losslessly and compare every channel of every displayed
// pixel, including both eyes and any interface. No crop or error tolerance.
async function compare({a,b}) {
  async function decode(bytes) {
    const png=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));
    const bitmap=await createImageBitmap(new Blob([png],{type:"image/png"}),{colorSpaceConversion:"none"});
    const {width,height}=bitmap, ctx=new OffscreenCanvas(width,height).getContext("2d");
    ctx.drawImage(bitmap,0,0);
    bitmap.close();
    return ctx.getImageData(0,0,width,height);
  }
  const left=await decode(a),right=await decode(b);
  const {width,height,data}=left;
  if(width!==right.width||height!==right.height)throw Error("Frame size changed");
  let changed=0,maxDelta=0,green=0;
  for(let i=0;i<data.length;i+=4) {
    let peak=0;
    for(let j=i;j<i+4;j++)peak=Math.max(peak,Math.abs(data[j]-right.data[j]));
    if(peak)changed++;
    maxDelta=Math.max(maxDelta,peak);
    if(data[i+1]>data[i+2]+12 && data[i+1]>data[i])green++;
  }
  return {width,height,green,changed,maxDelta};
}

const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const reference=new Map();
try {
  for(const [label,dist] of [["joined",joined],["candidate",candidate]]) {
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1440:1152,height:720}});
    await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    if(xr)await headset(ctx);
    await serveForge(ctx,resolve(dist));
    await ctx.route(origin+"/old-field.json",route=>route.fulfill({json:world}));
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))errors.push(m.text().slice(0,800));});
    await page.goto(origin+"/?recipe=/old-field.json");
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]);
    if(xr) {
      await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await page.evaluate(()=>{
      const f=window.__forge.theForge(), {wind,atmosphere:air}=f.blockout;
      window.__forge.freezeBudget?.(true);
      f.explore(true);
      // Stop phase drift while retaining the world's wind direction and strength.
      const advance=wind.advance.bind(wind), update=air.update.bind(air);
      wind.initialized=false;
      wind.advance=()=>{advance(0,true);wind.clock.value=3;wind.drift.value.set(0,0);};
      air.update=(_dt,_motion,...args)=>{air.uniforms.drift.value.set(0,0);update(0,false,...args);};
    });
    await page.waitForFunction(()=>{
      const f=window.__forge.theForge(), p=f.blockout.planting;
      return f.ready && !f.view.active && !f.refining && !p.generated.taking && !p.cards.taking;
    });
    for(const [name,x,z,height,pitch] of [["standing",-16,18,1.6,-58],["close",-16,18,.4,-62],["meadow",0,20,1.6,-54]]) {
      const pose=await page.evaluate(([x,z,height,pitch])=>new Promise(resolve=>{
        const f=window.__forge.theForge(), p=f.blockout.planting, t=window.__nswpTest;
        f.groundOffset=f.groundBelow(f.recipe(),x,z,24);
        t.teleport(x,z);
        t.face(0,pitch);
        if(window.__xr) {
          const a=pitch*Math.PI/360;
          window.__xr.position.set(0,height,0);
          window.__xr.quaternion.set(Math.sin(a),0,0,Math.cos(a));
        } else f.camera.position.y=height;
        let warm=10;
        f.sceneFrame=()=>{
          if(warm-->0)return;
          f.sceneFrame=undefined;
          const patches=[...p.batches.values()].filter(o=>o.visible&&o.name==="forge-grass");
          resolve({eye:f.localEye.toArray(),direction:f.camera.matrixWorld.elements.slice(8,11),
            choice:p.grassCover??null,roots:p.instances.filter(r=>r.kind==="grass").length,
            triangles:patches.map(o=>o.geometry.index.count/3).sort((a,b)=>a-b)});
        };
      }),[x,z,height,pitch]);
      assert.equal(pose.choice,label==="joined"?null:false);
      assert.equal(await page.evaluate(()=>window.__forge.recipe().studio.plants.length),16384);
      // The pond and placement tests exclude a fraction of the saved roots.
      assert(pose.roots>16000);
      assert(pose.triangles.includes(24) && pose.triangles.every(t=>[8,16,24].includes(t)),"Legacy batches required");
      const file=device+"-pixels-"+name+"-"+label+".png";
      const png=(await page.screenshot({path:join(out,file)})).toString("base64");
      const stable=await page.evaluate(compare,{a:png,b:(await page.screenshot()).toString("base64")});
      if(stable.changed || stable.green<stable.width*stable.height*.1)errors.push(label+" "+name+" changed at rest or has no grass");
      const row={label,name,file,pose,stable};
      const prior=reference.get(name);
      if(!prior)reference.set(name,{pose,png});
      else {
        assert.equal(pose.roots,prior.pose.roots);
        assert.deepEqual(pose.triangles,prior.pose.triangles);
        assert.deepEqual(pose.eye,prior.pose.eye);
        assert.deepEqual(pose.direction,prior.pose.direction);
        row.difference=await page.evaluate(compare,{a:prior.png,b:png});
        if(row.difference.changed)errors.push(name+" differs by "+row.difference.changed+" pixels");
      }
      rows.push(row);
      save();
      console.log(JSON.stringify(row));
    }
    await ctx.close();
  }
  assert.deepEqual(errors,[]);
} catch(e) {
  errors.push(String(e));
  throw e;
} finally {
  clearTimeout(timer);
  save();
  await browser.close();
}
