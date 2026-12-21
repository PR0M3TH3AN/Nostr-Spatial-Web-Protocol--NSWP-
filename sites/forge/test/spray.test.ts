import { Water } from "../src/water.js";
import { Wind } from "../src/wind.js";
import { expect, it } from "vitest";
import * as T from "three";
import { Landscape } from "../src/landscape.js";
import { Spray } from "../src/spray.js";
import { studio } from "../src/voxel/studio.js";

function setup() {
  const group = new T.Group();
  const clock = { value: 0 };
  const spray = new Spray(group,clock);
  const mesh = group.getObjectByName("forge-spray") as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>;
  return { mesh, spray, group, clock, g:mesh.geometry };
}
function chute(drop: number, radius = 1300) {
  const plan = new Landscape();
  plan.compile({ ...studio(), marks:[{
    kind:"river", natural:true, radius,
    points:[[0,-2000,4000+drop],[0,0,4000],[0,4000,4000]]
  }] }, [], () => true);
  return plan;
}

it("places accelerating droplets, splash and mist on a steep run and removes them on undo", () => {
  const {mesh,g,spray,group,clock} = setup();
  const plan = chute(3900);
  spray.rebuild(plan,()=>NaN);
  expect(mesh.visible).toBe(true);
  expect(mesh.material.uniforms.clockS).toBe(clock);
  expect(group.children).toHaveLength(1);
  const stamps = mesh.material.uniforms.stamps.value as T.DataTexture;
  expect(stamps).toBe(setup().mesh.material.uniforms.stamps.value);
  expect(stamps.generateMipmaps).toBe(true);
  const data = stamps.image.data as Uint8Array;
  for(let channel=0; channel<4; channel++){
    expect(data.some((a,i)=>i%4===channel && a>200)).toBe(true);
    expect(data[channel]).toBe(0);
  }
  expect(g.instanceCount).toBeGreaterThan(0);
  const origins = g.getAttribute("origin");
  const velocity = g.getAttribute("travel");
  const settings = g.getAttribute("settings");
  const active = Array.from({length:g.instanceCount},(_,i)=>i);
  expect(active.some(i=>velocity.getY(i)<-1 && velocity.getZ(i)>0)).toBe(true);
  expect(active.some(i=>settings.getZ(i)>0 && velocity.getY(i)>-.1)).toBe(true);
  expect(active.some(i=>settings.getZ(i)<0 && velocity.getY(i)>0)).toBe(true);
  const seeds = settings.array.slice();
  spray.rebuild(plan,()=>NaN);
  expect(settings.array).toEqual(seeds);
  expect(active.every(i=>g.boundingSphere!.containsPoint(new T.Vector3().fromBufferAttribute(origins,i)))).toBe(true);
  spray.rebuild(undefined,()=>NaN);
  expect(mesh.visible).toBe(false);
  expect(g.instanceCount).toBe(0);
});

it("adds impact splashes on a ledge, leaves gentle reaches calm and bounds work on wide channels", () => {
  const {mesh,g,spray} = setup();
  let probes = 0;
  const plan = chute(3900);
  const rock = (x:number,z:number) => {
    probes++;
    return z===-875 ? plan.level(x,z)+40 : NaN;
  };
  spray.rebuild(chute(100),rock);
  expect(probes).toBe(0);
  expect(mesh.visible).toBe(false);
  spray.rebuild(plan,rock);
  const active = Array.from({length:g.instanceCount},(_,i)=>i);
  const origin = g.getAttribute("origin");
  expect(active.some(i=>Math.abs(origin.getZ(i)+.875)<.14 && g.getAttribute("travel").getY(i)>-.1)).toBe(true);
  probes = 0;
  spray.rebuild(chute(3900,60000),rock);
  expect(probes).toBeLessThanOrEqual(512);
  expect(g.instanceCount).toBeLessThanOrEqual(320);
  expect(Array.from({length:g.instanceCount},(_,i)=>g.getAttribute("settings").getZ(i)).some(arc=>arc<0)).toBe(true);
});

