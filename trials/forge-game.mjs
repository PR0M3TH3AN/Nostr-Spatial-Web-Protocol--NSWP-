// node --import tsx trials/forge-game.mjs --tour    (offline, no files)
// node --import tsx trials/forge-game.mjs --measure
// node --import tsx trials/forge-game.mjs <dist> <out> desk|headset [--tour]
// Use a --layers build. All preview actions go through World Settings.
import "tsx/esm";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

globalThis.__forgeLayers = true;
const { layerTools } = await import("../sites/forge/src/layers-seeds.ts");
const { captureLayers, reviewGround } = await import("../sites/forge/src/layers-ground.ts");
const { fieldReader, chunkField } = await import("../sites/forge/src/voxel/field.ts");
const { rootStride } = await import("../sites/forge/src/prepared-roots.ts");
const { recipeText } = await import("../sites/forge/src/voxel/recipe.ts");
const { tourLandscape } = await import("../sites/forge/src/layers-tour.ts");
const { readBudget } = await import("../sites/forge/src/voxel/sculpt-budget.ts");
const digest = v=>createHash("sha256").update(v).digest("hex");
const hash = v=>digest(JSON.stringify(v));
const tools = layerTools("?layers=1");
const summit = {cx:-2,cy:0,cz:-1};
const fixture = tourLandscape();
const initial = fixture.seed;
const peak = fixture.edits[0];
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

// Each pair measures a fresh dab through mesh creation. Equal relief on
// both paths. Same allocation and deterministic input for the two controls.
async function measureDab() {
  const {meshChunk}=await import("../sites/forge/src/voxel/mc.ts");
  const deterministic=layerTools("?layers=1",()=>initial);
  let rng=4923;
  const draw=()=>((rng=Math.imul(1664525,rng)+1013904223)>>>0)/4294967296;
  const stats=series=>{
    series.sort((a,b)=>a-b);
    return {medianMs:+((series[199]+series[200])/2).toFixed(4),p95Ms:+series[379].toFixed(4)};
  };
  for(const [name,key,x,z] of [["mountain",summit,-10600,-4500],["wood",{cx:1,cy:0,cz:-2},11500,-11500]]){
    const stroke={...peak,id:21,radiusMm:1750,pointsMm:[[x,4000,z]],profile:{...peak.profile,height:700}};
    const a=fixture,b=tools.protect(a);
    const expected=digest(meshChunk(chunkField({...a,edits:[...a.edits,stroke]},key),250,true).positions);
    assert.notEqual(expected,digest(meshChunk(chunkField(a,key),250,true).positions));
    function run(enabled) {
      const base=enabled?b:a;
      const start=performance.now();
      const edit=enabled?deterministic.begin(stroke):{...stroke};
      const field=chunkField({...base,edits:[...base.edits,edit]},key);
      const mesh=meshChunk(field,250,true);
      const elapsed=performance.now()-start;
      assert.equal(digest(mesh.positions),expected);
      return elapsed;
    }
    const legacy=[],protectedTimes=[],deltas=[],controls=[];
    const orders=()=>Array.from({length:400},(_,i)=>[i%2,draw()]).sort((a,b)=>a[1]-b[1]).map(r=>r[0]);
    const trials=orders(),same=orders();
    for(let i=-24;i<400;i++){
      for(const control of draw()<.5?[false,true]:[true,false]){
        const reverse=(control?same:trials)[i]??i%2;
        const first=run(!control && !!reverse),second=run(!control && !reverse);
        if(i<0)continue;
        const left=reverse?second:first,right=reverse?first:second;
        if(control)controls.push(right-left);
        else { legacy.push(left);protectedTimes.push(right);deltas.push(right-left); }
      }
    }
    console.log(name,"400 pairs each, 200 in either order");
    console.table({legacy:stats(legacy),protected:stats(protectedTimes),pairedDelta:stats(deltas),legacyVsLegacy:stats(controls)});
  }
}

