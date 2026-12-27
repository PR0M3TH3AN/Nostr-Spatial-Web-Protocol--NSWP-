// After the Orchestrator's --fittings build. No account, relay or listening socket.
// Set FORGE_COATS=1 for the separate four-light run.
// node --import tsx trials/forge-materials.mjs .shots/forge-cuts <out> desk|headset
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [build, pictures, device] = process.argv.slice(2);
assert.ok(build && pictures && ["desk", "headset"].includes(device), "Expected <dist> <out> desk|headset");
const coats=process.env.FORGE_COATS==="1";
const started = Date.now(), xr = device === "headset", out = resolve(pictures);
mkdirSync(out, { recursive: true });
const path = name => join(out, (coats?"forge-coats-":"forge-materials-") + device + "-" + name);
const browser = await chromium.launch({
  channel: "chrome", headless: true, timeout: 10000,
  args: [...SEALED(), ...GRAPHICS, "--mute-audio"],
});
const ending = setTimeout(() => { void browser.close(); }, Math.max(1, 56000 - (Date.now()-started)));
const errors = [], observations = [];

try {
  const ctx = await browser.newContext({serviceWorkers:"block", viewport:{width:xr?1600:1280, height:800}});
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, resolve(build));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => {
    if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many texture/i.test(msg.text())) errors.push(msg.text().slice(0,800));
  });
  const wait = () => page.waitForFunction(() => {
    const f = window.__forge?.theForge?.();
    return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.switching && !f.refining && !f.pending && !f.transitioning;
  });
  const pose = async (x,z,yaw,floor=.1) => {
    await page.evaluate(([x,z,yaw,floor]) => {
      window.__forge.theForge().groundOffset=floor;
      window.__nswpTest.teleport(x,z);
      window.__nswpTest.face(yaw,0);
    }, [x,z,yaw,floor]);
    // Teleport starts a walk to the new footing (including a shelf at
    // door-4). In the disposable scene only, end that walk before either
    // picture. The camera matrix alone cannot see the world moving up.
    await page.waitForTimeout(145);
    await page.evaluate(floor=>{
      const f=window.__forge.theForge();
      f.walkingTarget=f.settle=null;
      f.groundOffset=floor;
      f.group.position.y=-floor;
      f.group.updateMatrixWorld(true);
    },floor);
    await page.waitForFunction(floor=>{
      const f=window.__forge.theForge();
      return f.walkingTarget==null && !f.settle && Math.abs(f.group.position.y+floor)<.0001;
    },floor);
  };
  const load = async name => {
    await page.goto(origin + "/?example=" + name + "-cuts");
    await wait();
    assert.equal(await page.evaluate(() => window.__forge.theForge().blockout.coatings.fine?.on),false,"Use --fittings, default off");
    if (xr) {
      await page.evaluate(() => {
        window.__xr.position.set(0,1.6,0);
        if (window.__nswpTest.state.xr!=="presenting") window.__nswpTest.controls.run("vr");
      });
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
      await page.waitForTimeout(500);
    }
    await page.evaluate(() => {
      const f = window.__forge.theForge();
      f.panel="terrain";
      f.materialsOpen=true;
      f.wrist.open("materials");
      window.__beforeFine=JSON.stringify(f.recipe());
    });
  };
  const toggle = async on => {
    const pressed=await page.evaluate(([on,coats])=>{
      const f=window.__forge.theForge();
      if(f.blockout.coatings.fine.on===on) return true;
      if(coats){f.blockout.coatings.fine.set(on);return true;}
      return window.__nswpTest.controls.run("fg-mat-fine");
    },[on,coats]);
    assert.ok(pressed, "Wall detail control unavailable");
    await page.waitForFunction(on=>{
      const fine=window.__forge.theForge().blockout.coatings.fine;
      return !fine.preparing && fine.on===on;
    },on,{polling:40});
  };
  // Count actual linked samplers (both stages) on the building material. The
  // camera and tool state must be unchanged within each off/on pair.
  const shot = async (name,on,strength=1) => {
    const first=await page.evaluate(([strength,on])=>{
      const f=window.__forge.theForge(),fine=f.blockout.coatings.fine;
      fine.uniforms.fineStrength.value=strength;
      if(!on || fine.uniforms.fineSheet.value)return false;
      // Measure across activation. Worker wall time does not equal a dropped frame.
      const clock=f.headset ?? window, samples=window.__fineFrames=[];
      let last;
      const tick=now=>{
        if(window.__fineFrames!==samples)return;
        if(last!==undefined)samples.push(now-last);
        last=now;
        clock.requestAnimationFrame(tick);
      };
      clock.requestAnimationFrame(tick);
      return true;
    },[strength,on]);
    const start=performance.now();
    await toggle(on);
    await page.waitForFunction(on=>{
      const f=window.__forge.theForge(), mat=f.blockout.boxes.material;
      const props=f.renderer.properties.get(mat);
      return props.__version===mat.version && props.currentProgram?.cacheKey.includes("-fine")===on;
    },on,{polling:40});
    const switchMs=performance.now()-start;
    const activation=first ? await page.evaluate(async()=>{
      const f=window.__forge.theForge(),clock=f.headset ?? window;
      for(let i=0;i<3;i++)await new Promise(done=>clock.requestAnimationFrame(done));
      const gaps=window.__fineFrames;
      window.__fineFrames=null;
      return {gaps,maxGap:Math.max(0,...gaps),work:f.blockout.coatings.fine.prepare.steps};
    }) : undefined;
    // Small paired samples for triage, not a physical headset measurement.
    // Keep all screenshots and WebGL queries outside this timing window.
    const intervals = coats || (strength===1 && ["wood-0.5","stone-0.5","bunker-wall"].includes(name))
      ? await page.evaluate(()=>new Promise(resolve=>{
          const clock=window.__forge.theForge().headset ?? window, samples=[];
          let last, warm=4;
          function frame(now) {
            if(warm--<=0) samples.push(now-last);
            last=now;
            if(samples.length===16)resolve(samples);
            else clock.requestAnimationFrame(frame);
          }
          clock.requestAnimationFrame(frame);
        })) : [];
    const result=await page.evaluate(()=>{
      const f=window.__forge.theForge(), r=f.renderer, gl=r.getContext();
      const program=r.properties.get(f.blockout.boxes.material).currentProgram.program;
      const types=new Set([gl.SAMPLER_2D,gl.SAMPLER_CUBE,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,
        gl.SAMPLER_2D_SHADOW,gl.SAMPLER_2D_ARRAY_SHADOW,gl.SAMPLER_CUBE_SHADOW,
        gl.INT_SAMPLER_2D,gl.INT_SAMPLER_3D,gl.INT_SAMPLER_CUBE,gl.INT_SAMPLER_2D_ARRAY,
        gl.UNSIGNED_INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_3D,gl.UNSIGNED_INT_SAMPLER_CUBE,gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
      const samplers={};
      for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
        const u=gl.getActiveUniform(program,i);
        if(types.has(u.type))samplers[u.name]=u.size;
      }
      const finish=f.blockout.coatings.fine.coats;
      return {finish:finish.preview?.kind,settings:finish.preview?.values,compile:finish.prepare.steps,
        samplers, count:Object.values(samplers).reduce((a,b)=>a+b,0),
        pose:[...f.camera.matrixWorld.elements,...f.group.matrixWorld.elements,f.groundOffset],
        lamps:f.blockout.lights.map(l=>[...l.position.toArray(),l.intensity]),range:f.blockout.coatings.fine.uniforms.fineRange.value.toArray(),
        performance:window.__forge.performance()};
    });
    assert.equal(result.samplers.fineSheet??0,Number(on));
    assert.ok(result.count<=16,JSON.stringify(result.samplers));
    if(on)assert.equal(result.range[0],xr?2.6:3);
    const file=name+(coats?"":strength<1?"-soft":strength>1?"-strong":on?"-on":"-off")+".png";
    const pixels=await page.screenshot({path:path(file)});
    observations.push({file,strength:on?strength:0,switchMs,activation,frameIntervalsMs:intervals,...result});
    assert.deepEqual(errors,[]);
    const after=await page.evaluate(()=>{
      const f=window.__forge.theForge();
      return [...f.camera.matrixWorld.elements,...f.group.matrixWorld.elements,f.groundOffset];
    });
    assert.ok(after.every((v,i)=>Math.abs(v-result.pose[i])<.0001),"View moved during "+file);
    return {...result,pixels};
  };
  // Decode actual screenshots away from the timing window. Keep controls,
  // controllers, ceiling and floor outside the centre of each eye.
  const compare=async(a,b)=>page.evaluate(async ([a,b,xr])=>{
    const read=async data=>{
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const image=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
      const c=document.createElement("canvas");
      c.width=320;c.height=220;
      const ctx=c.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(image,(xr?image.width/4:image.width/2)-160,image.height/2-110,320,220,0,0,320,220);
      image.close();
      return ctx.getImageData(0,0,320,220).data;
    };
    const old=await read(a),next=await read(b);
    let changed=0,peak=0,light=0;
    for(let i=0;i<old.length;i+=4){
      const d=Math.max(...[0,1,2].map(k=>Math.abs(next[i+k]-old[i+k])));
      light+=old[i+1];
      if(d>3)changed++;
      peak=Math.max(peak,d);
    }
    return {changedPercent:400*changed/old.length,peak,meanGreen:4*light/old.length};
  },[a.toString("base64"),b.toString("base64"),xr]);
  const pair=async (name,x,z,yaw,floor,bracket=false)=>{
    await pose(x,z,yaw,floor);
    // After a long teleport the bunker hands lights over for up to 20 frames.
    if(name.startsWith("bunker"))await page.waitForTimeout(800);
    const before=await shot(name,false);
    for(const strength of bracket ? [1,.55,1.45] : [1]){
      const after=await shot(name,true,strength);
      assert.equal(after.count,before.count+1);
      assert.ok(before.pose.every((v,i)=>Math.abs(v-after.pose[i])<.0001),"View moved at "+name);
      if((bracket && strength===1) || name==="door-4"){
        const centre=await compare(before.pixels,after.pixels);
        observations.at(-1).centre=centre;
        if(name==="door-4")assert.ok(centre.changedPercent<1,"Distant door changed "+JSON.stringify(centre));
      }
    }
  };
  const finish=async()=>{
    await toggle(false);
    assert.ok(await page.evaluate(()=>window.__beforeFine===JSON.stringify(window.__forge.theForge().recipe())),"A preview changed the recipe");
  };
  const fourLights=async()=>{
    // Only the disposable renderer sees this fixture. Replace the hanging
    // lamp with four explicitly located sources that all reach the near wall.
    await page.evaluate(()=>{
      const f=window.__forge.theForge(), b=f.blockout;
      window.__oldStudio=b.state;
      const study=structuredClone(b.state);
      study.blocks[0].placed=study.blocks[0].placed.filter(p=>p.kind!=="lamp");
      study.lights=[
        [-4630,2170,-920,0xffe2b9,3],[-3370,1850,-2160,0xb6dfff,5],
        [-2320,910,-880,0xffcea1,4],[-4260,580,-1700,0xfff5df,3],
      ].map(([x,y,z,color,power])=>({x,y,z,color,power,range:5200}));
      b.apply(study);
      b.doors.length=0;
      f.panel="build";f.wrist.open("skins");
      b.tool="select";b.pick={index:0,light:false};
      window.__fixture=JSON.stringify(f.recipe());
    });
    const press=async(id,value)=>{
      assert.ok(await page.evaluate(([id,value])=>window.__nswpTest.controls.run("fg-skin-"+id,value),[id,value]),id);
    };
    const settled=async kind=>page.waitForFunction(kind=>{
      const f=window.__forge.theForge(),b=f.blockout, c=b.coatings.fine.coats,m=b.boxes.material;
      const props=f.renderer.properties.get(m);
      if(c.preparing || (c.preview?.kind??"")!==kind || props.__version!==m.version)return false;
      const key=props.currentProgram.cacheKey;
      return kind?key.includes("-"+kind):!key.includes("-brush")&&!key.includes("-lacquer");
    },kind);
    await pose(-3.83,-1.35,180);
    await press("face-2");
    await press("side-in");
    for(const detail of [false,true]){
      const prefix=detail?"fine-":"base-";
      const old=await shot(prefix+"original",detail);
      assert.equal(old.lamps.filter(l=>l[3]>0).length,4);
      for(const kind of ["lacquer","brush"]){
        await press("coat-"+kind);
        await settled(kind);
        const test=await shot(prefix+kind,detail);
        assert.equal(test.count,old.count);
        assert.deepEqual(test.lamps,old.lamps);
        assert.ok(old.pose.every((v,i)=>Math.abs(v-test.pose[i])<.0001));
        observations.at(-1).centre=await compare(old.pixels,test.pixels);
        await press(kind==="lacquer"?"coat-clear":"coat-angle",kind==="lacquer"?"0":"90");
        const adjusted=await shot(prefix+kind+(kind==="lacquer"?"-no-clear":"-across"),detail);
        assert.equal(kind==="lacquer"?adjusted.settings.coat:adjusted.settings.angle,kind==="lacquer"?0:90);
        if(kind==="brush"){
          await press("coat-keep");
          await press("coat-undo");
        }else await press("coat-back");
        await settled("");
      }
      const restored=await shot(prefix+"restored",detail);
      observations.at(-1).centre=await compare(old.pixels,restored.pixels);
    }
    assert.ok(await page.evaluate(()=>{
      const f=window.__forge.theForge();
      const clean=window.__fixture===JSON.stringify(f.recipe());
      f.blockout.apply(window.__oldStudio);
      return clean;
    }),"A finish changed the test world");
    await finish();
  };
  const materials=async()=>{
    await pose(-2,-4,180);
    await page.waitForFunction(()=>window.__forge.theForge().blockout.doors.some(d=>d.index===0 && d.offset===0));
    // Hold the cabin door closed for this optical comparison. Normally it
    // slides into the wall as soon as a visitor comes within 2.3 metres.
    await page.evaluate(()=>{window.__forge.theForge().blockout.doors.length=0;});
    for(const d of [.5,1.5,4]){
      await pair("wood-"+d,-4,-.2-d,180,.1,d===.5);
      await pair("stone-"+d,-4.8+d,-2.5,90,.1,d===.5);
      await pair("door-"+d,-2,-.14-d,180,.1,d===.5);
      // Shelves and lamp bodies are separate meshes. Check their backing walls.
      await pair("shelves-"+d,-4.2,-4.8+d,0);
      await pair("lamp-"+d,.1,-4.8+d,0);
    }
    // The study has plain plaster on +Z. Compare a temporary cloth swatch
    // on that same wall by changing only the sheet index and finish gain.
    await pair("plaster",3,-.7,180,.1,true);
    const swatch=async cloth=>page.evaluate(cloth=>{
      const fine=window.__forge.theForge().blockout.coatings.fine;
      const u=fine.uniforms;
      if(cloth){
        window.__swatch=[u.fineKind.value.slice(),u.fineFinish.value.slice()];
        u.fineKind.value.fill(3);
        u.fineFinish.value.fill(1);
      }else{
        u.fineKind.value.set(window.__swatch[0]);
        u.fineFinish.value.set(window.__swatch[1]);
      }
    },cloth);
    await swatch(true);
    for(const strength of [1,.55,1.45])await shot("weave",true,strength);
    await swatch(false);
    // Exterior, so the full approach fits. Extra samples around the fade.
    for(const d of [6,3.1,2.9,2.5,2,1,.5]){
      await pose(-4,d,0);
      await shot("approach-"+d,true);
    }
    await finish();
    await load("bunker");
    // The furnished example removes the guard light. Its yard lamp is
    // at (0,2.18,8.98). The outer gate is a separate unpainted effect.
    // Face the actual plant-room steel leaf from inside under its own lamp.
    await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout;
      if(!b.doors.some(d=>d.index===4 && d.offset===0))throw Error("Missing plant door");
      b.doors.length=0;
    });
    await pair("bunker-wall",-1.18,8.5,0,0,true);
    await pair("bunker-door",-2.19,-1,-90,0,true);
    await finish();
  };
  await load("cabin");
  if(coats)await fourLights();else await materials();
  assert.deepEqual(errors,[]);
  console.log("PASS",device,observations.length,"pictures in", Date.now()-started,"ms");
} finally {
  clearTimeout(ending);
  writeFileSync(path("readings.json"),JSON.stringify({device,errors,observations},null,2));
  await browser.close();
}
