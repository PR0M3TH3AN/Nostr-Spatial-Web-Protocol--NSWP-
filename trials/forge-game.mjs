// node trials/forge-game.mjs --measure
// node trials/forge-game.mjs <dist> <out> desk|headset layers
// The terrain worker in dist must have __forgeLayers=true. The runner
// supplies the preview adapter until the shared editor hooks are available.
import "tsx/esm";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

globalThis.__forgeLayers = true;
const { layerTools } = await import("../sites/forge/src/layers-seeds.ts");
const { captureLayers, reviewGround } = await import("../sites/forge/src/layers-ground.ts");
const { fieldReader, chunkField, keyOf, candidateChunks } = await import("../sites/forge/src/voxel/field.ts");
const { rootStride } = await import("../sites/forge/src/prepared-roots.ts");
const { normalize, recipeText } = await import("../sites/forge/src/voxel/recipe.ts");
const { studio } = await import("../sites/forge/src/voxel/studio.ts");
const { readBudget } = await import("../sites/forge/src/voxel/sculpt-budget.ts");
const { original } = await import("../sites/forge/src/catalog.ts");
const digest = v=>createHash("sha256").update(v).digest("hex");
const hash = v=>digest(JSON.stringify(v));
const tools = layerTools("?layers=1");
const initial = 20261108;
const summit = {cx:-2,cy:0,cz:-1};
const peak = {id:1,op:"add",radiusMm:4000,pointsMm:[[-9200,4000,-4500]],
  profile:{curve:"round",form:"mountain",core:25,height:1600,noise:60,scale:3000}};
const cave = {id:2,op:"dig",radiusMm:1300,pointsMm:[[-9200,3000,-4500],[-9200,3900,1100]]};
const fixture = normalize({
  seed:initial,terrain:{heightMm:1800},edits:[peak,cave],
  studio:{...studio(),surface:"natural",paint:original,
    blocks:[{type:"room",x:1600,y:3830,z:1000,w:5400,d:4400,h:3600,thickness:150,
      door:"-X",windows:true,roof:true,roofStyle:"gable",finish:"orange"}],
    marks:[
      {kind:"river",after:1,radius:1200,depth:700,natural:true,
        points:[[-23000,9200,4000],[-10500,7400,3900],[0,8100,3800],[9500,6500,3700],[23000,7300,3600]]},
      {kind:"forest",radius:7000,points:[[8000,-9000,4000],[14000,-8000,4000]],scale:90},
      {kind:"clear",radius:3000,points:[[11000,-8500,4000]]},
      {kind:"road",radius:1200,points:[[-1800,-16000,4000],[-1400,3000,4000],[500,3500,4000]],
        road:{surface:"dirt",line:"None",walk:0}},
    ],plants:[{kind:"pine",x:-3200,z:-3200}],
    rules:[{when:"enter",area:1,channel:2,set:"on"}],
  },
});
readBudget(fixture);

function authored(view) {
  const {seed,terrain,...made}=view.world;
  const roots=view.roots, rows=[];
  for(let k=0;k<roots.rows.length;k+=rootStride){
    // Only vertical contact and the top of that same instance may follow.
    rows.push(Array.from(roots.rows.subarray(k,k+rootStride)).filter((_,i)=>i!==2 && i!==10));
  }
  return {made,designs:roots.designs,rows,heights:[...view.heights]};
}

function compare() {
  const bytes=recipeText(fixture);
  const first=captureLayers(fixture,tools);
  const reference=authored(first);
  assert.ok(reference.rows.length>5);
  assert.ok(!reference.rows.some(row=>Math.hypot(row[1]-11,row[2]+8.5)<1.5),"empty clearing");
  const altered=structuredClone(first);
  altered.world.studio.marks.splice(2,1);
  assert.notEqual(hash(authored(altered)),hash(reference),"notice a missing clearing");
  const frames=[];
  let view=first;
  for(const [label,seed] of [["start",initial],["second",initial+1],["third",initial+2],["back",initial]]){
    const review=label==="start"?{view,concerns:[]}:reviewGround(view,{seed},new Map(),new Set());
    view=review.view;
    assert.deepEqual(authored(view),reference,label+" changed hand work");
    assert.equal(recipeText(fixture),bytes);
    const field=digest(chunkField(view.world,summit).values);
    if(seed!==initial) {
      assert.notEqual(field,digest(chunkField({...fixture,seed},summit).values),"control must notice another relief");
    }
    frames.push({label,view,summary:{label,seed,field,authored:hash(authored(view)),roots:reference.rows.length,
      concerns:review.concerns.map(c=>c.words)}});
  }
  assert.equal(new Set(frames.map(f=>f.summary.field)).size,3);
  assert.deepEqual(view,first);
  return frames;
}

