// node trials/forge-x10-laptop.mjs <joined> <out> --looks
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

export async function compareLooks(page,out){
  const press=async id=>assert.ok(await page.evaluate(id=>window.__nswpTest.controls.run("fg-x10-"+id),id),id);
  const check=async on=>page.waitForFunction(on=>{
    const f=window.__forge.theForge(), {close,evening}=f.group.userData;
    return close.setup.enhanced===on && f.blockout.coatings.fine.close.enhanced===on &&
      evening.effects?.setup.shafts===(on?55:25) && !close.held && !evening.held;
  },on);
  await check(true);
  await press("look"); await check(false);
  await press("look"); await check(true);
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

    for(const look of ["A","depth","B"]){
      const image=await page.evaluate(look=>window.framesAB[look],look);
      writeFileSync(resolve(out,name+"-"+look+".png"),Buffer.from(image,"base64"));
    }
    assert.ok(result[name==="brick"?"depth":"rays"].every(n=>n>0));
  }
  await page.evaluate(()=>window.__forge.theForge().group.userData.x10Tour.host.restore());
  const atDesk=()=> {
    const {x,y,z}=window.__forge.theForge().localEye;
    return Math.hypot(x-4.4,y-1.6,z-6.55)<.15;
  };
  await page.waitForFunction(atDesk);
  await press("look"); await check(false);
  await press("compare");
  await page.waitForFunction(()=>window.__forge.theForge().sceneFrame!==undefined);
  await press("compare");
  await check(false);
  await press("compare");
  await page.waitForFunction(()=>!window.__forge.theForge().sceneFrame);
  await check(false);
  const result=await page.evaluate(()=>{
    const item=window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(r=>r.id==="fg-x10-compare-result");
    return typeof item?.label==="function"?item.label():item?.label;
  });
  assert.ok(await page.evaluate(atDesk));
  assert.match(result??"",/A .*fps.*B .*fps/);
  console.log("PASS timed comparison and restore",result);
}

// Hold the same simulation frame, lighting, particles, shadow map and both eyes.
// Compare the two changes separately and the original twice to detect drift.
function capture(){
  const f=window.__forge.theForge(),r=f.renderer,gl=r.getContext(),{scene,drawnWith}=f.kit;
  const walls=f.blockout.coatings.fine.close, lights=f.group.userData.evening.effects;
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
          walls.enhanced=depth;
          gains.forEach((g,i)=>g.value=rays?base[i]:base[i]*25/55);
          render.call(r,s,c);
          const data=new Uint8ClampedArray(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
          if(gl.getError()!==gl.NO_ERROR || gl.isContextLost())throw Error("Capture failed");
          return data;
        };
        const programs=r.info.programs.length;
        const A=draw(false,false),depth=draw(true,false),B=draw(true,true),repeat=draw(false,false);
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
        window.framesAB={A:image(A),depth:image(depth),B:image(B)};
        resolve({depth:changed(A,depth),rays:changed(depth,B),repeat:changed(A,repeat),newPrograms:r.info.programs.length-programs});
      } catch(e){reject(e);}
      finally {walls.enhanced=true;gains.forEach((g,i)=>g.value=base[i]);render.call(r,s,c);}
    };
  });
}
