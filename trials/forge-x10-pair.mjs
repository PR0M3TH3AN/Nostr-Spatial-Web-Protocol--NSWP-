// node trials/forge-x10-laptop.mjs <joined> <out> --pace 72 --pair windows
// Use masks in place of windows for the three outdoor poses. Each pair
// shares one loaded scene. Check pixels separately with forge-same-picture.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {resolve} from "node:path";

export function paired(rows){
  assert.deepEqual(rows.map(r=>r.on),[false,true,true,false]);
  assert.ok(rows.every(r=>r.samples>0),"Missing GPU measurements");
  return Object.fromEntries(["gpu","cpu","draws","triangles"].map(key=>{
    const values=rows.map(r=>r[key]);
    assert.ok(values.every(n=>Number.isFinite(n)&&n>0),"Invalid "+key);
    const [a,b,c,d]=values;
    return [key,{before:(a+d)/2,after:(b+c)/2,deltas:[b-a,c-d],
      repeatSpread:Math.max(Math.abs(a-d),Math.abs(b-c)),reversed:(b-a)*(c-d)<0}];
  }));
}

export async function pair(page,out,profile,hardware,build,kind){
  assert.ok(kind==="windows"||kind==="masks","Expected windows or masks");
  const results=[];
  await page.evaluate(()=>window.__forge.theForge().group.userData.x10Tour.host.begin());
  try{
    for(const spot of kind==="windows"?["desk"]:["road","mountain","yard"]){
      await page.evaluate(async id=>{
        const tour=window.__forge.theForge().group.userData.x10Tour;
        await tour.host.move(tour.spots.find(s=>s.id===id));
      },spot);
      await page.waitForFunction(()=>{
        const f=window.__forge.theForge();
        return !f.settling&&!f.roomView.preparing&&f.blockout.coatings.shade.rooms.place.ready;
      });
      await page.waitForTimeout(2700);
      const rows=[];
      for(const on of [false,true,true,false])rows.push(await page.evaluate(sample,{on,kind}));
      const metrics=paired(rows);
      console.log(spot);
      const display=n=>+n.toFixed(3);
      console.table(Object.entries(metrics).map(([metric,m])=>({metric,before:display(m.before),after:display(m.after),
        deltas:m.deltas.map(display),repeatSpread:display(m.repeatSpread),reversed:m.reversed})));
      results.push({spot,rows,metrics});
      writeFileSync(resolve(out,"paired.json"),JSON.stringify({build,profile,hardware,kind,results},null,2));
    }
  }finally{
    await page.evaluate(kind=>{
      const f=window.__forge.theForge();
      if(kind==="windows")f.roomView.outerTerrain=true;
      else f.blockout.terrainMaterial(false).landMasks(true);
      f.group.userData.x10Tour.host.restore();
    },kind);
  }
}

async function sample({on,kind}){
  const f=window.__forge.theForge(),host=f.group.userData.costs.page;
  if(kind==="windows"){
    if(typeof f.roomView.outerTerrain!=="boolean")throw Error("Missing enclosure test");
    f.roomView.outerTerrain=on;
  }else{
    const m=f.blockout.terrainMaterial(false);
    m.landMasks(on);
    if(m.customProgramCacheKey().includes("-vector")!==on)throw Error("Missing terrain variant");
  }
  const gpu=[],cpu=[],draws=[],triangles=[];
  let n=0;
  await new Promise(resolve=>host.listen((_,d,t,ms)=>{
    const g=host.graphics();
    if(++n<=32)return; // Drain asynchronous samples and warm the selected program.
    if(g!=null)gpu.push(g);
    cpu.push(ms);draws.push(d);triangles.push(t);
    if(gpu.length>=12||n===192){host.listen(undefined);resolve();}
  }));
  function median(a){
    a.sort((a,b)=>a-b);
    const i=a.length>>1;
    return a.length%2?a[i]:(a[i-1]+a[i])/2;
  }
  return {on,samples:gpu.length,gpu:median(gpu),cpu:median(cpu),draws:median(draws),triangles:median(triangles)};
}