// Fixed orthographic light on the actual terrain triangles. This also
// runs on machines without a browser. Keep GPU captures a separate check.
async function comparePixels(first) {
  const {meshChunk}=await import("../sites/forge/src/voxel/mc.ts");
  const {Mesh,BufferGeometry,BufferAttribute,Raycaster,Vector3}=await import("three");
  function pixels(r) {
    const mesh=meshChunk(chunkField(r,summit),250);
    const g=new BufferGeometry();
    g.setAttribute("position",new BufferAttribute(mesh.positions,3));
    g.setAttribute("normal",new BufferAttribute(mesh.normals,3));
    g.setIndex(new BufferAttribute(mesh.indices,1));
    const mountain=new Mesh(g);
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
    const light=new Vector3(-2,3,1).normalize();
    const out=new Uint8ClampedArray(48*48);
    for(let i=0;i<out.length;i++){
      ray.ray.origin.set(-12.8+(i%48+.5)*.1,10,-7.2+(Math.floor(i/48)+.5)*.1);
      const hit=ray.intersectObject(mountain,false)[0];
      if(hit)out[i]=30+225*hit.normal.normalize().dot(light);
    }
    g.dispose();
    mountain.material.dispose();
    return out;
  }
  const original=pixels(fixture);
  const changed=structuredClone(first.world);
  changed.edits[0].reliefSeed++;
  const different=r=>pixels(r).reduce((count,v,i)=>count+(v!==original[i]),0);
  const comparison={pixels:original.length,protectedDifferences:different(first.world),
    wrongNumberDifferences:different(changed),reference:digest(original)};
  assert.equal(comparison.reference,"618eec663994d7a0160b2f85b8c13cb9f400c95c0de08ef2f366dea32c217ebd");
  assert.equal(comparison.protectedDifferences,0);
  assert.ok(comparison.wrongNumberDifferences>0,"a changed relief should change the picture");
  console.log(comparison);
}

// A paired sample of one fine dab. Excludes the scheduler, worker transport,
// admission, mesh, page and GPU. Never a release or device latency check.
function measure() {
  const a={...fixture,studio:undefined,edits:[peak]}, b=tools.protect(a);
  const times=[[],[]];
  let check=0;
  for(let i=0;i<36;i++){
    for(const index of (i%2?[0,1]:[1,0])){
      const start=performance.now();
      const r=index?b:a;
      const top=fieldReader(r).top;
      for(let j=-16;j<=16;j++)check+=top(-9200+j*250,-4500);
      if(i>=6)times[index].push(performance.now()-start);
    }
  }
  assert.ok(check>0);
  return times.map((values,i)=>{
    values.sort((a,b)=>a-b);
    return {path:i?"protected":"legacy",medianMs:+values[15].toFixed(4),p95Ms:+values[28].toFixed(4)};
  });
}

