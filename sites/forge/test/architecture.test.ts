import { restyle } from "../src/kits.js";
import { placeOpening } from "../src/voxel/openings.js";
import { bay, clipCorner } from "../src/voxel/face-edit.js";
import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { collections, profiles, encodeKit, decodeKit } from "../src/catalog.js";
import { pull } from "../src/handles.js";
import { architecture, extendRoom, MAX_PARTS, outside, toggleConnection, validateClearance } from "../src/voxel/architecture.js";
import { freeWall, rotate, toPlan } from "../src/voxel/frame.js";
import { links, removeBrush, resize, sockets } from "../src/voxel/joints.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import { faces, footprint, layout, roofHeight, studio, type Block, type Studio } from "../src/voxel/studio.js";

const room = (x = 0,z = 0): Block => footprint("room",[x,4,z],[x+6,4,z+5],500,3000,200,"gray");
function model(blocks: Block[], joints?: Studio["joints"]) {
  const b = new Blockout(new Scene(),new Group(),groundMaterial());
  b.apply(layout({ ...studio(), blocks, joints }));
  return b;
}

it("a wall pull preserves its fixed end, snap, thickness and room bounds", () => {
  const b = room();
  expect(pull(b,"-X",1500)).toMatchObject({x:1500,w:4500,thickness:200});
  expect(pull(b,"+Z",60000).d).toBe(32000);
  expect(pull(b,"up",-5000).h).toBe(2500);
  expect(pull(b,"-Z",5000)).toMatchObject({z:2000,d:3000});
  expect(pull({...b,type:"floor"},"up",1000)).toMatchObject({ y:5050,h:3000 });
});

it("the ray drag previews locally, cancels cleanly, and a click alone has no undo entry", () => {
  const b = model([room()]);
  b.tool = "select";
  b.pick = { index:0, light:false };
  b.highlight();
  const ray = (x:number) => b.aim(new Vector3(x,15,2.5),new Vector3(0,-1,0),null,false)!;
  expect(b.begin(ray(6))).toBe(true);
  b.move(ray(7.11));
  expect(b.state.blocks[0].w).toBe(6000);
  expect(b.clear(5.9,4.05,2.5,1.6)).toBe(false);
  b.cancel();
  expect(b.drawing).toBe(false);
  b.begin(ray(6));
  expect(b.finishDrag()).toBe(b.state);
  b.begin(ray(6));
  b.move(ray(7.11));
  expect(b.finishDrag().blocks[0].w).toBe(7000);
});

it("one passage follows an off-centre shared wall and stays open for both directions", async () => {
  const s = studio();
  s.blocks.push(room(),room(6,1));
  toggleConnection(s,0,"+X");
  expect(s.joints).toEqual([[0,1]]);
  expect(sockets(s.blocks,s.joints)).toEqual([{"+X":3000},{"-X":3000}]);
  for (const amount of [1500,-2500]) {
    resize(s,0,pull(s.blocks[0],"+X",amount));
    const b = model(s.blocks,s.joints);
    const x = s.blocks[0].w/1000;
    expect(s.blocks[1].x + s.blocks[1].w).toBe(12000);
    for (const d of [-1,1]) for (let j=-20;j<=20;j++) {
      expect(b.clear(x + j*d/20,4.05,3,1.7)).toBe(true);
    }
    expect(b.clear(x,4.05,1.7,1.7)).toBe(false);
  }
  const saved = normalize({ seed:1, studio:s });
  expect(await stateRoot(JSON.parse(JSON.stringify(saved)))).toBe(await stateRoot(saved));
  toggleConnection(s,1,"-X");
  expect(layout(s).joints).toBeUndefined();
  expect(model(s.blocks).clear(5,4.05,3,1.7)).toBe(false);
});

it("rejects stale, overlapping or obstructed passages and remaps removal", () => {
  const s = studio();
  s.blocks.push(room(-8),room(),room(6));
  toggleConnection(s,1,"+X");
  expect(() => links(s.blocks,[[1,2],[2,1]])).toThrow();
  expect(() => links(s.blocks,[[0,1]])).toThrow();
  expect(() => links(s.blocks,[[1,4]])).toThrow();
  expect(() => resize(structuredClone(s),1,pull(s.blocks[1],"+X",3500))).toThrow();
  removeBrush(s,0);
  expect(s.joints).toEqual([[0,1]]);
  s.blocks.push(footprint("wall",[6,4,0],[6,4,5],500,3000,200,"orange"));
  expect(() => validateClearance(s)).toThrow();
  removeBrush(s,1);
  expect(layout(s).joints).toBeUndefined();
});