// Exercise the same controls as the wrist, with the real worker calculation
// in this process. This checks ground and placements without opening a browser.
async function tour(){
  const {layerPanel}=await import("../sites/forge/src/layer-panel.ts");
  const {checkGround}=await import("../sites/forge/src/layers-worker.ts");
  const {meshChunk}=await import("../sites/forge/src/voxel/mc.ts");
  const {drawingRecipe}=await import("../sites/forge/src/layers-drawing.ts");
  const opening=tourLandscape(), bytes=recipeText(opening);
  const start=captureLayers(opening,tools);
  assert.equal(start.world.edits.length,20);
  assert.deepEqual(opening.studio.marks.map(m=>m.kind),["river","forest","clear","road"]);
  assert.equal(opening.studio.blocks[0].type,"room");
  assert.equal(opening.studio.rules.length,1);
  assert.equal(start.roots.rows.length/rootStride,152);
  assert.ok((opening.format??1)<40);
  // A missed lock must be observable on the very first hill.
  const moving=reviewGround(start,{seed:initial+1},new Map(),new Set()).view.roots.rows;
  let displaced=0;
  for(let i=2;i<moving.length;i+=rootStride)if(moving[i]!==start.roots.rows[i])displaced++;
  assert.ok(displaced>0);
  console.log("Control with unlocked plants:",displaced,"changed heights");
  const field=r=>digest(chunkField(r,summit).values);
  const surface=r=>digest(meshChunk(chunkField(r,summit),r.grid.cellMm,true).positions);
  const openingField=field(opening),openingSurface=surface(opening);
  assert.equal(field(start.world),openingField);
  assert.equal(surface(start.world),openingSurface);
  let shown,paints=0;
  const host={
    source:()=>fixture, selected:()=>[], refresh(){}, point(){},
    say:words=>assert.fail(words),
    review:async job=>checkGround(structuredClone(job)),
    show(view,hidden,original,baseOnly){
      assert.equal(baseOnly,true);
      assert.deepEqual(original,start);
      assert.equal(hidden.size,0);
      shown=view;
      paints++;
    },
  };
  assert.equal(layerPanel("?groundTour=1",host),undefined);
  const panel=layerPanel("?layers=1&groundTour=1",host);
  const available=id=>panel.actions.find(a=>a.id==="fg-layers-"+id&&!a.hidden());
  const seen=[];
  async function press(id,offset){
    const button=available(id),before=paints;
    assert.ok(button,"Missing action "+id);
    await button.act();
    assert.ok(paints>before);
    assert.equal(recipeText(fixture),bytes);
    assert.deepEqual(fixture,opening);
    assert.equal(!!shown,offset!==0);
    const r=shown?drawingRecipe(shown):fixture;
    assert.equal(r.seed,initial+offset);
    if(shown){
      // No exclusions for the vertical position or canopy in this mode.
      assert.deepEqual(shown.roots,start.roots);
      assert.deepEqual({...shown.world,seed:initial},start.world);
      assert.deepEqual({...r,seed:initial},start.world);
    }
    const ground=field(r),mesh=surface(r);
    if(offset){
      assert.notEqual(ground,openingField);
      assert.notEqual(mesh,openingSurface);
    }else{
      assert.equal(ground,openingField);
      assert.equal(mesh,openingSurface);
    }
    const previous=seen.find(row=>row.offset===offset);
    if(previous)assert.equal(previous.mesh,mesh);
    else assert.ok(!seen.some(row=>row.mesh===mesh));
    seen.push({action:button.label,offset,mesh});
  }
  await press("new",1);
  await press("another",2);
  await press("leave",0);
  await press("new",3);
  await press("take",3);
  await press("undo",0);
  assert.equal(panel.canUndo,false);
  await press("new",4);
  await press("take",4);
  const kept=shown;
  await press("new",5);
  await press("take",5);
  await press("undo",4);
  assert.equal(shown,kept);
  await press("original",0);
  assert.ok(!panel.active&&!panel.canUndo&&!available("original"));
  panel.dispose();
  console.table(seen.map(({action,offset,mesh})=>({action,hills:offset,mesh:mesh.slice(0,12)})));
  console.log("Unchanged: 20 strokes, house, river, wood, clearing, road, rule, 152 complete plant poses.",
    "Opening recipe",digest(bytes).slice(0,16),"format",opening.format??1);
}

