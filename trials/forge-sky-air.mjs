// node --import tsx trials/forge-sky-air.mjs <dist> <out> desk|headset [earlier-dist]
// Use the plants build for an independent dry control, or round four for the
// old shelf and mist. The desktop reads the actual display buffer. A headset
// run takes the matching views without interfering with XR frame ownership.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [folder,output,device,earlier]=process.argv.slice(2);
assert.ok(folder && output && ["desk","headset"].includes(device));
const xr=device==="headset", out=resolve(output), results=[], errors=[], start=Date.now();
mkdirSync(out,{recursive:true});
const file=name=>join(out,"forge-sky-air-"+device+"-"+name);
const stop=setTimeout(()=>{console.error("Air trial exceeded 58 s");process.exit(2);},58000);
stop.unref();
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
let baseline;
async function run(dist,reference){
  const tag=reference?"before-":"after-";
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1280,height:900}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID|too many active/i.test(m.text()))errors.push(m.text().slice(0,1000));});
  const press=async id=>assert.ok(await page.evaluate(id=>window.__nswpTest.controls.run(id),id),id);
  const arrive=async recipe=>{
    await page.goto(origin+"/?recipe=/"+recipe+".json",{timeout:15000});
    await page.waitForFunction(()=>{
      const f=window.__forge?.theForge();
      return window.__nswpTest?.state?.["forge-ready"] && f?.ready && f.root && !f.switching && !f.transitioning;
    },null,{timeout:15000});
    if(xr){
      await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
      if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await press("vr");
      await page.waitForFunction(()=>window.__forge.theForge().inXR);
      await page.evaluate(()=>window.__forge.freezeBudget(true));
    }
    await press(xr?"arm-explore":"fg-explore");
    await page.waitForFunction(()=>{
      const f=window.__forge.theForge();
      return f.ready && f.exploring && !f.view.active && !f.transitioning;
    });
    await page.evaluate(()=>{
      const f=window.__forge.theForge(), b=f.blockout, a=b.atmosphere, old=b.state;
      const dome=f.kit.scene.getObjectByName("forge-daylight");
      // Temporary state in this sealed page. No save, edit or recipe action.
      window.atAir=(kind,minutes)=>{
        a.resetSkyPreview?.();
        b.state={...old,azimuth:90,climate:kind?{kind,amount:75,sound:0,channel:0}:undefined,
          atmosphere:{...old.atmosphere,clouds:48,pattern:48,stretch:8,speed:0,minutes}};
        dome.material.uniforms.drift.value.set(0,0);
        a.apply(b.state,b.water.sky,b.water.sunlight);
      };
      // A horizontal edge at the middle of the framebuffer, no trees at the
      // sampling points. The lower half uses a real lit Forge material with
      // its normal render callback. The upper half uses the live sky shader.
      window.compass=dry=>{
        const r=f.renderer, gl=r.getContext(), scene=new f.kit.scene.constructor(), cam=f.camera.clone(false);
        const view=r.getViewport(b.water.sunlight.clone()), clip=r.getScissor(view.clone());
        const was=r.getScissorTest(), target=r.getRenderTarget(), auto=r.autoClear;
        const sky=dome.clone(false), land=dome.clone(false);
        sky.quaternion.identity();
        scene.fog=f.kit.scene.fog;
        land.quaternion.identity();
        land.geometry=dome.geometry.clone();
        const pos=land.geometry.attributes.position;
        for(let i=0;i<pos.count;i++)pos.setY(i,Math.min(0,pos.getY(i)));
        land.scale.setScalar(dry?22:4096);
        land.name="trial-ground";
        land.material=b.planting.material.clone();
        land.material.vertexColors=false;
        land.material.side=1;
        land.material.emissive.setRGB(.13,.01,.03);
        land.material.fog=true;
        land.renderOrder=0;
        land.frustumCulled=false;
        f.group.add(land);
        scene.add(land,sky);
        cam.position.set(0,0,0);
        cam.fov=50;
        cam.near=.05;
        cam.far=8500;
        cam.aspect=dry?2:1/8;
        cam.updateProjectionMatrix();
        const samples=[];
        try{
          if(!dry && !(sky.material.uniforms.airLayer?.value.x>0))throw Error("Missing wet sky");
          r.setRenderTarget(null);
          r.autoClear=true;
          const ratio=r.getPixelRatio(), w=dry?512:80,h=dry?256:640;
          r.setScissorTest(true);
          r.setViewport(0,0,w/ratio,h/ratio);
          r.setScissor(0,0,w/ratio,h/ratio);
          for(let i=0;i<(dry?1:8);i++){
            cam.rotation.set(0,-i*Math.PI/4,0);
            r.render(scene,cam);
            const read=(x,y,w,h)=>{
              const data=new Uint8Array(w*h*4);
              gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
              if(gl.getError()!==gl.NO_ERROR)throw Error("Failed to read the display buffer");
              return data;
            };
            if(dry){
              const raw=read(0,0,w,h), canvas=document.createElement("canvas");
              canvas.width=w;canvas.height=h;
              const pixels=new ImageData(w,h);
              for(let y=0;y<h;y++)pixels.data.set(raw.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);
              canvas.getContext("2d").putImageData(pixels,0,0);
              return canvas.toDataURL().split(",")[1];
            }
            const line=read(w/2,h/2-2,1,4), ground=Array.from(line.slice(0,3)), above=Array.from(line.slice(12,15));
            // Prove the two adjacent pixels actually straddle the silhouette.
            if(!i){
              sky.visible=false;
              scene.background=land.material.color.clone().setRGB(1,0,1);
              r.render(scene,cam);
              const mask=read(w/2,h/2-2,1,4);
              if(mask[1]===0 || mask[13]!==0 || mask[12]!==255)throw Error("Missed the test ground edge");
              scene.background=null;
              sky.visible=true;
            }
            const Y=([r,g,b])=>.2126*r+.7152*g+.0722*b;
            samples.push({bearing:45*i,sky:above,ground,
              color:Math.max(...above.map((v,j)=>Math.abs(v-ground[j])))/255,
              brightness:Math.abs(Y(above)-Y(ground))/Math.max(1,Y(above))});
          }
          return samples;
        }finally{
          land.geometry.dispose();
          land.material.dispose();
          r.setRenderTarget(target);
          r.setViewport(view);r.setScissor(clip);r.setScissorTest(was);r.autoClear=auto;
        }
      };
    });
  };
  const pose=([x,z,yaw,pitch])=>page.evaluate(([x,z,yaw,pitch])=>{
    window.__nswpTest.teleport(x,z);window.__nswpTest.face(yaw,pitch);
    if(window.__xr){
      const a=pitch*Math.PI/360;
      window.__xr.quaternion.set(Math.sin(a),0,0,Math.cos(a));
    }
  },[x,z,yaw,pitch]);
  const sample=async(name,photo=true)=>{
    await page.waitForTimeout(210);
    if(photo)await page.screenshot({path:file(tag+name+".png")});
    if(xr || reference)return;
    const readings=await page.evaluate(()=>window.compass(false));
    results.push({name,readings});
  };
  const dry=async name=>{
    await page.evaluate(()=>window.atAir(null,720));
    await page.waitForTimeout(270);
    if(xr)return;
    const raw=Buffer.from(await page.evaluate(()=>window.compass(true)),"base64");
    writeFileSync(file(tag+name+".png"),raw);
    baseline??=raw;
    assert.ok(baseline.equals(raw),"Dry control changed at "+tag+name);
    results.push({name:tag+name,identical:true});
  };
  await arrive("pump-house");
  await pose([22,6,24,4]);
  await dry("dry");
  const available=await page.evaluate(async()=>{
    const a=window.__forge.theForge().blockout.atmosphere;
    await a.setCloudShadows?.(true);
    a.resetSkyPreview?.();
    return {air:"weatherAir" in a,storm:!!a.skyPreview?.uniforms.stormLine};
  });
  // In one JS task, render the actual yard through a weather round trip.
  // No clock, wind, camera, audio, visibility or streaming tick between draws.
  if(!xr && !reference && available.air){
    const pair=await page.evaluate(()=>{
      const f=window.__forge.theForge(), b=f.blockout, a=b.atmosphere, r=f.renderer;
      const scene=f.kit.scene, cam=f.camera, target=r.getRenderTarget();
      const draw=rain=>{
        window.atAir(rain?"Rain":null,720);
        a.update(0,false,false,false,rain ? .02475 : 0,0xb4cde0,rain);
        r.render(scene,cam);
      };
      try{
        r.setRenderTarget(null);
        draw(false);
        draw(false);
        const before=r.domElement.toDataURL().split(",")[1];
        draw(true);
        const wet=r.domElement.toDataURL().split(",")[1];
        draw(false);
        return {before,wet,after:r.domElement.toDataURL().split(",")[1]};
      }finally{r.setRenderTarget(target);}
    });
    for(const [key,data] of Object.entries(pair))writeFileSync(file("yard-"+key+".png"),Buffer.from(data,"base64"));
    results.push({name:"dry-yard",identical:pair.before===pair.after,changed:pair.before!==pair.wet});
    assert.ok(pair.before!==pair.wet,"Rain must change the actual yard");
    assert.ok(pair.before===pair.after,"Dry yard changed after the rain cleared");
  }
  if(reference || available.air){
    for(const [time,minutes] of [["noon",720],["sunset",1050],["night",0]]){
      await pose([22,6,time==="sunset"?180:270,4]);
      for(const kind of ["Rain","Fog"]){
        await page.evaluate(([kind,t])=>window.atAir(kind,t),[kind,minutes]);
        await sample(kind.toLowerCase()+"-"+time,time!=="night");
      }
    }
  }
  if(available.storm){
    const mist=async name=>{
      await page.evaluate(async()=>{
        window.atAir(null,423);
        await window.__forge.theForge().blockout.atmosphere.setSkyEffect("valley",true);
      });
      await page.waitForFunction(()=>window.__forge.theForge().blockout.atmosphere.skyPreview.uniforms.valley.value.x>0);
      await sample(name);
    };
    await pose([22,6,24,4]);
    await mist("moor-on");
    await pose([22,6,105,13]);
    await page.evaluate(async()=>{
      window.atAir(null,423);
      await window.__forge.theForge().blockout.atmosphere.setSkyEffect("front",true);
    });
    for(const [name,time] of [["horizon",0],["wind",3],["distant-rain",5],["dark",7],["rain",12],["light",15.25],["thunder",18]]){
      await page.evaluate(t=>{window.__forge.theForge().blockout.atmosphere.skyPreview.phase=t;},time);
      await sample("front-"+name,["dark","rain","thunder"].includes(name));
    }
    await dry("restored");
    await arrive("split-falls");
    await pose([5,-12,147.99461679191648,-4]);
    await mist("hill-mist");
  }else await dry("restored");
  await ctx.close();
}
try{
  if(earlier)await run(earlier,true);
  await run(folder,false);
  assert.deepEqual(errors,[]);
  for(const {name,readings} of results)for(const row of readings??[]){
    assert.ok(row.color<.03 && row.brightness<.03,name+" "+JSON.stringify(row));
  }
}finally{
  writeFileSync(file("readings.json"),JSON.stringify({device,elapsedMs:Date.now()-start,errors,results},null,2));
  await browser.close();
  clearTimeout(stop);
}