it("supports all four stair directions, clear lintels and two-way traversal", () => {
  for (const door of faces) {
    const block: Block = { ...room(),door, y:6000, steps:2000, base:2000, windows:true, roof:true, trim:true };
    const b = model([block]);
    for (const sign of [1,-1]) {
      let y = sign > 0 ? 6 : 4;
      for (let i=0; i<=100; i++) {
        const {x,z} = outside(block,sign > 0 ? -600+i*50 : 4400-i*50);
        y = b.floor(x,z,y+0.501,4)!;
        expect(b.clear(x,y,z,1.7)).toBe(true);
      }
      expect(y).toBeCloseTo(sign > 0 ? 4 : 6);
    }
  }
});

it("the same intents stay bounded and leave a usable opening with every architectural kit", async () => {
  for (const kit of collections) {
    expect((await decodeKit(await encodeKit(kit))).profile).toBe(kit.profile);
    const p: Block = { ...room(),roof:true,trim:true,windows:true,profile:kit.profile };
    const b = model([p]);
    expect(b.clear(3,4.05,4.95,1.7)).toBe(true);
    expect(b.clear(3,4.05,0.05,1.7)).toBe(false);
    expect(b.clear(3,4.05,2,3)).toBe(false);
    const hit = () => b.aim(new Vector3(3,15,2), new Vector3(0,-1,0),null,true);
    expect(hit()).toBeNull();
    b.cutaway(true);
    expect(hit()?.y).toBeCloseTo(4.05);
    expect(b.clear(3,4.05,2,3)).toBe(false);
    expect(b.roofs.peak.count).toBe(roofHeight(p)>180 ? 1 : 0);
    const parts = architecture({...p,steps:3000});
    expect(parts.length).toBeLessThanOrEqual(MAX_PARTS);
    expect(parts.every(piece => piece.w > 0 && piece.h > 0 && piece.d > 0)).toBe(true);
  }
  for (const bad of [{profile:"remote"}, {steps:3001}, {steps:-1}, {base:Infinity}, {windows:1},
    {roof:true,y:21000}, {type:"floor",profile:profiles[0]}])
    expect(() => layout({...studio(),blocks:[{...room(),...bad}]})).toThrow();
});

it("uses the stroke as the axis of a free wall and picks its actual shape", async () => {
  const wall = freeWall([0,4,0],[3.1,4,2.2],3000,200,"gray");
  const start = toPlan(wall.frame, wall.x, wall.z+100);
  const end = toPlan(wall.frame, wall.x+wall.w, wall.z+100);
  expect(Math.hypot(start.x,start.z)).toBeLessThan(1.5);
  expect(Math.hypot(end.x-3100,end.z-2200)).toBeLessThan(1.5);
  const s = { ...studio(), blocks:[wall] };
  const saved = normalize({seed:1, studio:s});
  const restored = normalize(JSON.parse(JSON.stringify(saved)));
  expect(await stateRoot(restored)).toBe(await stateRoot(saved));
  const b = model(restored.studio!.blocks);
  const hit = (z:number) => b.aim(new Vector3(1.55,10,z),new Vector3(0,-1,0),null,false);
  expect(hit(1.1)?.y).toBeCloseTo(7);
  expect(hit(0.1)).toBeNull();
  expect(b.clear(1.55,4,1.1,1.7)).toBe(false);
  expect(b.clear(1.55,4,0.1,1.7)).toBe(true);
  expect(() => layout({...s,blocks:[{...wall,frame:{angle:36000,x:0,z:0}}]})).toThrow();
  expect(() => layout({...s,blocks:[{...room(26),frame:{angle:4500,x:29000,z:2500}}]})).toThrow();
});