async function pictures(dist,out,device,baseOnly) {
  const { chromium }=await import("playwright-core");
  const { SEALED, GRAPHICS, fulfill }=await import("./lib.mjs");
  const { serveForge, origin, headset }=await import("./forge-seat-page.mjs");
  mkdirSync(out,{recursive:true});
  const path=label=>join(out,device+(baseOnly?"-tour-":"-layers-")+label);
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const errors=[], results=[];
  let firstHeights;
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
    await page.goto(origin+"/?recipe=/layers.json&layers=1"+(baseOnly?"&groundTour=1":""));
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]);
    const dock=page.getByLabel("Forge workspace",{exact:true});
    if(xr){
      await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
      if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))
        await dock.locator('[data-tool="VR"]').click();
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await page.evaluate(()=>{
      const f=window.__forge.theForge();
      f.kit.closeEditor?.();
      f.setMode("off");
      if(!f.view.active)f.toggleView(true);
      window.groundRows=()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="world-settings")
        ?.items.filter(i=>i.id.startsWith("fg-access-layers-"))??[];
      window.hasGround=id=>window.groundRows().some(row=>row.id==="fg-access-layers-"+id);
    });
    await page.waitForFunction(()=>{
      const f=window.__forge.theForge();
      return f.ready && f.view.active && !f.refining && !f.switching && !f.pending && !f.kit.crossingActive?.() && window.hasGround("new");
    });
    await page.evaluate(()=>{
      const f=window.__forge.theForge(), g=f.group, b=f.blockout;
      if(f.recipe().edits.length!==20)throw Error("Wrong trial world");
      window.originalWorld=JSON.stringify(f.recipe());
      // Freeze moving scenery only in this disposable tab. Compare the
      // complete PNGs, including the edges of the table and both eyes.
      for(const part of [b.wind,b.water,b.atmosphere,b.weather])part.update=()=>{};
      f.view.stopArrival();
      const q=g.quaternion.clone().setFromRotationMatrix(f.camera.matrixWorld);
      const eye=g.position.clone().setFromMatrixPosition(f.camera.matrixWorld);
      g.quaternion.copy(q);g.rotateX(.84);g.rotateY(-.16);
      g.scale.setScalar(2.1/42);
      g.position.copy(eye).add(eye.clone().set(0,0,-2).applyQuaternion(q))
        .sub(eye.clone().set(0,4,-2).applyQuaternion(g.quaternion).multiplyScalar(g.scale.x));
      g.updateMatrixWorld(true);
      window.framesDone=n=>new Promise(resolve=>{
        const scene=f.kit.scene,old=scene.onAfterRender;
        scene.onAfterRender=function(renderer,scene,camera,...rest){
          old.call(this,renderer,scene,camera,...rest);
          if(renderer.xr.isPresenting?camera!==renderer.xr.getCamera():renderer.getRenderTarget())return;
          if(!--n){this.onAfterRender=old;resolve(true);}
        };
      });
    });
    const frames=n=>page.evaluate(n=>window.framesDone(n),n);
    const press=async(id,n=1)=>assert.ok(await page.evaluate(({id,n})=>{
      window.pressed=performance.now();
      for(let i=0;i<n;i++)if(!window.__nswpTest.controls.run("fg-access-layers-"+id))return false;
      return true;
    },{id,n}),"World Settings · "+id);
    const ready=async()=>{
      await page.waitForFunction(()=>window.hasGround("take") && window.__forge.theForge().group.getObjectByName("Ground comparison")?.children.length);
      await frames(1);
      return page.evaluate(()=>performance.now()-window.pressed);
    };
    const unmarked=()=>page.waitForFunction(()=>!window.__forge.theForge().group.getObjectByName("Hand work"));
    async function shot(label,ms){
      const data=await page.evaluate(()=>{
        const f=window.__forge.theForge();
        return {unchanged:window.originalWorld===JSON.stringify(f.recipe()),marked:!!f.group.getObjectByName("Hand work"),
          heights:f.blockout.planting.instances.map(p=>p.matrix.elements[13]),
          instances:f.blockout.planting.instances.map(p=>[p.kind,...p.matrix.elements.filter((_,i)=>i!==13)]),
          rows:window.groundRows().map(r=>r.label),draws:f.renderer.info.render.calls};
      });
      const png=await page.screenshot({path:path(label+".png")});
      const diff=await page.evaluate(async encoded=>{
        const image=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:"image/png"}));
        const {width,height}=image,ctx=new OffscreenCanvas(width,height).getContext("2d");
        ctx.drawImage(image,0,0);image.close();
        const pixels=new Uint32Array(ctx.getImageData(0,0,width,height).data.buffer);
        const before=window.beforePixels??=pixels;
        if(before.length!==pixels.length || !pixels.some(p=>p!==pixels[0]))throw Error("Invalid picture");
        // Count what an eye could see: more than 8 of 255 in any colour.
        const a=new Uint8Array(before.buffer),b=new Uint8Array(pixels.buffer);
        let changed=0;
        for(let i=0;i<a.length;i+=4)
          if(Math.abs(a[i]-b[i])>8||Math.abs(a[i+1]-b[i+1])>8||Math.abs(a[i+2]-b[i+2])>8)changed++;
        return changed;
      },png.toString("base64"));
      const {instances,heights,...rest}=data,instanceHash=hash(instances);
      firstHeights??=heights;
      rest.treesMovedMm=Math.max(...heights.map((y,i)=>1000*Math.abs(y-firstHeights[i])));
      results.push({label,ms,...rest,instanceHash,differentPixels:diff,picture:digest(png)});
      assert.ok(data.unchanged,label+" changed the recipe");
      assert.ok(instances.length>5 && instanceHash===results[0].instanceHash,label+" changed the wood");
      assert.deepEqual(errors,[]);
      return diff;
    }
    await frames(6);
    // Trees grow in and the page says a word or two after the first
    // picture. Begin only once nothing has changed for three seconds.
    for(let last="",same=0,i=0;same<4;i++) {
      assert.ok(i<30,"The world never came to rest");
      await page.waitForTimeout(750);
      const now=digest(await page.screenshot());
      same=now===last?same+1:0;last=now;
    }
    if(baseOnly)assert.ok(await page.evaluate(()=>window.hasGround("tour")),"Build lacks the ground tour");
    await shot("before");
    await press("new");
    const first=await ready();
    await shot("marks",first);
    assert.ok(results.at(-1).marked);
    await unmarked();
    assert.ok(await shot("new")>0);
    await press("another",10);
    const latest=await ready();
    await unmarked();
    const another=await shot("another",latest);
    assert.ok(another>0);
    assert.notEqual(results.at(-1).picture,results.at(-2).picture,"Another should change the picture");
    await press("leave");
    await page.waitForFunction(()=>window.hasGround("new")&&!window.__forge.theForge().group.getObjectByName("Ground comparison"));
    await frames(5);
    const mismatch=await shot("back");
    // Show the line in the actual inspector, then follow it and leave it.
    if(xr)await page.evaluate(()=>{window.__nswpTest.console.setOpen(true,"here");window.__nswpTest.controls.signal("show:world-settings");});
    else await dock.locator('[data-tool="Settings"]').click();
    const button=id=>page.getByLabel("Forge inspector",{exact:true}).locator('[data-id="fg-access-layers-'+id+'"]');
    if(xr){
      await frames(3);
      assert.ok(await page.evaluate(()=>window.__nswpTest.console.pressLabelled("Try new ground")));
    }else await button("new").click();
    await ready();
    for(let i=0;i<3 && !await page.evaluate(()=>window.hasGround("issue-0"));i++){
      await press("another");
      await ready();
    }
    assert.ok(await page.evaluate(()=>window.hasGround("issue-0")),"No conflict to inspect");
    if(!xr)await button("issue-0").scrollIntoViewIfNeeded();
    await frames(3);
    await shot("conflict");
    if(xr)assert.ok(await page.evaluate(()=>{
      const label=window.groundRows().find(r=>r.id.endsWith("-issue-0")).label;
      const wrist=window.__nswpTest.console;
      return !!wrist.sheet.whereIs(label) && wrist.pressLabelled(label);
    }),"First warning must be visible on the wrist");
    else await button("issue-0").click();
    await page.waitForFunction(()=>window.hasGround("stay"));
    await press("stay");
    await press("take");
    await page.waitForFunction(()=>window.hasGround("undo"));
    await press("undo");
    await page.waitForFunction(()=>window.hasGround("new")&&!window.__forge.theForge().group.getObjectByName("Ground comparison"));
    if(baseOnly){
      await frames(2);
      await shot("undo");
      assert.ok(results.every(r=>r.treesMovedMm===0),"Tour must hold all plant heights");
    }
    assert.ok(mismatch<400,"Go back must look the same");
    assert.ok(results.find(r=>r.label==="back").treesMovedMm<1,"Go back must put every tree back");
    assert.deepEqual(errors,[]);
    console.table(results.map(({label,ms,differentPixels,treesMovedMm})=>({label,ms,differentPixels,treesMovedMm})));
  } finally {
    writeFileSync(path("results.json"),JSON.stringify({device,results,errors},null,2));
    await browser.close();
  }
}

const [dist,out,device,mode]=process.argv.slice(2);
if(dist==="--tour") {
  await tour();
} else if(dist==="--measure") {
  const frames=compare();
  console.table(frames.map(f=>f.summary));
  await comparePixels(frames[0].view);

  await measureDab();
} else {
  assert.ok(dist && out && ["desk","headset"].includes(device),"Give <dist> <out> desk|headset");
  const limit=mode==="--tour"?57:90;
  const timeout=setTimeout(()=>{console.error("layers exceeded "+limit+" s");process.exit(2);},limit*1000);
  try { await pictures(resolve(dist),resolve(out),device,mode==="--tour"); }
  finally { clearTimeout(timeout); }
}
