// Fixed viewpoints on the same local release. Leave the renderer and all
// draw calls alone during timing. Read both eyes only after the sample ends.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve} from "node:path";

export async function measure(page,out,profile,hardware,build,quality=null){
  const rows=[];
  const label=await page.evaluate(()=>{
    const row=window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(r=>r.id==="fg-x10-profile");
    return typeof row?.label==="function"?row.label():row?.label;
  });
  assert.ok(label?.includes(hardware.views[0].slice(2).join(" × ")),label);
  if(quality){
    assert.ok(label.includes("Engine · "+quality),label);
    if(quality!=="reference"){
      const scale=quality==="balanced"?.875:.75;
      const target=hardware.views[0].slice(2).map(n=>Math.round(n*scale)).join(" × ");
      assert.ok(label.includes(" · "+target+" · "), "The reduced pass did not run: "+label);
    }
  }
  console.log(label);
  await page.evaluate(()=>window.__forge.theForge().group.userData.x10Tour.host.begin());
  try{
    for(const spot of ["desk","control","flooded","road","mountain","yard"]){
      await page.evaluate(async id=>{
        const t=window.__forge.theForge().group.userData.x10Tour;
        await t.host.move(t.spots.find(s=>s.id===id));
      },spot);
      await page.waitForFunction(()=>{
        const f=window.__forge.theForge();
        return !f.settling&&!f.roomView?.preparing&&f.blockout.coatings.shade.rooms.place.ready;
      });
      await page.waitForTimeout(2700);
      const result=await page.evaluate(sample);
      const {frames,...data}=result;
      for(const [i,frame] of frames.entries())writeFileSync(resolve(out,spot+i+".png"),Buffer.from(frame,"base64"));
      console.log(spot,JSON.stringify(data));
      assert.ok(data.cpu>0&&data.draws>0&&data.fps>0);
      assert.ok(data.batch<=8*1024*1024);
      rows.push({spot,...data});
      writeFileSync(resolve(out,"results.json"),JSON.stringify({profile,quality,build,hardware,label,rows},null,2));
    }
    if(quality==="balanced"||quality==="lean")assert.ok(rows.some(r=>r.mask),"Trial must exercise the distant masks");
    else if(profile==="native" || profile==="full")assert.ok(rows.every(r=>!r.mask),"Full-size views must use exact slope rules");
    else assert.ok(rows.some(r=>r.mask),"Distant shader must be active");
  }finally{await page.evaluate(()=>window.__forge.theForge().group.userData.x10Tour.host.restore());}
}

async function sample(){
  const f=window.__forge.theForge(),r=f.renderer,gl=r.getContext(),scene=f.kit.scene;
  const host=f.group.userData.costs.page,times=[],gpu=[],cpu=[],draws=[],triangles=[];
  await new Promise(resolve=>{
    host.listen((now,d,t,ms)=>{
      times.push(now);cpu.push(ms);draws.push(d);triangles.push(t);
      const g=host.graphics();if(g!=null)gpu.push(g);
      if(times.length>=64&&now-times[0]>=4000){host.listen(undefined);resolve();}
    });
  });
  const avg=a=>a.length?+(a.reduce((s,x)=>s+x,0)/a.length).toFixed(2):null;
  const fps=+(1000*(times.length-1)/(times.at(-1)-times[0])).toFixed(2);
  const gaps=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b);
  const p95=+gaps[Math.ceil(gaps.length*.95)-1].toFixed(2);
  const frames=await new Promise((resolve,reject)=>{
    const old=scene.onAfterRender;
    scene.onAfterRender=function(...args){
      old.apply(this,args);if(args[2]!==r.xr.getCamera())return;
      scene.onAfterRender=old;
      try{
        resolve(r.xr.getCamera().cameras.map(c=>{
          const [x,y,w,h]=c.viewport.toArray(),canvas=document.createElement("canvas");
          canvas.width=w;canvas.height=h;
          const ctx=canvas.getContext("2d"),data=ctx.createImageData(w,h),pixels=new Uint8Array(w*h*4);
          gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error("Bad readback");
          for(let j=0;j<h;j++)data.data.set(pixels.subarray(4*w*j,4*w*(j+1)),4*w*(h-1-j));
          for(let j=3;j<data.data.length;j+=4)data.data[j]=255;
          ctx.putImageData(data,0,0);
          return canvas.toDataURL().split(",")[1];
        }));
      }catch(e){reject(e);}
    };
  });
  const mat=f.blockout.terrainMaterial(false),uniforms=r.properties.get(mat).uniforms;
  return {frames,fps,p95,cpu:avg(cpu),gpu:avg(gpu),samples:gpu.length,draws:avg(draws),triangles:avg(triangles),
    batch:f.terrainBatches.stats.bytes,mask:!!uniforms?.forgeDistant?.value,coats:uniforms?.coatOn?.value};
}