it("rotates an entire connected building, keeps a clear shared door and can return to its original hash", async () => {
  const s = { ...studio(), blocks:[room(),room(6)] };
  toggleConnection(s,0,"+X");
  const root = () => stateRoot(normalize({seed:1,studio:s}));
  const original = await root();
  rotate(s,0,3713);
  const b = model(s.blocks,s.joints);
  const frame = s.blocks[0].frame;
  for (let x=5000; x<=7000; x+=50) {
    const p = toPlan(frame,x,2500);
    expect(b.clear(p.x/1000,4.05,p.z/1000,1.7)).toBe(true);
    expect(b.floor(p.x/1000,p.z/1000,4.1,4)).toBeCloseTo(4.05);
  }
  const jamb = toPlan(frame,6000,900);
  expect(b.clear(jamb.x/1000,4.05,jamb.z/1000,1.7)).toBe(false);
  const center = toPlan(frame,6000,2500);
  s.blocks.push(freeWall([center.x/1000-1,4,center.z/1000],[center.x/1000+1,4,center.z/1000],3000,200,"gray"));
  expect(() => validateClearance(s)).toThrow();
  s.blocks.pop();
  rotate(s,1,0);
  expect(await root()).toBe(original);
});

it("can extend a freely placed rotated edge after switching back to snap", () => {
  const s = { ...studio(),blocks:[footprint("room",[0.12,4.123,0],[6.123,4.123,5],1,3000,200,"gray")] };
  rotate(s,0,2947);
  const b = model(s.blocks);
  b.tool = "room";
  const point = (x:number,z:number) => {
    const p = toPlan(s.blocks[0].frame,x,z);
    return new Vector3(p.x/1000,4.123,p.z/1000);
  };
  const ray = point(6050,220);
  ray.y = 12;
  b.begin(b.aim(ray,new Vector3(0,-1,0),null,false)!);
  b.move(point(11020,5130));
  const next = b.finishDrag();
  expect(next.blocks[1]).toMatchObject({x:6123,y:4173,w:4877,frame:s.blocks[0].frame});
  toggleConnection(next,0,"+X");
  expect(next.joints).toEqual([[0,1]]);
});

it("slides a connected rotated building as one selection with no drift on tap or cancel", () => {
  const s = { ...studio(), blocks:[room(), room(6)] };
  toggleConnection(s,0,"+X");
  rotate(s,0,2313);
  const b = model(s.blocks,s.joints);
  b.tool = "select";
  b.free = true;
  b.pick = {index:0,light:false};
  b.highlight();
  const p = toPlan(s.blocks[0].frame,1300,1800);
  const ray = (dx=0,dz=0) => b.aim(new Vector3(p.x/1000+dx,15,p.z/1000+dz),new Vector3(0,-1,0),null,false)!;
  expect(b.begin(ray())).toBe(true);
  b.move(ray(0.001,0.002));
  expect(b.finishDrag()).toBe(b.state);
  b.begin(ray());
  b.move(ray(0.376,-0.811));
  b.cancel();
  expect(b.state).toEqual(layout(s));
  b.begin(ray());
  b.move(ray(0.376,-0.811));
  const next = b.finishDrag();
  expect(next.joints).toEqual([[0,1]]);
  for (let i=0;i<2;i++) {
    const before = s.blocks[i], after = next.blocks[i];
    expect(after.x-before.x).toBe(376);
    expect(after.z-before.z).toBe(-811);
    expect(after.frame).toEqual({angle:2313,x:3376,z:1689});
  }
  const moved = model(next.blocks,next.joints);
  const door = toPlan(next.blocks[0].frame,6376,1689);
  expect(moved.clear(door.x/1000,4.05,door.z/1000,1.7)).toBe(true);
});

it("indexes clearance across signed cell edges and drops stale rooms after a layout change",()=>{
  const blocks=Array.from({length:12},(_,i)=>room(-22+12*(i%4),-16+16*Math.floor(i/4)));
  blocks[1].frame={angle:4500,x:blocks[1].x,z:blocks[1].z};
  const b=model(blocks),singles=blocks.map(block=>model([block]));
  for(const x of [-16.25,-15.9,-8,0,16,20.1])for(const z of [-16.1,-13,-12,-.1,0,5,16.1,18]){
    expect(b.clear(x,4.05,z,1.7)).toBe(singles.every(one=>one.clear(x,4.05,z,1.7)));
  }
  expect(b.clear(-15.9,4.05,-13,1.7)).toBe(false);
  b.apply(layout({...studio(),blocks:blocks.slice(1)}));
  expect(b.clear(-15.9,4.05,-13,1.7)).toBe(true);
});


