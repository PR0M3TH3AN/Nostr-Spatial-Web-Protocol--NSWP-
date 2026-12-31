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
  for(const [name,x,z,yaw] of [["desk",4.4,6.55,-86],["brick",6.2,6.36,-75],["window",4.45,5.12,-145]]){
    await page.evaluate(([x,z,yaw])=>{
      const f=window.__forge.theForge(),rig=f.kit.drawnWith.camera.parent;
      rig.position.set(x,0,z);rig.rotation.set(0,yaw*Math.PI/180,0);
    },[x,z,yaw]);
    await page.waitForTimeout(2400);
    const result=await page.evaluate(capture);
    console.log(name,result);
    assert.equal(result.newPrograms,0);
    assert.deepEqual(result.repeat,[0,0]);
    assert.ok(result[name==="brick"?"depth":"rays"].every(n=>n>0));
    for(const look of ["A","B"]){
      const image=await page.evaluate(look=>window.framesAB[look],look);
      writeFileSync(resolve(out,name+"-"+look+".png"),Buffer.from(image,"base64"));
    }
  }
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
        window.framesAB={A:image(A),B:image(B)};
        resolve({depth:changed(A,depth),rays:changed(depth,B),repeat:changed(A,repeat),newPrograms:r.info.programs.length-programs});
      } catch(e){reject(e);}
      finally {walls.enhanced=true;gains.forEach((g,i)=>g.value=base[i]);render.call(r,s,c);}
    };
  });
}
