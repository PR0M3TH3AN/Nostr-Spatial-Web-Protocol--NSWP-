// node trials/forge-x10-laptop.mjs <joined> <out> --looks
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

export async function compareLooks(page,out){
  const press=async id=>assert.ok(await page.evaluate(id=>window.__nswpTest.controls.run("fg-x10-"+id),id),id);
  const check=async (depth,shafts)=>page.waitForFunction(([depth,shafts])=>{
    const f=window.__forge.theForge(), {close,evening}=f.group.userData;
    const live=f.blockout.coatings.fine.close;
    const scale=depth===3?1.5:depth===2?1.25:1;
    return close.setup.enhanced===(depth>=2?depth:depth===1.4) && live.parallax===depth &&
      Math.abs(live.reach-scale*close.setup.distance/100)<1e-6 &&
      evening.effects?.setup.shafts===shafts && !close.held && !evening.held;
  },[depth,shafts]);
  await check(1.4,55);
  await press("look"); await check(1,25);
  await press("look"); await check(1.4,55);
  for(const depth of [2,3,1,1.4]){await press("depth"); await check(depth,55);}
  for(const shafts of [80,100,25,55]){await press("shafts"); await check(1.4,shafts);}
  // The synthetic headset can enter over the hill. Begin on the guard-room
  // floor so the timed comparison returns to the same view as the desk stills.
  await page.evaluate(()=>{
    const f=window.__forge.theForge(), t=f.group.userData.x10Tour, rig=f.kit.drawnWith.camera.parent;
    const desk=t.spots[0];
    rig.position.set(desk.x,0,desk.z);
    rig.rotation.set(0,desk.yaw*Math.PI/180,0);
    f.groundOffset=desk.y; f.group.position.y=-desk.y;
    t.host.begin();
  });
  for(const [name,x,z,yaw] of [["desk",4.4,6.55,-86],["brick",6.52,6.71,-48],["window",4.8,6.25,-132]]){
    await page.evaluate(async ([x,z,yaw])=>{
      const t=window.__forge.theForge().group.userData.x10Tour;
      await t.host.move({...t.spots[0],x,y:0,z,yaw});
    },[x,z,yaw]);
    await page.waitForFunction(([x,z])=>{
      const f=window.__forge.theForge(), e=f.localEye;
      return !f.settling && Math.hypot(e.x-x,e.y-1.6,e.z-z)<.12;
    },[x,z]);
    await page.waitForTimeout(name==="desk"?6700:2400);
    const result=await page.evaluate(capture);
    console.log(name,result);
    assert.equal(result.newPrograms,0);
    assert.deepEqual(result.repeat,[0,0]);

    for(const look of ["A","depth","B","depth2","depth3","rays80","rays100"]){
      const image=await page.evaluate(look=>window.framesAB[look],look);
      writeFileSync(resolve(out,name+"-"+look+".png"),Buffer.from(image,"base64"));
    }
    if(name==="brick" || name==="desk"){
      for(const key of ["depth","depth2","depth3","oneToThree"])assert.ok(result[key].every(n=>n>0),name+" "+key);
    }
    if(name!=="brick"){
      for(const key of ["rays","rays80","rays100"])assert.ok(result[key].every(n=>n>0),name+" "+key);
    }
  }
  await page.evaluate(()=>window.__forge.theForge().group.userData.x10Tour.host.restore());
  const atDesk=()=> {
    const {x,y,z}=window.__forge.theForge().localEye;
    return Math.hypot(x-4.4,y-1.6,z-6.55)<.15;
  };
  await page.waitForFunction(atDesk);
  await press("look"); await check(1,25);
  await press("compare");
  await page.waitForFunction(()=>window.__forge.theForge().sceneFrame!==undefined);
  await press("compare");
  await check(1,25);
  await press("compare");
  await page.waitForFunction(()=>!window.__forge.theForge().sceneFrame);
  await check(1,25);
  const result=await page.evaluate(()=>{
    const item=window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(r=>r.id==="fg-x10-compare-result");
    return typeof item?.label==="function"?item.label():item?.label;
  });
  assert.ok(await page.evaluate(atDesk));
  assert.match(result??"",/A .*fps.*B .*fps/);
  console.log("PASS timed comparison and restore",result);
  await press("look");
  await press("depth"); await press("depth"); await press("shafts"); await press("shafts");
  await check(3,100);
  await press("look"); await check(1,25);
  await press("look"); await check(3,100);
  // Check one independent comparison to completion, and stop the other one
  // with the A override live. The normal room opening temporarily borrows B.
  const held=async (depth,shafts)=>page.waitForFunction(([depth,shafts])=>{
    const f=window.__forge.theForge(), {close,evening}=f.group.userData;
    return close.held && evening.held && f.blockout.coatings.fine.close.parallax===depth &&
      evening.effects?.setup.shafts===shafts;
  },[depth,shafts]);
  await press("effects"); await press("compare");
  await held(1,100); await held(3,100);
  await page.waitForFunction(()=>!window.__forge.theForge().sceneFrame);
  await check(3,100);
  await press("effects"); await press("compare");
  await held(3,25); await press("compare");
  await check(3,100);
  assert.ok(await page.evaluate(atDesk));
  console.log("PASS independent wall and shaft comparisons, stop and restore");
}

