import {readFileSync} from "node:fs";
import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {made} from "./workshop-page.js";
import {LocalReflection} from "../src/local-reflection.js";
import {VanLine} from "../src/van-line.js";
import {clearVans,vanRoad} from "../src/van-placement.js";

vi.hoisted(()=>{
  vi.stubGlobal("__readSurveyVan",true);
  vi.stubGlobal("__surveyVan",true);
});

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

function localPacks() {
  vi.stubGlobal("location",new URL("http://127.0.0.1/"));
  vi.stubGlobal("document",{baseURI:"http://127.0.0.1/"});
  const files=vi.fn((url:URL)=>{
    if(!url.pathname.startsWith("/survey-van/"))throw Error("unexpected path");
    return new Response(new Uint8Array(readFileSync(new URL(".."+url.pathname,import.meta.url))));
  });
  vi.stubGlobal("fetch",files);
  return files;
}

it("the 320 mm limit is the same at placement and playback",async()=>{
  const t=made();
  const heights=(_:number,z:number)=>1161+Math.round(z*160/1330);
  t.page.ground=(x,z)=>heights(x*1000,z*1000)/1000;
  const placed=await t.run("van",{id:"edge",do:"place",x:0,z:0,yaw:0});
  expect(vanRoad({x:0,z:0,yaw:0},heights)?.fits).toBe(true);
  expect(placed,JSON.stringify(placed)).toMatchObject({ok:true});
});

it.each([-222,222])("at %i mm/m cross slope the cab must not reach an allowed eye position",async grade=>{
  const t=made();
  t.page.ground=x=>Math.round(grade*x)/1000;
  const placed=await t.run("van",{id:"side",do:"place",x:0,z:0,yaw:0});

  expect(placed.ok).toBe(true);
  const files=localPacks();
  const line=new VanLine(new T.Group(),new LocalReflection(),vi.fn(),(x,z)=>1000*t.page.ground(x/1000,z/1000));
  const vans=t.state().vans!;
  try{
    await vi.waitFor(()=>{line.update(vans,new T.Vector3(-3,1.5,0));expect(line.copies[0].level).toBe("near");},{timeout:5000});
    expect(files).toHaveBeenCalledTimes(2);
    const q=new T.Vector3();
    const mesh=line.copies[0].glass!;
    mesh.updateWorldMatrix(true,false);
    const p=mesh.geometry.getAttribute("position");
    let tested=0;
    for(let i=0;i<p.count;i++){
      q.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      const ground=t.page.ground(q.x,q.z),head=q.y-ground;
      if(head<1.3||head>1.9||Math.abs(q.z)>2.35)continue;
      tested++;
      expect(clearVans(vans,q.x,ground,q.z,head)).toBe(false);
    }
    expect(tested).toBeGreaterThan(0);
  }finally{line.dispose();}
});