// A small stroke contained in one 8 m chunk. Include press, field and
// meshing. Alternate order. Exclude transport, input and display time.
async function measureDab() {
  const {meshChunk}=await import("../sites/forge/src/voxel/mc.ts");
  const base=normalize({seed:initial,terrain:{heightMm:0}});
  const stroke={...peak,radiusMm:1750,pointsMm:[[4000,4000,4000]],profile:{...peak.profile,height:700}};
  const deterministic=layerTools("?layers=1",()=>initial);
  const key={cx:0,cy:0,cz:0},legacy=[],protectedTimes=[],deltas=[];
  let expected;
  for(let i=0;i<32;i++){
    const pair=[];
    for(const n of i%2?[0,1]:[1,0]){
      const start=performance.now();
      const edit=n?deterministic.begin(stroke):{...stroke};
      const m=meshChunk(chunkField({...base,edits:[edit]},key),250,true);
      pair[n]=performance.now()-start;
      const bytes=digest(m.positions);
      expected??=bytes;
      assert.ok(m.indices.length>0);
      assert.equal(bytes,expected);
    }
    if(i<8)continue;
    legacy.push(pair[0]);
    protectedTimes.push(pair[1]);
    deltas.push(pair[1]-pair[0]);
  }
  const stats=series=>{
    series.sort((a,b)=>a-b);
    return {medianMs:+((series[11]+series[12])/2).toFixed(4),p95Ms:+series[22].toFixed(4)};
  };
  console.table({legacy:stats(legacy),protected:stats(protectedTimes),pairedDelta:stats(deltas)});
}

