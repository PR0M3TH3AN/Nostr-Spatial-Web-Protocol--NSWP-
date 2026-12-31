// Called from forge-x10-laptop.mjs --bench, using its local-only paired headset.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

export async function bench(page,out){
  const press=async id=>assert.ok(await page.evaluate(id=>window.__nswpTest.controls.run("fg-x10-bench-"+id),id),id);
  const state=()=>page.evaluate(()=>{
    const f=window.__forge.theForge(), m=f.blockout.terrainMaterial(false);
    return [!!f.standingTest,!!f.sceneFrame,f.terrainBatches.suffix,m.landFastEnabled,f.blockout.planting.opaqueCrowns,f.blockout.planting.instanceRanges,
      f.groundOffset, f.group.position.y, // The controller pair arrives asynchronously and the map streaming
      // group exists only while streaming. Every other child must be identical.
      f.kit.scene.children.filter(o=>o.name!=="nswp-held-pair"&&o.name!=="forge-staging").map(o=>o.uuid),
      m.customProgramCacheKey(), f.kit.scene.children.filter(o=>o.name.startsWith("forge-cost-")).length];
  });
  const ready=()=>page.waitForFunction(()=>!window.__forge.theForge().group.userData.x10Bench.running);
  const before=await state();
  for (const key of ["ground","engine","turn","sustain"]) {
    if (key==="turn") await press("order");
    await press(key);
    await page.waitForFunction(()=>window.__forge.theForge().group.userData.x10Bench.running);
    if(key==="turn") await page.evaluate(()=>{
      const start=performance.now();
      window.pan=setInterval(()=>{
        const halfAngle=Math.sin((performance.now()-start)/900)*.3;
        window.__xr.quaternion.set(0,Math.sin(halfAngle),0,Math.cos(halfAngle));
      },60);
    });
    if(key==="sustain"){
      await page.waitForFunction(()=>window.__forge.theForge().group.userData.x10Bench.runActive);
      await press("stop");
    }
    await ready();
    if(key==="turn")await page.evaluate(()=>{clearInterval(window.pan);window.__xr.quaternion.set(0,0,0,1);});
    const result=await page.evaluate(()=>{
      const b=window.__forge.theForge().group.userData.x10Bench;
      return {turns:b.turns,lines:b.lines};
    });
    console.log(key,result.lines);
    writeFileSync(resolve(out,key+".json"),JSON.stringify(result,null,2));
    assert.deepEqual(await state(),before,key+" restored");
    if(key==="sustain")continue;
    const names=result.turns.map(t=>t.name);
    assert.equal(names.length,6);
    assert.deepEqual(names,[...names].reverse());
    assert.ok(result.lines[0].includes("p99"));
    if(key==="ground"){
      const draws=x=>result.turns.find(t=>t.name===x).triangles;
      assert.ok(draws("absent")<draws("flat") && draws("absent")<draws("reference"));
    }
  }
}

// Draw the same view four times on a single XR frame. First and last
// are references, so animation or a late upload cannot hide a mismatch.
export async function compareShaders(page,out){
  await page.evaluate(()=>window.__forge.theForge().group.userData.x10Tour.host.begin());
  try{
    for(const spot of ["mountain","road","yard"]){
      await page.evaluate(async id=>{
        const t=window.__forge.theForge().group.userData.x10Tour;
        await t.host.move(t.spots.find(s=>s.id===id));
      },spot);
      await page.waitForFunction(()=>{
        const f=window.__forge.theForge();
        return !f.settling&&!f.roomView?.preparing&&f.blockout.coatings.shade.rooms.place.ready;
      });
      await page.waitForTimeout(3400);
      const result=await page.evaluate(()=>{
        const f=window.__forge.theForge(),r=f.renderer,gl=r.getContext(),{scene,drawnWith}=f.kit;
        const ground=f.blockout.terrainMaterial(false), trees=f.blockout.planting;
        const orig=r.render;
        return new Promise((resolve,reject)=>{
          r.render=function(s,c){
            if(s!==scene||c!==drawnWith.camera||!r.xr.enabled)return orig.call(r,s,c);
            r.render=orig;
            let crowns=0;
            trees.crowns.onDraw=()=>crowns++;
            try{
              const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
              const draw=(layers,opaque)=>{
                ground.landFast(layers);trees.opaqueCrowns=opaque;
                orig.call(r,s,c);
                const a=new Uint8Array(4*w*h);
                gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
                if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error("Capture failed");
                return a;
              };
              const reference=draw(false,false);
              const vs=a=>r.xr.getCamera().cameras.map(view=>{
                const [x,y,width,height]=view.viewport.toArray();
                let changes=0, peak=0;
                for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++){
                  const p=4*(w*j+i);
                  let delta=0;
                  for(let k=0;k<4;k++)delta=Math.max(delta,Math.abs(a[p+k]-reference[p+k]));
                  if(delta)changes++;
                  peak=Math.max(peak,delta);
                }
                return {changes,peak};
              });
              const layers=vs(draw(true,false)), direct=f.programOf(ground)?.includes("-layers-");
              const opaque=vs(draw(false,true)), repeated=vs(draw(false,false));
              resolve({layers,opaque,repeated,direct,crowns});
            }catch(e){reject(e);}
            finally{trees.crowns.onDraw=undefined;ground.landFast(false);trees.opaqueCrowns=false;}
          };
        });
      });
      console.log(spot,result);
      assert.equal(result.direct,true,"Terrain specialization must actually run");
      writeFileSync(resolve(out,spot+".json"),JSON.stringify(result));
      for(const pixels of [result.layers,result.opaque,result.repeated])assert.deepEqual(pixels.map(e=>e.changes),[0,0]);
    }
  }finally{await page.evaluate(()=>window.__forge.theForge().group.userData.x10Tour.host.restore());}
}