it("restyles connected rooms in one edit without moving openings, custom roofs or unrelated rooms",()=>{
  const s=studio();
  s.blocks=[room(), room(6), room(20)];
  for (const b of s.blocks) Object.assign(b,{windows:true,trim:true,profile:"timber",roof:true,roofStyle:"hip",roofPitch:30});
  toggleConnection(s,0,"+X");
  const parts=()=>s.blocks.map(b=>architecture(b).filter(p=>!p.detail));
  const original=parts();
  restyle(s,0,"tower",true);
  expect(s.blocks.map(b=>b.profile)).toEqual(["tower","tower","timber"]);
  expect(parts()).toEqual(original);
  const r=normalize({seed:7,studio:s});
  expect(r.format).toBe(10);
  expect(r.studio?.blocks[0]).toMatchObject({roofStyle:"hip",roofPitch:30,openingProfile:"timber"});
  expect(roofHeight(r.studio!.blocks[0])).toBe(1680);
  const cut=clipCorner(s.blocks[2],0,500);
  expect(layout({...studio(),blocks:[cut]}).blocks[0]).toMatchObject({roofStyle:"hip",roofPitch:30});
});

it("batches roof forms, masks them for cutaway and validates authoring limits",()=>{
  const roof:Block={...room(),roof:true,roofStyle:"hip",roofPitch:30};
  const m=model([roof,{...roof,x:9000,roofStyle:"shed"}]);
  expect(m.roofs.meshes.map(m=>m.count)).toEqual([2,0,1,1]);
  m.cutaway(true);
  expect(m.roofs.meshes.every(m=>!m.visible)).toBe(true);
  m.cutaway(false);
  expect(m.roofs.meshes.filter(m=>m.visible).length).toBe(3);
  for(const extra of [{roofPitch:61},{roofStyle:"bogus"},{roof:undefined},{roofPitch:0.5}])
    expect(()=>layout({...studio(),blocks:[{...roof,...extra} as Block]})).toThrow();
});

it("keeps multiple fitted cuts, collision and the entrance when swapping kits or clipping a corner",()=>{
  const p=room();
  placeOpening(p,"+Z",false);
  placeOpening(p,"+Z",false);
  placeOpening(p,"+X",true);
  const s={...studio(),blocks:[p]};
  for(const profile of profiles){
    restyle(s,0,profile,false);
    const saved=normalize({seed:1,studio:s});
    expect(normalize(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(saved.studio!.blocks[0].openings).toEqual(p.openings);
    const b=model(saved.studio!.blocks);
    expect(b.clear(5.9,4.05,2.5,1.7)).toBe(true);
    expect(b.clear(3,4.05,4.95,1.7)).toBe(true);
    expect(b.clear(1.15,4.05,4.95,1.7)).toBe(false);
  }
  const clipped=clipCorner(p,0,500);
  expect(model([clipped]).clear(5.9,4.05,2.5,1.7)).toBe(true);
  p.openings![0].offset=0;
  expect(()=>layout(s)).toThrow(/too close to the entrance/);
});

it("projects and insets a brush face without losing its neighbouring entrance or fitted windows",()=>{
  for(const depth of [-1200,1200]){
    const p=room();
    placeOpening(p,"-Z",false);
    placeOpening(p,"+X",true);
    const extended=bay(p,0,3000,depth);
    const b=model([extended]);
    expect(extended.sketch!.points).toHaveLength(8);
    expect(extended.openings?.map(c=>c.wall)).toEqual([2,5]);
    expect(b.clear(5.9,4.05,2.5,1.7)).toBe(true);
    expect(b.clear(3,4.05,4.95,1.7)).toBe(true);
    expect(b.clear(3,4.05,0.1-depth/1000,1.7)).toBe(false);
  }
});

it("extends a brush into a linked, independently editable wing with a traversable seam",()=>{
  const s:Studio={...studio(),blocks:[room()]};
  s.blocks[0].profile="timber";
  extendRoom(s,0,"+X",4000);
  expect(s.blocks[1].profile).toBe("timber");
  expect(s.joints).toEqual([[0,1]]);
  expect(model(s.blocks,s.joints).clear(6,4.05,2.5,1.7)).toBe(true);
  expect(()=>extendRoom(s,0,"+X",4000)).toThrow();
  expect(s.blocks).toHaveLength(2);
});
