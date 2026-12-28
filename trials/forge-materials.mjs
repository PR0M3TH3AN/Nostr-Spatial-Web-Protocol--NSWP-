// After the Orchestrator's --fittings build. No account, relay or listening socket.
// Set FORGE_COATS=1 for four lights or FORGE_THIN=1 for backlit samples.
// node --import tsx trials/forge-materials.mjs .shots/forge-cuts <out> desk|headset
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [build, pictures, device] = process.argv.slice(2);
assert.ok(build && pictures && ["desk", "headset"].includes(device), "Expected <dist> <out> desk|headset");
const coats=process.env.FORGE_COATS==="1",thin=process.env.FORGE_THIN==="1";
assert.ok(!(coats && thin),"Choose one fixture per run");
const started = Date.now(), xr = device === "headset", out = resolve(pictures);
mkdirSync(out, { recursive: true });
const path = name => join(out, (thin?"forge-thin-":coats?"forge-coats-":"forge-materials-") + device + "-" + name);
const browser = await chromium.launch({
  channel: "chrome", headless: true, timeout: 10000,
  args: [...SEALED(), ...GRAPHICS, "--mute-audio"],
});
const ending = setTimeout(() => { void browser.close(); }, Math.max(1, 56000 - (Date.now()-started)));
const errors = [], observations = [], activations=[];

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
    assert.ok(await page.evaluate(()=>!!window.__forge.theForge().blockout.coatings.fine),"Use --fittings");
    if (xr) {
      await page.evaluate(() => {
        window.__xr.position.set(0,1.6,0);
        if (window.__nswpTest.state.xr!=="presenting") window.__nswpTest.controls.run("vr");
      });
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
      // The arm hangs down: the menu on it follows the hand a little and would be a difference between two pictures.
      await page.evaluate(() => { const l=window.__xr.controllers.left; l.position.set(-.25,.8,.25); l.quaternion.set(0,0,0,1); });
      await page.waitForTimeout(1100);
      const menu=await page.evaluate(()=>window.__nswpTest.console.describe());
      assert.ok(!menu.open,"The menu is still up: "+JSON.stringify(menu).slice(0,200));
    }
    // Let real automatic preparation finish before holding a fixed budget
    // for the photographic comparisons. A slow simulated headset may already
    // have shed its detail by the time the first picture is taken.
    if(await page.evaluate(()=>!window.__forge.theForge().blockout.coatings.fine.firstDrawMs)){
      if(name==="cabin")await pose(-2,-4,180);
      else await pose(-1.18,8.5,0,0);
    }
    await page.waitForFunction(()=>window.__forge.theForge().blockout.coatings.fine.firstDrawMs>0);
    activations.push(await page.evaluate(async name=>{
      const clock=window.__forge.theForge().headset ?? window;
      for(let i=0;i<3;i++)await new Promise(done=>clock.requestAnimationFrame(done));
      const fine=window.__forge.theForge().blockout.coatings.fine;
      const {gaps,elapsedMs,on,prepare}=fine;
      const frames={};
      for(const {ms,frame} of prepare.steps)frames[frame]=(frames[frame]??0)+ms;
      const result={name,on,gaps,elapsedMs,startedInXR:fine.startedInXR,firstDrawMs:fine.firstDrawMs,maxGap:Math.max(0,...gaps),work:prepare.steps,
        maxWorkMs:Math.max(0,...Object.values(frames))};
      fine.set(false);
      return result;
    },name));
    await page.evaluate(() => {
      const f = window.__forge.theForge();
      f.panel="terrain";
      f.materialsOpen=true;
      f.wrist.open("materials");
      window.__beforeFine=JSON.stringify(f.recipe());
    });
  };
  const toggle = async on => {
    await page.evaluate(on=>window.__forge.theForge().blockout.coatings.fine.set(on),on);
    await page.waitForFunction(on=>{
      const fine=window.__forge.theForge().blockout.coatings.fine;
      return !fine.preparing && fine.on===on;
    },on,{polling:40});
  };
  // Count actual linked samplers (both stages) on the building material. The
  // camera and tool state must be unchanged within each off/on pair.
  const shot = async (name,on,strength=1) => {
    const figure=name==="figure";
    const mineral=name.startsWith("stone-") || name==="bunker-wall";
    const gain=mineral ? strength/.55 : strength;
    const previous=await page.evaluate(gain=>{
      const f=window.__forge.theForge();
      f.blockout.coatings.fine.uniforms.fineStrength.value=gain;
      return f.renderer.info.render.frame;
    },gain);
    const start=performance.now();
    if(thin)await page.evaluate(on=>window.__thin.set(on),on);
    else await toggle(on);
    await page.waitForFunction(([on,previous,figure])=>{
      const f=window.__forge.theForge(), mat=window.__thin?.material ?? f.blockout.boxes.material;
      const props=f.renderer.properties.get(mat);
      return f.renderer.info.render.frame>previous && props.__version===mat.version &&
        props.currentProgram?.cacheKey.includes(figure?"figure-sample":window.__thin?"thin-sample":"-fine")===on;
    },[on,previous,figure],{polling:40});
    const switchMs=performance.now()-start;
    // Small paired samples for triage, not a physical headset measurement.
    // Keep all screenshots and WebGL queries outside this timing window.
    const intervals = thin || (coats && !name.endsWith("-far")) || ((gain===1 || !on) && ["wood-0.5","stone-0.5","bunker-wall"].includes(name))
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
      const program=r.properties.get(window.__thin?.material ?? f.blockout.boxes.material).currentProgram.program;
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
    assert.equal(result.samplers[thin?"thinCurve":"fineSheet"]??0,Number(on && !figure));
    assert.ok(result.count<=16,JSON.stringify(result.samplers));
    if(on)assert.equal(result.range[0],xr?2.6:3);
    const single=name.endsWith("-4") || name.endsWith("-1.5");
    const suffix=!on ? "-off" : single ? "-on" : strength<1 ? "-soft" : strength>1 ? "-strong" : "-on";
    const file=name+(coats?"":suffix)+".png";
    const pixels=await page.screenshot({path:path(file)});
    observations.push({file,strength:on?strength:0,gain:on?gain:0,switchMs,frameIntervalsMs:intervals,...result});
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
    let changed=0,peak=0,light=0,white=0,whiteAfter=0;
    for(let i=0;i<old.length;i+=4){
      const d=Math.max(...[0,1,2].map(k=>Math.abs(next[i+k]-old[i+k])));
      light+=old[i+1];
      if(Math.min(old[i],old[i+1],old[i+2])>=253)white++;
      if(Math.min(next[i],next[i+1],next[i+2])>=253)whiteAfter++;
      if(d>3)changed++;
      peak=Math.max(peak,d);
    }
    return {changedPercent:400*changed/old.length,peak,meanGreen:4*light/old.length,
      whitePercent:400*white/old.length,whiteAfterPercent:400*whiteAfter/old.length};
  },[a.toString("base64"),b.toString("base64"),xr]);
  const pair=async (name,x,z,yaw,floor,bracket=false)=>{
    await pose(x,z,yaw,floor);
    // After a long teleport the bunker hands lights over for up to 20 frames.
    if(name.startsWith("bunker"))await page.waitForTimeout(800);
    const before=await shot(name,false);
    const preferred=name.startsWith("stone-") || name==="bunker-wall" ? .55 : 1;
    for(const strength of bracket ? [1,.55,1.45] : [preferred]){
      const after=await shot(name,true,strength);
      assert.equal(after.count,before.count+Number(name!=="figure"));
      assert.ok(before.pose.every((v,i)=>Math.abs(v-after.pose[i])<.0001),"View moved at "+name);
      assert.deepEqual(after.lamps,before.lamps);
      if((bracket && strength===preferred) || name.endsWith("-4") || thin || name.startsWith("plaster")){
        const centre=await compare(before.pixels,after.pixels);
        observations.at(-1).centre=centre;
        if(["wood-4","stone-4","door-4","plaster-4"].includes(name))assert.ok(centre.changedPercent<1,"Distance "+name+" "+JSON.stringify(centre));
        if(name.startsWith("plaster"))assert.ok(centre.whitePercent<1 && centre.whiteAfterPercent<1,"White plaster");
        if(name==="hand-front")assert.ok(centre.changedPercent<1,"Front light tinted the hand "+JSON.stringify(centre));
        else if(thin)assert.ok(centre.changedPercent>1,"No visible change at "+name);
      }
    }
    return before;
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
      return kind?key.includes("-"+kind):!["brush","lacquer","leather","linen"].some(k=>key.includes("-"+k));
    },kind);
    await pose(-3.83,-1.35,180);
    await press("face-2");
    await press("side-in");
    const references=new Map();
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
        if(kind==="brush"){
          // The mean stretch is visible at 1.15 m. Move in until the
          // individual hairlines also span several pixels per pitch.
          await pose(-3.83,-.55,180);
          const close=await shot(prefix+"brush-close",detail);
          if(detail){
            const reference=references.get("brush-close");
            assert.ok(reference.pose.every((v,i)=>Math.abs(v-close.pose[i])<.0001));
            assert.deepEqual(close.lamps,reference.lamps);
            observations.at(-1).centre=await compare(reference.pixels,close.pixels);
          }else references.set("brush-close",close);
        }
        await pose(-3.83,-3.55,180);
        const far=await shot(prefix+kind+"-far",detail);
        if(detail){
          const reference=references.get(kind);
          assert.deepEqual(far.lamps,reference.lamps);
          assert.ok(far.pose.every((v,i)=>Math.abs(v-reference.pose[i])<.0001));
          const centre=await compare(reference.pixels,far.pixels);
          observations.at(-1).centre=centre;
          assert.ok(centre.changedPercent<1,"Distant "+kind+" changed "+JSON.stringify(centre));
        }else references.set(kind,far);
        await pose(-3.83,-1.35,180);
        await press(kind==="lacquer"?"coat-clear":"coat-angle",kind==="lacquer"?"0":"90");
        const adjusted=await shot(prefix+kind+(kind==="lacquer"?"-no-clear":"-across"),detail);
        assert.equal(kind==="lacquer"?adjusted.settings.coat:adjusted.settings.angle,kind==="lacquer"?0:90);
        if(kind==="brush"){
          await press("coat-keep");
          await press("coat-undo");
        }else await press("coat-back");
        await settled("");
      }
      for(const kind of ["leather","linen"]){
        await press("coat-"+kind);
        await settled(kind);
        for(const distance of kind==="linen" ? [.49,2] : [.49]){
          await pose(-3.83,-.2-distance,180);
          const name=kind+(distance===2?"-2":"");
          const test=await shot(prefix+name,detail);
          assert.equal(test.count,old.count);
          assert.deepEqual(test.lamps,old.lamps);
          if(detail){
            const reference=references.get(name);
            assert.ok(reference.pose.every((v,i)=>Math.abs(v-test.pose[i])<.0001));
            const centre=await compare(reference.pixels,test.pixels);
            observations.at(-1).centre=centre;
            if(distance===2)assert.ok(centre.changedPercent<1,"Linen at 2 m "+JSON.stringify(centre));
          }else references.set(name,test);
        }
        await press("coat-back");
        await settled("");
        await pose(-3.83,-1.35,180);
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
    await pose(3,-.7,180);
    const protect=on=>page.evaluate(on=>{
      window.__forge.theForge().blockout.coatings.fine.uniforms.protectPlaster.value=on;
    },on);
    await protect(false);
    const raw=await shot("raw-plaster",false);
    await protect(true);
    const plaster=await pair("plaster",3,-.7,180,.1,true);
    assert.ok(raw.pose.every((v,i)=>Math.abs(v-plaster.pose[i])<.0001));
    const bright=await compare(raw.pixels,plaster.pixels);
    observations.find(o=>o.file==="raw-plaster-off.png").centre=bright;
    assert.deepEqual(raw.lamps,plaster.lamps);
    assert.ok(bright.whiteAfterPercent<1,"Bright control still clips");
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
    for(const strength of [1,.55,1.45]){
      const weave=await shot("weave",true,strength);
      assert.deepEqual(weave.lamps,plaster.lamps);
      observations.at(-1).centre=await compare(plaster.pixels,weave.pixels);
    }
    await swatch(false);
    for(const d of [1,2,4])await pair("plaster-"+d,3,-.2-d,180,.1);
    await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout;
      window.__oldStudio=b.state;
      const study=structuredClone(b.state);
      study.lights.find(l=>l.x===3000).power=6;
      b.apply(study);
      b.doors.length=0;
    });
    const low=await pair("plaster-low",3,-.7,180);
    assert.ok(low.lamps.some(([x,,,power])=>x===3 && power===6),"Expected the dimmed study lamp");
    await swatch(true);
    const cloth=await shot("weave-low",true);
    observations.at(-1).centre=await compare(low.pixels,cloth.pixels);
    await swatch(false);
    await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout;
      b.apply(window.__oldStudio);
      b.doors.length=0;
    });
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
  const through=async()=>{
    await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout;
      window.__oldStudio=b.state;
      const study=structuredClone(b.state);
      study.blocks[0].placed=study.blocks[0].placed.filter(p=>p.kind!=="lamp");
      study.lights=[{x:3000,y:1770,z:-700,color:0xfff6ed,power:1,range:1100},
        {x:2550,y:1900,z:-1900,color:0xcbdcff,power:1,range:1600}];
      b.apply(study);
      b.doors.length=0;
    });
    for(const kind of ["candle","leaf","figure","hand"]){
      await page.evaluate(kind=>{
        const b=window.__forge.theForge().blockout;
        const fine=b.coatings.fine;
        if(kind==="hand"){
          const study=structuredClone(b.state);
          study.lights[1].power=3;
          study.lights[1].color=0xfff9f3;
          b.apply(study);
          b.doors.length=0;
        }
        const sample=window.__thin=kind==="figure" ? fine.figureSample(fine.uniforms.fineRange)
          : fine.thinSample(kind,b.coatings.shade,fine.uniforms.fineRange);
        sample.group.rotation.y=Math.PI;
        sample.group.position.set(3,1.7,-1.14);
        b.model.add(sample.group);
      },kind);
      await pair(kind,3,kind==="figure"?-1.48:-1.4,180,.1);
      if(kind==="hand"){
        // Same skin and fill, remove just the light behind the fingers.
        await page.evaluate(()=>{
          const b=window.__forge.theForge().blockout;
          const study=structuredClone(b.state);
          study.lights=study.lights.filter(l=>l.z!==-700);
          b.apply(study);
          b.doors.length=0;
        });
        const front=await pair("hand-front",3,-1.4,180,.1);
        assert.equal(front.lamps.filter(l=>l[3]>0).length,1);
      }
      await page.evaluate(()=>{window.__thin.dispose();delete window.__thin;});
    }
    await page.evaluate(()=>window.__forge.theForge().blockout.apply(window.__oldStudio));
    await finish();
  };
  await load("cabin");
  if(thin)await through();else if(coats)await fourLights();else await materials();
  assert.deepEqual(errors,[]);
  console.log("PASS",device,observations.length,"pictures in", Date.now()-started,"ms");
} finally {
  clearTimeout(ending);
  writeFileSync(path("readings.json"),JSON.stringify({device,errors,activations,observations},null,2));
  await browser.close();
}
