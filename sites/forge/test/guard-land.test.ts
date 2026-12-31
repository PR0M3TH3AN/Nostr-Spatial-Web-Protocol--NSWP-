import { beforeAll, expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { clashes, safeGap } from "../same-plane.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { rooms } from "../src/bunker.js";
import { Crags } from "../src/crags.js";
import { Forge } from "../src/forge.js";
import { furnishedExample } from "../src/furniture-examples.js";
import { guardLand } from "../src/guard-land.js";
import { checked, pack, sculptBudget } from "../src/library.js";
import { faceCuts, roomFittings } from "../src/new-kinds.js";
import { previewLevel } from "../src/preview-levels.js";
import { resolveSky } from "../src/solar.js";
import { grow, Standing } from "../src/sown.js";
import { vanRim, vanRoad } from "../src/van-placement.js";
import { BasinCache } from "../src/voxel/basins.js";
import { chunkField, fieldReader, hillRange } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { recipeText, type Recipe } from "../src/voxel/recipe.js";
import { bounds } from "../src/zones.js";

let source: Recipe, world: Recipe, field: ReturnType<typeof fieldReader>;
beforeAll(async () => {
  const old = [faceCuts.open,roomFittings.open];
  try {
    faceCuts.open = roomFittings.open = true;
    source = await furnishedExample("bunker");
    const snapshot = recipeText(source);
    world = guardLand(source);
    expect(recipeText(source) === snapshot).toBe(true);
    field = fieldReader(world);
  } finally { [faceCuts.open,roomFittings.open] = old; }
});

it("keeps the furnished rooms, indoor lamps, poses, dusk and every block except the two shortened wings", async () => {
  const s = world.studio!, before = source.studio!;
  for (const [i,b] of before.blocks.entries()) {
    const wing = b.type === "wall" && b.z === 8000 && b.d === 5400;
    expect(s.blocks[i]).toEqual(wing ? {...b, d:1430} : b);
  }
  for (const k of ["zones","effects","signs","rules","entities","atmosphere","joints","sea"] as const)
    expect(s[k]).toEqual(before[k]);
  expect(s.lights.filter(l=>l.z<=8000)).toEqual(before.lights.filter(l=>l.z<=8000));
  expect(s.models!.map(a=>({...a,poses:a.poses.filter(p=>p.z<=8130)}))).toEqual(before.models);
  expect(s.decals!.slice(0,before.decals!.length)).toEqual(before.decals);
  expect(s.paint!.finishes).toEqual(before.paint!.finishes);
  const text = recipeText(world);
  expect(recipeText(guardLand(source)) === text).toBe(true);
  expect(recipeText(checked(JSON.parse(text))) === text).toBe(true);
  const size = async (s:string) => (await pack(new TextEncoder().encode(s))).length;
  console.info({format:world.format, blocks:s.blocks.length, strokes:world.edits.length, marks:s.marks!.length,
    before:await size(recipeText(source)), packed:await size(text), bytes:text.length, work:sculptBudget(world)});
});

it("retains the tour's cellar cut and every indoor light when the basement uses the yard slot", async () => {
  const old=[faceCuts.open,roomFittings.open];
  try {
    faceCuts.open=roomFittings.open=true;
    const tour=await previewLevel("bunker"), land=guardLand(tour);
    expect(land.studio!.lights).toEqual(tour.studio!.lights);
    expect(fieldReader(land)(-5500,-1500,-1400)).toBeGreaterThan(0);
  } finally { [faceCuts.open,roomFittings.open]=old; }
});

it("embeds the slate on the face and lintel in the actual slope", () => {
  const batch=new Crags(new Group()).prepare(world.studio!.marks!,undefined,field.top);
  const at=batch.geometry.attributes.position;
  const slabs=batch.pieces.filter(p=>p.stone.z<10000);
  expect(slabs.length).toBeGreaterThanOrEqual(5);
  for(const p of slabs) {
    const vertices=new Set(batch.full.slice(p.start,p.end));
    let buried=0;
    for(const i of vertices) {
      if(field(Math.round(at.getX(i)*1000),Math.round(at.getY(i)*1000),Math.round(at.getZ(i)*1000))<0) buried++;
    }
    expect(buried/vertices.size).toBeGreaterThan(.4);
    expect(buried/vertices.size).toBeLessThan(.95);
  }
  batch.geometry.dispose();
});

it("leaves air across all rooms, stairs, doorways, slit and both approaches, with stone above", () => {
  const misses: number[][] = [];
  function air(x:number,z:number,lo:number,hi:number) {
    const column = field.column(x,z);
    for (let y=lo; y<=hi; y+=100) if (column(y)<=0) {misses.push([x,y,z]);break;}
  }
  for (const [i] of rooms.entries()) {
    const {x,y,z,h,w,d,thickness:t} = world.studio!.blocks[i];
    for (let a=x+t; a<=x+w-t; a+=200) for (let b=z+t; b<=z+d-t; b+=200) {
      air(a,b,y+100,y+h-100);
      if (field.top(a,b)<y+h+400) misses.push([a,y+h+400,b]);
    }
  }
  for (let z=7500; z<=13500; z+=100) {
    for (let x=-600; x<=600; x+=100) air(x,z,50,2150);
    for (let x=4200; x<=5800; x+=100) air(x,z,1200,1700);
  }
  for (let x=15900; x<=22000; x+=100) for (let z=-14100; z<=-12900; z+=100) air(x,z,50,2150);
  expect(misses.slice(0,10)).toEqual([]);
  for (let x=-3500; x<=8500; x+=100) expect(field(x,4180,7860),String(x)).toBeLessThan(0);
  expect(Math.max(...[-25,-20,-15,-10,-5].map(x=>field.top(x*1000,-18000)))).toBeGreaterThan(16000);
  for (let i=0; i<72; i++) {
    const a=i*Math.PI/36;
    let ridge = 0;
    for(let r=16000; r<136000; r+=2000) ridge=Math.max(ridge,field.top(Math.round(Math.cos(a)*r),20000+Math.round(Math.sin(a)*r)));
    expect(ridge,"bearing "+i*5).toBeGreaterThan(6000);
  }
});

it("seats the road, leaves the van level and keeps the wood off concrete and bare rock", () => {
  const s=world.studio!, marks=s.marks!, standing=new Standing();
  const v={x:-3300,z:22100,yaw:0,y:-889};
  expect(vanRoad(v,field.top)?.fits).toBe(true);
  for (const [x,z] of vanRim(v)) expect(Math.abs(field.top(x,z)-v.y)).toBeLessThan(40);
  for (const b of s.blocks.slice(source.studio!.blocks.length)) {
    if (b.type==="wall" && b.z===8000 && b.y>0) {
      // Cast onto the wall above the apron, not set into the ground.
      expect(s.blocks.some(a=>a.z+a.d===b.z && a.y<b.y+b.h && a.y+a.h>b.y && a.x<b.x+b.w && a.x+a.w>b.x)).toBe(true);
    } else if (b.finish==="orange" || b.z===8000) {
      // The steel post, gutter and foot of each pour need support below.
      expect(s.blocks.some(a=>a!==b && a.y<b.y && a.y+a.h>=b.y && a.x<b.x+b.w && a.x+a.w>b.x && a.z<b.z+b.d && a.z+a.d>b.z)).toBe(true);
    } else expect(field.top(b.x+b.w/2,b.z+b.d/2)).toBeGreaterThan(b.y);
    if (b.type === "floor") expect(field.top(b.x+b.w/2,b.z+b.d/2)).toBeLessThan(b.y+b.h);
  }
  const plants = [...s.plants!];
  for(const [i,m] of marks.entries()) if (m.sow) grow(marks,i,160000,standing,()=>1,p=>plants.push(p));
  expect(plants.length).toBeGreaterThan(200);
  expect(plants.filter(({x,z}) => z>=8000 && z<=13500 && x>=-3800 && x<=8800 ||
    z>=13500 && z<=36000 && x>=-4500 && x<=2700 || x>=-4000 && x<=9000 && z>=6800 && z<8000)).toEqual([]);
  console.info({plantCandidates:plants.length});
});

function visitor() {
  const s=world.studio!, b=new Blockout(new Scene(), new Group(), groundMaterial());
  b.halfExtent=world.boundsMm[3];
  b.soil=b.terrain=field.top;
  b.apply(s);
  const solid=s.zones!.filter(z=>z.kind==="boundary").map(bounds);
  // Static world, with both moving doors open as in the bunker route test.
  const f=Object.assign(Object.create(Forge.prototype) as Forge,{
    recipe:()=>world,view:{active:false},blockout:b,readers:new WeakMap(),readerBeds:new BasinCache(),tops:new WeakMap(),
    lastHead:new Vector3(0,1.65,0),groundOffset:0,published:true,built:true,
    fx:{platform:(_x:number,_z:number,_from:number,floor:number|null)=>floor,clear:()=>true},
    volumes:{clear:(x:number,y:number,z:number,h:number)=>!solid.some(inside=>inside(x,y,z,h,.25))},
    displays:{clear:()=>true},
  });
  return f;
}

it("admits eight people on the road at the actual soil and body heights", () => {
  const f = visitor();
  const arrival = f.checkEntrance();
  expect(arrival.message).toBe("8/8 clear");
  for (const {x,y,z} of arrival.spots) {
    const feet = f.footing(world,x/1000,z/1000,y/1000+.5);
    expect(feet).toBeCloseTo(y/1000,2);
    f.groundOffset=y/1000;
    f.lastHead.set(x/1000,1.65,z/1000);
    expect(f.canStand(x/1000,z/1000)).toBe(true);
  }
});

it("keeps the evening hour and lights the foot of the steps", () => {
  const s = world.studio!;
  expect(s.atmosphere?.minutes).toBe(1080);
  expect(resolveSky(s).fillPower).toBeGreaterThan(2*resolveSky(source.studio!).fillPower);
  expect(s.lights.some(l=>l.z>13000 && Math.hypot(l.x,l.z-17000,l.y+890)<l.range)).toBe(true);
});

it("has a person-sized flight with worn treads and clear gravel beyond the foot", () => {
  const s=world.studio!;
  const steps=s.blocks.filter(b=>b.type==="floor" && b.z>13390 && b.w>1000);
  expect(steps.length).toBeGreaterThan(4);
  for (const b of steps) {
    expect(b.w).toBeLessThanOrEqual(1550);
    expect(b.z+b.d).toBeLessThan(18000);
  }
  expect(s.decals!.filter(d=>d.z>13390).length).toBeGreaterThan(1);
  expect(s.paint?.regions?.[0].layers?.some(l=>l.material==="leaves")).toBe(true);
  for (const sign of [-1,1]) {
    expect(s.blocks.filter(b=>b.type==="floor" && b.z>13390 && Math.sign(b.x)===sign && b.w===158).length).toBeGreaterThan(4);
  }
});

it("walks up from arrival and around the shoulder to the east door in both directions", () => {
  const f=visitor();
  const path=[[0,20],[0,7],[0,15.8],[6.5,17.2],[14,16.5],[21,9],[23,-8],[23,-13.5],[16,-13.5]];
  f.groundOffset=f.footing(world,0,20,1)!;
  f.lastHead.set(0,1.65,20);
  for(const [x,z] of [...path,...path.reverse()]) {
    const a=f.lastHead.x, c=f.lastHead.z, count=Math.ceil(Math.hypot(x-a,z-c)/.15);
    for(let i=1;i<=count;i++){
      const u=a+(x-a)*i/count,v=c+(z-c)*i/count;
      if(!f.canStand(u,v)) throw Error("Blocked at "+[u,f.groundOffset,v].join());
      const y=f.footing(world,u,v,f.groundOffset+1.2,f.groundOffset+.501);
      if(y===null || Math.abs(y-f.groundOffset)>.5) throw Error("Step at "+[u,v,f.groundOffset,y].join());
      f.groundOffset=y;
      f.lastHead.set(u,1.65,v);
    }
  }
  console.info({rocks:f.blockout.water.crags.triangles});
});

it("counts full resolution ground in the original 64 m square, including the new heights", () => {
  let triangles=0, chunks=0;
  for(let cx=-4;cx<4;cx++)for(let cz=-4;cz<4;cz++){
    const [,high]=hillRange(world,cx*8,cz*8,8);
    for(let cy=-1;cy<=Math.floor(high/8000);cy++){
      const mesh=meshChunk(chunkField(world,{cx,cy,cz}),250);
      if(mesh.indices.length) { triangles+=mesh.indices.length/3; chunks++; }
    }
  }
  expect(triangles).toBeGreaterThan(0);
  console.info({triangles,chunks});
});

it("leaves no overlapping visible faces on the new pours", async () => {
  const { roomThings } = await import("../same-plane-scenes.js");
  const {things,hidden}=await roomThings(world);
  expect(clashes(things,{gap:safeGap(20),hidden,least:25}).slice(0,4)).toEqual([]);
});