async function pictures(dist,out,device,frames) {
  const { chromium }=await import("playwright-core");
  const { SEALED, GRAPHICS, fulfill }=await import("./lib.mjs");
  const { serveForge, origin, headset }=await import("./forge-seat-page.mjs");
  mkdirSync(out,{recursive:true});
  const path=label=>join(out,device+"-layers-"+label);
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const errors=[], results=[];
  try {
    const xr=device==="headset";
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1280,height:900}});
    await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    if(xr)await headset(ctx);
    await serveForge(ctx,dist);
    await ctx.route(origin+"/layers.json",r=>fulfill(r,{status:200,contentType:"application/json",body:JSON.stringify(fixture)}));
    await ctx.addInitScript(()=>{if(window===top)localStorage.setItem("kit:seen","1");});
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))errors.push(m.text().slice(0,400));});
    const keys=[...new Set(frames.flatMap(f=>candidateChunks(f.view.world).map(keyOf)))];
    const mount=async enabled=>{
      await page.goto(origin+"/?recipe=/layers.json"+(enabled?"&layers=1":""));
      await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]);
      if(xr) {
        await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
        if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))
          await page.getByLabel("Forge workspace",{exact:true}).locator('[data-tool="VR"]').click();
        await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
      }
      await page.evaluate(()=>{
        const f=window.__forge.theForge();
        f.kit.closeEditor?.();
        if(!f.view.active)f.toggleView(true);
      });
      await page.waitForFunction(()=>{
        const f=window.__forge.theForge();
        return f.ready && f.view.active && !f.refining && !f.switching && !f.pending && !f.kit.crossingActive?.();
      });
      await page.evaluate(()=>{
        const f=window.__forge.theForge();
        let scene=f.group;
        while(scene.parent)scene=scene.parent;
        const old=scene.onAfterRender;
        let done,sample;
        window.summitPixels=()=>new Promise(resolve=>{sample=resolve;});
        window.rendered=()=>new Promise(resolve=>{done=resolve;});
        scene.onAfterRender=function(renderer,scene,camera,...rest){
          old.call(this,renderer,scene,camera,...rest);
          if(renderer.xr.isPresenting?camera!==renderer.xr.getCamera():renderer.getRenderTarget())return;
          done?.(performance.now());done=undefined;
          if(!sample)return;
          const eye=camera.cameras?.[0]??camera,gl=renderer.getContext();
          const point=f.group.localToWorld(f.group.position.clone().set(-9.2,5.2,-4.5)).project(eye);
          const v=eye.viewport;
          const x=Math.round((v?.x??0)+(point.x+1)*.5*(v?.z??gl.drawingBufferWidth))-8;
          const y=Math.round((v?.y??0)+(point.y+1)*.5*(v?.w??gl.drawingBufferHeight))-8;
          const rgba=new Uint8Array(16*16*4);
          gl.readPixels(x,y,16,16,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
          sample(Array.from(rgba));sample=undefined;
        };
      });
    };
    async function shot(frame,enabled) {
      const {label,summary,view}=frame, name=enabled?label:"off";
      const world=enabled?view.world:fixture;
      const wood=view.roots.wood;
      const roots=enabled?{designs:view.roots.designs,rows:Array.from(view.roots.rows),
        wood:wood && {...wood,data:Array.from(wood.data)}}:undefined;
      const state=await page.evaluate(async ({keys,world,roots,chunk})=>{
        const f=window.__forge.theForge(), g=f.group, b=f.blockout;
        const before=JSON.stringify(f.recipe());
        const start=performance.now();
        const [probe]=await f.jobs.run(world,[chunk],true);
        // A disposable drawing, never submitted to history or a save.
        const answers=await f.jobs.run(world,keys);
        f.draw(answers,false);
        if (roots) {
          if(roots.wood)roots.wood.data=Float32Array.from(roots.wood.data);
          const work=b.planting.stagePlants({...roots,rows:Float64Array.from(roots.rows)},b.state.paint);
          let step=work.next();
          while(!step.done) { await window.rendered();step=work.next(); }
          step.value();
        }
        const installed=performance.now();
        f.view.stopArrival();
        const q=g.quaternion.clone().setFromRotationMatrix(f.camera.matrixWorld);
        const eye=g.position.clone().setFromMatrixPosition(f.camera.matrixWorld);
        g.quaternion.copy(q);g.rotateX(.84);g.rotateY(-.16);
        g.scale.setScalar(2.1/42);
        g.position.copy(eye).add(eye.clone().set(0,0,-2).applyQuaternion(q))
          .sub(eye.clone().set(0,4,-2).applyQuaternion(g.quaternion).multiplyScalar(g.scale.x));
        g.updateMatrixWorld(true);
        await window.rendered();
        const t=await window.rendered(),end=await window.rendered();
        const instances=b.planting.instances.map(p=>[p.kind,...p.matrix.elements.filter((_,i)=>i!==13)]);
        const pixels=await window.summitPixels();
        return {pixels,digest:probe.digest,unchanged:before===JSON.stringify(f.recipe()),instances,
          ms:installed-start,frameInterval:end-t,draws:f.renderer.info.render.calls,triangles:f.renderer.info.render.triangles};
      },{keys,world,roots,chunk:keyOf(summit)});
      const {instances,pixels,...stats}=state;
      await page.screenshot({path:path(name+".png")});
      results.push({...summary,...stats,label:name,instanceHash:hash(instances),pixelHash:hash(pixels)});
      assert.ok(new Set(pixels.filter((_,i)=>i%4===0)).size>1,"expected a shaded piece of the mountain");
      assert.equal(stats.digest,summary.field,"terrain worker and protected CPU samples disagree. Check __forgeLayers");
      assert.ok(stats.unchanged);
      assert.equal(instances.length,summary.roots);
      assert.equal(hash(instances),results[0].instanceHash,"different forest in the drawing");
      assert.deepEqual(errors,[]);
    }
    await mount(false);
    await shot(frames[0],false);
    await mount(true);
    for(const frame of frames) await shot(frame,true);
    const [off,on,second,third,back]=results;
    assert.equal(off.pixelHash,on.pixelHash,"old mountain on first opening");
    assert.equal(on.pixelHash,back.pixelHash,"mountain after the return");
    assert.ok(second.pixelHash!==on.pixelHash || third.pixelHash!==on.pixelHash,"expected visible ground change");
  } finally {
    writeFileSync(path("results.json"),JSON.stringify({device,results,errors},null,2));
    await browser.close();
  }
}

const [dist,out,device,part]=process.argv.slice(2);
if(dist==="--measure") {
  const frames=compare();
  console.table(frames.map(f=>f.summary));
  await comparePixels(frames[0].view);
  console.table(measure());
  await measureDab();
} else {
  assert.ok(dist && out && ["desk","headset"].includes(device) && part==="layers","Give <dist> <out> desk|headset layers");
  const timeout=setTimeout(()=>{console.error("layers exceeded 59 s");process.exit(2);},59000);
  try { await pictures(resolve(dist),resolve(out),device,compare()); }
  finally { clearTimeout(timeout); }
}
