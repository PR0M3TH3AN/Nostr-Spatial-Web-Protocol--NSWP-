// node trials/forge-grass.mjs <dist> <out> desk|headset
// A stereo desktop rehearsal measures this browser, never Quest throughput.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { grassStrips, colourDifference, strip } from "./forge-grass-strips.mjs";
import { grassField } from "./forge-grass-field.mjs";

const [build, output, device] = process.argv.slice(2);
assert(build && output && ["desk","headset"].includes(device), "Expected <dist> <out> desk|headset");
const dist = resolve(build), out = resolve(output), xr = device === "headset";
const source = "examples/fern-falls.json";
const fern = JSON.parse(readFileSync(join(existsSync(join(dist,source)) ? dist : join(ROOT,"sites/forge"),source),"utf8"));
const field = grassField(fern);
// Far grass has no height of its own for a shadow, so at a low sun the edge of the hill's shadow lies elsewhere on it than on near
// grass. Percent, as measured on 28 December 2026. A strip that gets worse is an error, one that gets better may leave this list.
const known = device==="desk" ? {"strip-low-sun-hill-4.5m":5,"strip-low-sun-hill-10m":13.6,"strip-low-sun-hill-20m":8.3} : {};
const noise = 1;
mkdirSync(out, {recursive:true});
const started = Date.now(), rows = [], errors = [];
const save = () => writeFileSync(join(out,device+".json"), JSON.stringify({
  device, stereoEmulation:xr, elapsedMs:Date.now()-started, rows, errors,
},null,2));
const timer = setTimeout(() => {
  errors.push("Time limit reached before all comparisons finished");
  save();
  console.error(errors.at(-1));
  process.exit(2);
},59000).unref();
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx = await browser.newContext({serviceWorkers:"block", viewport:{width:xr?1440:1152,height:720}});
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx,dist);
  await ctx.route(origin+"/grass-field.json",route=>route.fulfill({json:field}));
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{ if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many active|texture units exceeded/i.test(m.text())) errors.push(m.text().slice(0,1500)); });
  const ev = (fn,arg) => page.evaluate(fn,arg);
  await page.goto(origin+"/?recipe=/grass-field.json");
  await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]);
  assert.equal(await ev(()=>window.__forge.recipe().studio.plants.length),16384);
  if (xr) {
    await ev(()=>{ window.__xr.position.set(0,1.6,0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await ev(()=>{
    const f=window.__forge.theForge();
    f.explore(true);
    window.__forge.freezeBudget?.(true);
    // Keep wind phase fixed for paired stills only.
    const wind=f.blockout.wind, advance=wind.advance.bind(wind);
    wind.advance=(...args)=>{advance(...args);if(!window.walking)wind.clock.value=3;};
  });
  const settle = async () => {
    await page.waitForFunction(()=>{
      const f=window.__forge.theForge(), p=f.blockout.planting;
      return f.ready && !f.view.active && !f.refining && !p.grass.pending &&
        (!p.grassCover || p.grass.xr===f.inXR) && !p.generated.taking && !p.cards.taking;
    });
  };
  await settle();
  const pose = async (x,z,height,pitch,yaw=0) => {
    await ev(([x,z,height,pitch,yaw])=>{
      const f=window.__forge.theForge(), t=window.__nswpTest;
      const y=f.groundBelow(f.recipe(),x,z,24);
      if (!Number.isFinite(y)) throw Error("Missing footing");
      f.groundOffset=y;
      t.teleport(x,z);
      t.face(yaw,pitch);
      if (window.__xr) {
        const a=pitch*Math.PI/360;
        window.__xr.position.set(0,height,0);
        window.__xr.quaternion.set(Math.sin(a),0,0,Math.cos(a));
      } else f.camera.position.y=height;
    },[x,z,height,pitch,yaw]);
  };
  const toggle = async on => {
    await ev(on=>{window.__forge.theForge().blockout.planting.grassCover=on;},on);
    await settle();
  };
  // Capture the selected instance count inside the draw, before ViewInstances restores it.
  // Inspect linked uniforms only on the stills, never during the timed walk.
  const sample = () => ev(()=>new Promise(resolve=>{
    const f=window.__forge.theForge(), r=f.renderer, gl=r.getContext(), p=f.blockout.planting;
    const submit=r.renderBufferDirect, programs=new Map(), tiers=[0,0,0];
    const cameras=f.inXR ? r.xr.getCamera().cameras : [f.camera];
    const perEye=cameras.map(()=>({draws:0,triangles:0,vertices:0,previewDraws:0,previewTriangles:0}));
    let warm=3, grassDraws=0, grassTriangles=0;
    r.renderBufferDirect=function(...args) {
      const value=submit.apply(this,args);
      if (warm) return value;
      const [camera,scene,g,mat,o]=args;
      if (scene!==f.kit.scene) return value;
      const prog=r.properties.get(mat).currentProgram?.program;
      if (prog) programs.set(prog,o.name || mat.type);
      if (f.coverPreview.size && o.name.startsWith("forge-cover-") && o.count) {
        const eye=perEye[cameras.indexOf(camera)];
        if(eye) {
          eye.previewDraws++;
          eye.previewTriangles+=o.count*Math.min(g.drawRange.count,g.index.count)/3;
        }
      }
      if (o.name==="forge-grass" && o.count) {
        const eye=perEye[cameras.indexOf(camera)];
        if (!eye) return value;
        eye.draws++;
        eye.triangles+=o.count*g.index.count/3;
        eye.vertices+=o.count*g.getAttribute("position").count;
        grassDraws++;
        tiers[o.userData.detail]+=o.count;
        grassTriangles+=o.count*g.index.count/3;
      }
      return value;
    };
    f.sceneFrame=(_now,draws,triangles)=>{
      if (warm-- > 0) return;
      f.sceneFrame=undefined;
      r.renderBufferDirect=submit;
      const samplerTypes = new Set([gl.SAMPLER_2D,gl.SAMPLER_CUBE,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,
        gl.SAMPLER_2D_SHADOW,gl.SAMPLER_CUBE_SHADOW,gl.SAMPLER_2D_ARRAY_SHADOW,
        gl.INT_SAMPLER_2D,gl.INT_SAMPLER_CUBE,gl.INT_SAMPLER_3D,gl.INT_SAMPLER_2D_ARRAY,
        gl.UNSIGNED_INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_CUBE,gl.UNSIGNED_INT_SAMPLER_3D,gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
      const slots=[];
      for(const [program,mesh] of programs) {
        let count=0;
        const names=[];
        for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++) {
          const u=gl.getActiveUniform(program,i);
          if (samplerTypes.has(u.type)) {count+=u.size;names.push(u.name);}
        }
        slots.push({mesh,count,names});
      }
      slots.sort((a,b)=>b.count-a.count);
      resolve({draws,triangles,grassDraws,grassTriangles,grassPerEye:perEye,tiers,eye:f.localEye.toArray(),
        direction:f.camera.matrixWorld.elements.slice(8,11),roots:p.instances.filter(x=>x.kind==="grass").length,
        linkedPrograms:slots.length,textureSlots:slots[0]?.count,largest:slots[0],
        grassSlots:slots.find(x=>x.mesh==="forge-grass")?.count,terrain:slots.find(x=>x.names.includes("grassMap")),
        shadows:f.blockout.atmosphere.shadowsDrawn(),sun:window.__forge.sky().sun});
    };
  }));
  const record = row => {rows.push(row);save();console.log(JSON.stringify(row));};
  const still = async (name,view,on,control=false)=>{
    const data=await sample();
    const file=[device,name,on?"after":"before"].join("-")+".png";
    await page.screenshot({path:join(out,file)});
    record({name,on,file,...data});
    assert(data.draws && data.triangles && data.textureSlots>0 && data.textureSlots<=16,"Check linked texture slots");
    assert(Math.abs(data.eye[1]-await ev(()=>window.__forge.offset())-view[2])<.03,"Wrong eye height");
    assert.equal(data.grassPerEye.length,xr?2:1,"Wrong number of views");
    assert(control ? !data.roots : data.grassPerEye.every(e=>e.draws>0), "Unexpected grass population");
    if (on && !control) assert(data.terrain,"No grass field on the ground");
    if (on && data.grassPerEye.some(e=>e.draws>3)) errors.push("More than three grass batches per eye in "+name);
    return [...data.eye,...data.direction];
  };
  const pair = async (name,view,control=false)=>{
    await pose(...view);
    let before;
    for (const on of [false,true]) {
      await toggle(on);
      const here=await still(name,view,on,control);
      if (on) assert(here.every((v,i)=>Math.abs(v-before[i])<.01),"Camera moved between stills");
      before=here;
    }
  };
  /** The grass is drawn as from `metres` further back (the strips are looked at towards -Z). Nothing else changes. */
  const thinkBack = metres => ev(metres=>{
    const p=window.__forge.theForge().blockout.planting;
    if(!Object.hasOwn(p,"viewer")) {
      const own=p.viewer;
      p.viewer=(...a)=>{ if(window.thinkBack&&a[4]) { a[4]=a[4].clone(); a[4].z+=window.thinkBack; } return own.apply(p,a); };
    }
    window.thinkBack=metres;
  },metres);
  // Stand on short turf, then move each border onto the same face of
  // the hill. Keep the camera aimed toward the morning sun for both sets.
  const strips=async light=>{
    const limits=xr?[3.5,7,14]:[4.5,10,20];
    for(const hill of [false,true]) for(const distance of hill?limits:[0]) {
      const scene=light+(hill?"-hill-"+distance+"m":"-lawn");
      const view=hill ? [-17,-6.9+Math.sqrt(distance*distance-.64),1.6,-12] : [-19.5,29,1.6,-19];
      await pose(...view);
      const frame=await sample();
      const file=device+"-strip-"+scene+".png";
      const png=(await page.screenshot({path:join(out,file)})).toString("base64");
      const still=()=>ev(()=>{const f=window.__forge.theForge();return [...f.localEye.toArray(),...f.camera.matrixWorld.elements.slice(8,11)];}), stood=await still();
      if(frame.grassPerEye.some(e=>!e.draws||e.draws>3)||!frame.terrain||frame.textureSlots>16)
        errors.push("Check grass batches and ground in "+scene);
      for(const radius of hill?[distance]:limits) {
        const name="strip-"+scene+(hill?"":"-"+radius+"m");
        try {
          const {near,back}=strip(radius), beyond=device+"-"+name+"-beyond.png";
          // The same place and camera. Only the grass takes the eye to stand further back.
          await thinkBack(back); const other=await sample();
          const far=(await page.screenshot({path:join(out,beyond)})).toString("base64");
          await thinkBack(0); await sample();
          assert((await still()).every((v,i)=>Math.abs(v-stood[i])<.01),"Camera moved between the two pictures of a strip");
          assert(other.tiers.some((n,i)=>n!==frame.tiers[i]),"The grass didn't take the other distance");
          const data=await ev(grassStrips,{pngs:[png,far],radius,near,arc:Math.min(.47,(hill?5:9)/radius)});
          const difference=data.bands.flatMap(band=>band.views.map(colourDifference));
          record({name,on:true,file,beyond,back,shadows:frame.shadows,sun:frame.sun,...data,difference});
          const worst=100*Math.max(...difference.map(d=>Math.max(d.colour,d.brightness))), today=known[name];
          if(difference.length===(xr?2:1)&&today!==undefined&&worst>=3&&worst<=today+noise)
            console.log("known: the hill's shadow edge moves, "+name+" "+worst.toFixed(1)+" % (28 December: "+today+" %)");
          else if(difference.length!==(xr?2:1)||difference.some(d=>!d.pass))
            errors.push("Grass colour or brightness differs by 3% or more in "+name);
        } catch(e) {
          errors.push(name+" — "+String(e));
          record({name,on:true,file,error:String(e)});
        }
      }
    }
  };
  await pair("lawn",[-16,18,1.6,-33]);
  await pair("lawn-40cm",[-16,18,.4,-13]);
  await pair("lawn-above-5m",[-16,18,5,-68]);
  // Look west at the original lawn footing from 40 m east, clear of the hill.
  await pair("lawn-away-40m",[24,18,1.6,-Math.atan(1.6/40)*180/Math.PI,90]);
  await pair("meadow-60m",[0,30,1.6,-10]);
  // Hold the wind still and leave the tier history intact between steps.
  // Screenshot readback stays outside the timed walk below.
  if (!xr) for (let metres=0;metres<=10;metres+=2) {
    const view=[0,25-metres,1.6,-18];
    await pose(...view);
    await still("walk-"+String(metres).padStart(2,"0")+"m",view,true);
  }
  await pair("lake-bank",[16,2,1.6,-18]);
  await ev(()=>{
    const b=window.__forge.theForge().blockout,s=b.state;
    b.atmosphere.apply({...s,azimuth:90,atmosphere:{...s.atmosphere,minutes:720}},b.water.sky,b.water.sunlight);
  });
  await strips("noon");
  await ev(()=>{
    const b=window.__forge.theForge().blockout,s=b.state;
    b.atmosphere.apply({...s,azimuth:90,atmosphere:{...s.atmosphere,minutes:410}},b.water.sky,b.water.sunlight);
  });
  await pair("low-sun",[-17,-5,.85,4]);
  // Hold pose, light, wind and tiers fixed. Only the hill's cast shadow
  // changes. Restore the normal render before scoring any of the strips.
  if(!xr) {
    const previous=await ev(()=>{
      const air=window.__forge.theForge().blockout.atmosphere;
      const kept=air.shadowsHere;
      air.shadowsHere=false;
      return kept;
    });
    try {
      const data=await sample();
      const file=device+"-low-sun-no-shadow.png";
      await page.screenshot({path:join(out,file)});
      const control=rows.find(r=>r.name==="low-sun"&&r.on);
      record({name:"low-sun-no-shadow",file,...data});
      if(!control.shadows || data.shadows || JSON.stringify(control.tiers)!==JSON.stringify(data.tiers) ||
        !data.eye.every((v,i)=>Math.abs(v-control.eye[i])<.01))errors.push("Check low sun shadow control");
    } finally {
      await ev(previous=>{window.__forge.theForge().blockout.atmosphere.shadowsHere=previous;},previous);
    }
  }
  await strips("low-sun");
  await ev(()=>{
    const b=window.__forge.theForge().blockout;
    b.atmosphere.apply(b.state,b.water.sky,b.water.sunlight);
  });
  // Equal camera path in fixed 1/6 m steps, independent of the emulated frame rate.
  for (const on of [false,true]) {
    await pose(0,25,1.6,-18);
    await toggle(on);
    await sample();
    const timing=await ev(()=>new Promise(resolve=>{
      const f=window.__forge.theForge(), frames=[], work=[], z=[], t=window.__nswpTest;
      let last, step=0, maxDraws=0, maxTriangles=0;
      window.walking=true;
      f.sceneFrame=(start,draws,tris,ms)=>{
        maxDraws=Math.max(maxDraws,draws);
        maxTriangles=Math.max(maxTriangles,tris);
        if (last!==undefined) {frames.push(start-last);if(Number.isFinite(ms)) work.push(ms);}
        z.push(f.localEye.z);
        last=start;
        if (step<120) {t.teleport(0,25-(++step)/6);return;}
        f.sceneFrame=undefined;
        window.walking=false;
        resolve({steps:step,metres:z[0]-z.at(-1),longestFrameMs:Math.max(...frames),
          longestPageMs:Math.max(...work),pageSamples:work.length,maxDraws,maxTriangles});
      };
    }));
    record({name:"walk",on,...timing});
    assert(Math.abs(timing.metres-20)<.02 && timing.pageSamples>0,"Incomplete walk");
  }
  // Clear only the test drawing. Paint with the same temporary brush as
  // the panel and check that neither the stroke nor Undo changed Studio.
  await ev(()=>{
    const b=window.__forge.theForge().blockout;
    window.grassStudio=JSON.stringify(b.state);
    b.planting.apply([],b.soil,b.state.paint,()=>true);
  });
  for (const [key,view] of [
    ["flowers",[-16,18,1.6,-24]], ["clover",[-16,18,.65,-19]], ["reeds",[16,4.5,1.6,-12]]
  ]) {
    await pose(...view);
    await sample();
    await page.screenshot({path:join(out,device+"-cover-"+key+"-before.png")});
    await ev(key=>{
      const f=window.__forge.theForge(), b=f.blockout, preview=f.coverPreview;
      const {tool,plantRadius}=b;
      try {
        b.tool="plant";b.plantRadius=key==="reeds"?1450:2350;
        preview.choose(key);
        const at=f.localEye.clone();
        for(let i=0;i<=16;i++) {
          if(key==="reeds"){
            // Trace the actual shallows, including the irregular pond edge.
            const x=12+i*.45;
            let best=Infinity,shore;
            for(let z=2300;z>=-5800;z-=90) {
              const depth=b.water.waterLevel(x*1000,z)-b.soil(x*1000,z);
              if(depth>0 && depth<=580 && Math.abs(depth-190)<best){
                best=Math.abs(depth-190);shore=z;
              }
            }
            if(shore===undefined)continue;
            at.set(x,4,shore/1000);
          } else at.set(-19+i*.375,4,14.8);
          if(!preview.painting)preview.begin(at);else preview.move(at);
        }
        preview.end();
      } finally { b.tool=tool;b.plantRadius=plantRadius; }
    },key);
    await page.waitForFunction(()=>!window.__forge.theForge().coverPreview.busy);
    const roots=await ev(()=>window.__forge.theForge().coverPreview.size);
    if(!roots)errors.push("Empty "+key+" brush");
    const data=await sample();
    const file=device+"-cover-"+key+"-after.png";
    await page.screenshot({path:join(out,file)});
    if(key==="clover") {
      await pose(-16,15,.22,-21);
      await sample();
      await page.screenshot({path:join(out,device+"-cover-clover-close.png")});
    }
    const result=await ev(()=>{
      const f=window.__forge.theForge(),p=f.coverPreview;
      const designs=p.readyDesigns, unchanged=()=>window.grassStudio===JSON.stringify(f.blockout.state);
      const clean=unchanged();
      const depths=[];
      for(const root of p.roots.values())if(root.kind==="reeds")
        depths.push(f.blockout.water.waterLevel(root.x,root.z)-root.lift);
      p.undo();
      return {designs,undo:p.size===0,unchanged:clean&&unchanged(),
        depths:depths.length?[Math.min(...depths),Math.max(...depths)]:null};
    });
    record({name:"cover-"+key,file,previewRoots:roots,...result,...data});
    if(key==="reeds" && (!result.depths || result.depths[0]<=0 || result.depths[1]>580))
      errors.push("Reeds outside the shallows");
    if(!result.undo||!result.unchanged||result.designs!==1||!data.grassPerEye.every(e=>e.previewDraws===1&&(!xr||e.previewTriangles<=90000))||data.textureSlots>16)
      errors.push("Check "+key+" brush, drawing and Undo");
    await page.waitForFunction(()=>!window.__forge.theForge().coverPreview.busy);
  }
  await ev(async recipe=>{
    const f=window.__forge.theForge();
    f.blockout.planting.grassCover=false;
    await f.load(recipe,"grass-trial:");
  },fern);
  await settle();
  await pair("fern-falls",[0,4,1.6,-6],true);
  // The stock sow lists have library plants only. Add standard patches to the
  // drawing for a second comparison, preserving the stock recipe and its plants.
  await ev(()=>{
    const f=window.__forge.theForge(), b=f.blockout, roots=b.visiblePlants.slice();
    for(let j=0;j<18;j++) for(let i=0;i<32;i++) {
      const x=(i-16)*540+(j%2)*170,z=6100-j*505;
      if(b.soil(x,z)>b.water.surfaceLevel(x,z)) roots.push({kind:"grass",x,z});
    }
    b.planting.apply(roots,b.soil,b.state.paint,(...a)=>b.clear(...a),undefined,undefined,24,64);
  });
  await settle();
  await pair("fern-falls-added-grass",[0,4,1.6,-12]);
  assert.deepEqual(errors,[]);
} catch (error) {
  errors.push(String(error));
  throw error;
} finally {
  save();
  await browser.close();
  clearTimeout(timer);
}
