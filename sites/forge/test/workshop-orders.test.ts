import {expect,it} from "vitest";
import {writeFileSync} from "node:fs";
import {orders,order} from "../../../trials/forge-ai-orders.mjs";
import {orderDrawing} from "../../../trials/forge-ai-sites.mjs";
import {made} from "./workshop-page.js";
import {checked} from "../src/library.js";
import {fieldReader} from "../src/voxel/field.js";
import {Landscape,waterHeight} from "../src/landscape.js";

function site(key:string){
  const recipe=checked(orderDrawing(key));
  const t=made(recipe),field=fieldReader(recipe);
  t.page.ground=(x,z)=>field.top(Math.round(x*1000),Math.round(z*1000))/1000;
  if(key==="hut"){
    const land=new Landscape();
    land.compile(recipe.studio!,[],()=>true);
    t.page.water=(x,z)=>waterHeight(land,x*1000,z*1000)/1000;
  }
  t.page.rehearsing=()=>true;
  t.page.kept=()=>false;
  return t;
}
for(const [key,sentence] of Object.entries(orders))it(sentence,async()=>{
  const t=site(key);
  await t.w.rehearse();
  const before=t.state();
  const result=await order(sentence,t.run);
  const dir=process.env.FORGE_AI_PICTURES;
  if(dir)writeFileSync(dir+"/"+key+".json",JSON.stringify({...result,bytes:JSON.stringify(t.state()).length}));
  expect(result.kept).toBe(false);
  expect(result.before.images).toHaveLength(4);
  expect(result.after.images).toHaveLength(4);
  expect(result.after.issues).toEqual([]);
  expect(result.before.images.map(i=>[i.eye,i.aim])).toEqual(result.after.images.map(i=>[i.eye,i.aim]));
  expect(result.after.images.some((i,n)=>i.png!==result.before.images[n].png)).toBe(true);
  if(((await t.run("world")).store as string[]).includes("store:stove"))
    expect(result.missing).toEqual(key==="chapel"?["chapel bell"]:[]);
  expect(result.after.lighting).toBe("unmeasured");
  const rooms=t.state().blocks.filter(b=>b.type==="room");
  expect(rooms).toHaveLength(1);
  const b=rooms[0];
  if(key==="chapel")expect(b.y).toBeGreaterThan(t.page.ground(0,0)*1000);
  if(key==="cabin")expect(b.y).toBe(before.blocks[0].y+before.blocks[0].h);
  if(key==="skylight"&&b.roof)expect(b.cuts?.[0]).toMatchObject({on:"ceiling",depth:-180});
  if(key==="hut"){
    expect(result.budget.fits).toBeNull();
    expect(t.page.water!(-5,0)).toBeGreaterThan(4);
    expect(b.x).toBeGreaterThan(-3400);
    expect(t.state().marks).toEqual(before.marks);
  }
  if(key==="friendly")expect(b).toMatchObject({x:before.blocks[0].x,y:before.blocks[0].y,trim:true});
  t.undo();
  expect(t.state()).toEqual(before);
});

it("asks which room without touching either, then follows the person's position",async()=>{
  const raw=orderDrawing("friendly");
  raw.studio.blocks.push({...raw.studio.blocks[0],x:-9200,z:1500});
  const t=made(checked(raw));
  t.page.rehearsing=()=>true;
  t.page.kept=()=>false;
  await t.w.rehearse();
  const before=t.state();
  await expect(order(orders.friendly,t.run)).rejects.toThrow("Which room?");
  expect(t.state()).toEqual(before);
  t.page.standing=()=>({x:-6,y:4.08,z:4});
  const result=await order(orders.friendly,t.run);
  expect(result.after.issues).toEqual([]);
  expect(t.state().blocks[0]).toEqual(before.blocks[0]);
  expect(t.state().blocks[1].trim).toBe(true);
  t.undo();
  expect(t.state()).toEqual(before);
});

it("keeps the survey in rehearsal and discards a partial survey if the drawing changes",async()=>{
  const t=site("chapel");
  expect((await t.run("survey")).ok).toBe(false);
  await t.w.rehearse();
  expect((await t.run("survey")).points).toHaveLength(81);
  t.page.breathe=async()=>t.adam(s=>{s.fill=23;});
  expect(await t.run("survey")).toMatchObject({ok:false,error:expect.stringContaining("changed")});
});