it("follows decorative cascades over dry ledges with independent timing and shared probe limits",()=>{
  const {mesh,g,spray}=setup();
  const marks:import("../src/voxel/studio.js").Mark[]=[{
    kind:"river", radius:300, falls:{layer:true,rate:75}, points:[[0,-900,5800],[0,0,3000]],
  }];
  let probes=0;
  const ledge=()=>{ probes++;return 2965; };
  spray.rebuild(undefined,ledge,marks);
  expect(mesh.visible).toBe(true);
  const settings=g.getAttribute("settings");
  expect(Array.from({length:g.instanceCount},(_,i)=>settings.getZ(i)).some(h=>h<0)).toBe(true);
  const pace=settings.getX(0);
  marks[0].falls!.rate=150;
  spray.rebuild(undefined,ledge,marks);
  expect(settings.getX(0)).toBeCloseTo(2*pace);
  const plan=chute(3900,60000);
  probes=0;
  spray.rebuild(plan,ledge,Array(512).fill(marks[0]));
  expect(probes).toBeLessThanOrEqual(512);
  expect(g.instanceCount).toBeLessThanOrEqual(320);
  spray.rebuild(undefined,ledge,[]);
  expect(mesh.visible).toBe(false);
});

it("uses the speed of the excavated river for its spray",()=>{
  const {g,spray}=setup();
  const plan=chute(3900);
  spray.rebuild(plan,()=>NaN);
  const speed=g.getAttribute("settings").getX(0);
  plan.rivers[0].falls={rate:50};
  spray.rebuild(plan,()=>NaN);
  expect(g.getAttribute("settings").getX(0)).toBeCloseTo(speed*.5);
});

it("clips transparent billboard corners without cutting the active flame, mist or spray masks",()=>{
  const {mesh,g}=setup();
  const position=g.getAttribute("position");
  let area=0;
  for(let i=0;i<g.index!.count;i+=3){
    const [a,b,c]=[0,1,2].map(j=>new T.Vector2().fromBufferAttribute(position,g.index!.getX(i+j)));
    const cross=b.sub(a).cross(c.sub(a));
    expect(cross).toBeGreaterThan(0);
    area+=cross/2;
  }
  expect(area).toBeLessThan(.83);
  const stamps=mesh.material.uniforms.stamps.value as T.DataTexture;
  const data=stamps.image.data as Uint8Array;
  let clearance=1;
  for(let i=0;i<position.count;i++){
    const a=new T.Vector2().fromBufferAttribute(position,i);
    const tangent=new T.Vector2().fromBufferAttribute(position,(i+1)%position.count).sub(a).normalize();
    expect(tangent.cross(a.clone().negate())).toBeCloseTo(.5);
    for(let j=0;j<data.length;j++)if(data[j]){
      const x=(j>>2)%64, y=j>>8;
      clearance=Math.min(clearance,tangent.cross(new T.Vector2((x+.5)/64-.5,(y+.5)/64-.5).sub(a)));
    }
  }
  expect(clearance).toBeGreaterThan(0);
});

it("applies reversible water and spray pressure without rebuilding or retiming the falls",()=>{
  const group=new T.Group(), water=new Water(group,new Wind());
  water.rebuild(chute(3900),"Lagoon");
  water.spray.rebuild(chute(3900),()=>NaN);
  const layers=["forge-water","forge-spray"].map(name=>group.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.ShaderMaterial>);
  const geometries=layers.map(m=>m.geometry);
  const clock=layers[0].material.uniforms.clockS;
  for(const pressure of [0,.6,1,0]){
    water.pressure=pressure;
    layers.forEach((mesh,i)=>{
      expect(mesh.material.uniforms.pressure.value).toBe(pressure);
      expect(mesh.material.uniforms.clockS).toBe(clock);
      expect(mesh.geometry).toBe(geometries[i]);
      expect(mesh.visible).toBe(true);
    });
  }
});

it("rechecks impacts on unchanged water and invalidates cached sites when the grade changes",()=>{
  const {spray,mesh}=setup();
  const plan=chute(3900);
  spray.rebuild(plan,()=>NaN);
  let probes=0;
  spray.rebuild(plan,(_x,_z,y)=>{probes++;return y-100;});
  expect(probes).toBeGreaterThan(0);
  plan.compile({...studio(),marks:[{kind:"river",radius:1300,natural:true,
    points:[[0,-2000,4000],[0,0,4000],[0,4000,4000]]}]},[],()=>true);
  spray.rebuild(plan,()=>{throw Error("stale steep site");});
  expect(mesh.visible).toBe(false);
});