// Cut the loaded body triangles through the middle, well behind both mirrors.
function section(mesh:T.Mesh) {
  mesh.updateWorldMatrix(true,false);
  const p=mesh.geometry.getAttribute("position"), index=mesh.geometry.index!;
  const lines:T.Vector2[][]=[];
  for(let i=0;i<index.count;i+=3){
    const v=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,index.getX(i+j)).applyMatrix4(mesh.matrixWorld));
    const pts:T.Vector2[]=[];
    for(let j=0;j<3;j++){
      const a=v[j],b=v[(j+1)%3];
      if((a.z>0)===(b.z>0))continue;
      const q=a.clone().lerp(b,a.z/(a.z-b.z));
      pts.push(new T.Vector2(q.x,q.y));
    }
    if(pts.length===2)lines.push(pts);
  }
  return lines;
}
it.each([0,200])("neighbors on opposite %i mm/m banks must not cross through each other",async slope=>{
  const t=made();
  const ground=(x:number)=>Math.round(slope*Math.abs(x))/1000;
  t.page.ground=ground;
  expect((await t.run("van",{id:"west",do:"place",x:-1.15,z:0,yaw:0})).ok).toBe(true);
  const second=await t.run("van",{id:"east",do:"place",x:1.15,z:0,yaw:0});
  if(slope&&!second.ok&&/space|close|flat|slope/i.test(String(second.error)))return;
  expect(second.ok).toBe(true);
  const files=localPacks();
  const line=new VanLine(new T.Group(),new LocalReflection(),vi.fn(),x=>1000*ground(x/1000));
  try{
    await vi.waitFor(()=>{
      line.update(t.state().vans,new T.Vector3(0,1.6,4));
      expect(line.copies.map(c=>c.level)).toEqual(["near","near"]);
    },{timeout:5000});
    expect(files).toHaveBeenCalledTimes(2);
    const [west,east]=line.copies.map(c=>section(c.body!));
    expect(west.length).toBeGreaterThan(5);
    const crossings:T.Vector2[]=[];
    for(const [a,b] of west)for(const [c,d] of east){
      const w=b.clone().sub(a),e=d.clone().sub(c),offset=c.clone().sub(a);
      const det=w.cross(e);
      if(Math.abs(det)<1e-10)continue;
      const u=offset.cross(e)/det,v=offset.cross(w)/det;
      if(u>0&&u<1&&v>0&&v<1)crossings.push(a.clone().addScaledVector(w,u));
    }
    const gap=Math.min(...east.flat().map(p=>p.x))-Math.max(...west.flat().map(p=>p.x));
    expect(crossings,JSON.stringify({gap,sample:crossings.slice(0,3)})).toHaveLength(0);
  }finally{line.dispose();}
});

it.each([319,320,320.01,321])("checks %f mm of relief on both sides of the meter conversion",async relief=>{
  const t=made();
  const heights=(_:number,z:number)=>1001+(z>0?relief:0);
  t.page.ground=(x,z)=>heights(x,z)/1000;
  const pose={x:0,z:0,yaw:0};
  const placed=await t.run("van",{id:"boundary",do:"place",...pose});
  expect(vanRoad(pose,heights)?.fits).toBe(relief<=320);
  expect(placed.ok).toBe(relief<=320);
});

it.each([0,200])("allows parallel vans at the plan width on a uniform %i mm/m bank",async slope=>{
  const t=made();
  t.page.ground=x=>Math.round(slope*x)/1000;
  for(const x of [-1.1,1.1]){
    expect(await t.run("van",{id:x<0?"left":"right",do:"place",x,z:0,yaw:0})).toMatchObject({ok:true});
  }
});

it.each(["move","turn"])("refuses a %s that tips the roof into another van without taking Undo",async action=>{
  const t=made();
  t.page.ground=(_,z)=>Math.round(100*Math.abs(z))/1000;
  const place=(id:string,z:number,yaw:number)=>t.run("van",{id,do:"place",x:0,z,yaw});
  expect(await place("south",-2.43,0)).toMatchObject({ok:true});
  expect(await place("north",action==="turn"?2.43:5.5,action==="turn"?90:0)).toMatchObject({ok:true});
  const before=t.state().vans;
  for(const preview of [true,false]){
    const change=action==="move"?{x:0,z:2.43}:{yaw:0};
    const answer=await t.run("van",{id:preview?"preview":"change",do:action,number:2,try:preview,...change});
    expect(answer).toMatchObject({ok:false,error:"Leave more space between vans."});
    expect(t.state().vans).toEqual(before);
  }
  t.undo();
  expect(t.state().vans).toHaveLength(1);
  t.redo();
  expect(t.state().vans).toEqual(before);
});

it("refits the same pose once for each ground installation",()=>{
  const line=new VanLine(new T.Group(),new LocalReflection(),vi.fn(),()=>0);
  const vans=[{x:0,y:0,z:0,yaw:0}];
  const tick=()=>line.update(vans,new T.Vector3(0,100,0));
  try{
    tick();
    const c=line.copies[0];
    expect(c.chassis.rotation.z).toBe(0);
    const slope=vi.fn((x:number)=>Math.round(x*.2));
    line.setGround(slope);
    tick();tick();
    expect(c.chassis.rotation.z).toBeCloseTo(Math.atan(.2),6);
    expect(slope).toHaveBeenCalledTimes(4);
    line.setGround(()=>NaN);
    tick();
    expect(c.chassis.rotation.z).toBe(0);
  }finally{line.dispose();}
});