// Hold the same simulation frame, lighting, particles, shadow map and both eyes.
// Compare the two changes separately and the original twice to detect drift.
function capture(){
  const f=window.__forge.theForge(),r=f.renderer,gl=r.getContext(),{scene,drawnWith}=f.kit;
  const {close,evening}=f.group.userData, lights=evening.effects;
  const opening={...close.setup};
  const gains=[lights.tube,lights.spot,lights.window].map(l=>l.beam.air.material.uniforms.airGain);
  const base=gains.map(g=>g.value);
  return new Promise((resolve,reject)=>{
    const render=r.render;
    r.render=function(s,c){
      if(s!==scene || c!==drawnWith.camera || !r.xr.enabled)return render.call(r,s,c);
      r.render=render;
      try {
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const draw=(depth,rays)=>{
          close.room.apply({...opening,enhanced:depth});
          close.room.frame(f.localEye);
          gains.forEach((g,i)=>g.value=base[i]*(rays/55));
          render.call(r,s,c);
          const data=new Uint8ClampedArray(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
          if(gl.getError()!==gl.NO_ERROR || gl.isContextLost())throw Error("Capture failed");
          return data;
        };
        const programs=r.info.programs.length;
        const A=draw(false,25);
        const views=r.xr.getCamera().cameras.map(c=>c.viewport.toArray());
        const changed=(a,b)=>views.map(([x,y,width,height])=>{
          let n=0;
          for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++){
            const p=(j*w+i)*4;
            if(a[p]!==b[p]||a[p+1]!==b[p+1]||a[p+2]!==b[p+2])n++;
          }
          return n;
        });
        const image=bytes=>{
          const [x,y,width,height]=views[0],canvas=document.createElement("canvas");
          canvas.width=width;canvas.height=height;
          const ctx=canvas.getContext("2d",{alpha:false}),data=ctx.createImageData(width,height);
          for(let i=0;i<height;i++){
            const p=((y+height-1-i)*w+x)*4;
            data.data.set(bytes.subarray(p,p+width*4),i*width*4);
          }
          for(let i=3;i<data.data.length;i+=4)data.data[i]=255;
          ctx.putImageData(data,0,0);
          return canvas.toDataURL().split(",")[1];
        };
        window.framesAB={A:image(A)};
        const result={};
        const step=(before,key,depth,rays)=>{
          const data=draw(depth,rays);
          result[key]=changed(before,data);
          window.framesAB[key]=image(data);
          return data;
        };
        // A and depth3 use the same 25% shafts and differ in wall depth alone.
        const depth=step(A,"depth",true,25);
        result.oneToThree=changed(A,step(step(depth,"depth2",2,25),"depth3",3,25));
        const B=step(depth,"B",true,55);
        result.rays=result.B;
        step(step(B,"rays80",true,80),"rays100",true,100);
        resolve({...result,repeat:changed(A,draw(false,25)),newPrograms:r.info.programs.length-programs});
      } catch(e){reject(e);}
      finally {close.room.apply(opening);close.room.frame(f.localEye);gains.forEach((g,i)=>g.value=base[i]);render.call(r,s,c);}
    };
  });
}
