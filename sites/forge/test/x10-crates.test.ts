import "../place-switches.js";
import {expect,it,vi} from "vitest";
import * as T from "three";
import {guardScene} from "../bake-place-scene.js";
import {Dynamics,ready} from "../src/dynamics.js";
import R from "@dimforge/rapier3d-compat";
import {installSurfaces} from "../src/rigid-surfaces.js";
import {Mechanics,PhysicsRoom} from "../src/mechanics.js";
import {Landscape} from "../src/landscape.js";
import {Workshop} from "../src/fx.js";
import {make,loop,facing} from "../src/furniture-stock.js";
import {putModel} from "../src/studio-assets.js";
import {PlacedModels} from "../src/studio-instances.js";
import {PaintHit} from "../src/fire-support.js";
import {Stickers} from "../src/decals.js";
import type {WorldKit} from "../../shared/world.js";

it("runs the Guard drawing with all its solid models and crate bodies under the rigid triangle budget",async()=>{
  await ready;
  const {b,studio,model,models}=await guardScene();
  const fx=new Workshop(model,b,new Stickers(model),{context:{state:"suspended"}} as unknown as WorldKit["audio"],models);
  fx.apply(false);
  let drawn=0;
  const u=new T.Vector3(),v=new T.Vector3();
  const add=(a:T.Vector3,b:T.Vector3,c:T.Vector3)=>{if(u.subVectors(b,a).cross(v.subVectors(c,a)).lengthSq()>1e-16)drawn++;};
  b.sketches.facets(add);
  models.facets(add,true);
  expect(drawn).toBeGreaterThan(32768);
  const crates=fx.list.flatMap((s,id)=>s.kind==="Crate"?[{id,h:s.h}]:[]);
  expect(crates).toHaveLength(8);
  const plan=new Landscape(1280);
  plan.refreshChannels(studio);
  b.water.usePlan(plan);
  const sim=new Dynamics(fx,b);
  const room=new PhysicsRoom({jukeboxChannel:()=>undefined} as unknown as WorldKit,"guard",crates.length,sim,fx);
  const eye=new T.Vector3(4.4,1.6,6.55);
  const tick=(n:number)=>{for(let i=0;i<n;i++)room.tick(1/60,eye,()=>false,false);};
  try{
    expect(sim.capture()).toHaveLength(crates.length);
    // Drop all eight on the corridor floor in pairs. The vault itself is flooded.
    const drop=crates.map((s,i)=>[0,600+900*(i%2),-3000-3000*Math.floor(i/2),0,0,0,1000,0,0,0]);
    sim.restore(drop,1);
    tick(8);
    sim.capture().forEach((p,i)=>expect(p[1]).toBeLessThan(drop[i][1]-50));
    tick(110);
    const stacked=sim.capture();
    stacked.forEach((p,i)=>expect(Math.abs(p[1]-crates[i].h/2-(i%2?crates[i-1].h:0))).toBeLessThan(10));
    crates.forEach(({id},i)=>room.shot(id,new T.Vector3(i%2?2:-2,0,0)));
    tick(6);
    sim.capture().forEach((p,i)=>expect((p[0]-stacked[i][0])*(i%2?1:-1)).toBeGreaterThan(40));
    expect(sim.contactTriangles).toBeLessThan(24000);
  }finally{room.dispose();}
});

// Check the actual scaled part in place, before a neighboring cabinet or
// the ground can hide an error in one of its feet.
it("keeps every simplified Guard part within a centimeter of the drawn surface",async()=>{
  await ready;
  const {models,b}=await guardScene(),world=new R.World({x:0,y:-9.81,z:0});
  const fixed=models.fixedParts.bind(models),make=world.createCollider.bind(world);
  const m=new T.Matrix4(),v=new T.Vector3();
  let last:R.Collider|undefined,worst=0,boxes=0,cylinders=0,hulls=0;
  vi.spyOn(world,"createCollider").mockImplementation((desc,body)=>last=make(desc,body));
  vi.spyOn(models,"fixedParts").mockImplementation(install=>fixed((matrix,part)=>{
    const before=last;
    install(matrix,part);
    if(!last||last===before)return; // stayed in the shared triangle mesh
    m.multiplyMatrices(matrix,part.matrix);
    const pos=part.geometry.attributes.position;
    let corner=Infinity;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(m);
      // Distance to the solid tests sinking. A hollow projection at a
      // hull vertex can report the center when the two coincide.
      const q=last.projectPoint(v,true)!.point;
      worst=Math.max(worst,Math.hypot(v.x-q.x,v.y-q.y,v.z-q.z));
      if(last.shapeType()===R.ShapeType.Cuboid){
        const c=last.halfExtents();
        v.sub(last.translation()).applyQuaternion(new T.Quaternion().copy(last.rotation()).invert());
        corner=Math.min(corner,Math.hypot(c.x-Math.abs(v.x),c.y-Math.abs(v.y),c.z-Math.abs(v.z)));
      }
    }
    if(last.shapeType()===R.ShapeType.Cuboid){boxes++;worst=Math.max(worst,corner);}
    else if(last.shapeType()===R.ShapeType.Cylinder){cylinders++;worst=Math.max(worst,last.radius()*(1-Math.cos(Math.PI/24)));}
    else {
      hulls++;
      // Every corner of a fitted hull must also be a drawn point.
      const verts=last.vertices(),point=new T.Vector3();
      for(let i=0;i<verts.length;i+=3){
        point.fromArray(verts,i).applyQuaternion(last.rotation()).add(last.translation());
        let nearest=Infinity;
        for(let j=0;j<pos.count;j++)nearest=Math.min(nearest,point.distanceTo(v.fromBufferAttribute(pos,j).applyMatrix4(m)));
        worst=Math.max(worst,nearest);
      }
    }
  }));
  try{
    const triangles=installSurfaces(world,b,models,[]);
    console.log({triangles,boxes,cylinders,hulls,worst});
    expect(Math.min(boxes,cylinders,hulls)).toBeGreaterThan(0);
    expect(worst).toBeLessThan(.01);
  }finally{world.free();}
});

it("leaves open tubes and concave handles passable and a shot can still miss a clipped corner",async()=>{
  await ready;
  const stock=make(s=>{
    s.box("Case","Steel",6,0,200,0,400,400,400);
    s.box("Ring","Steel",0,600,200,0,400,400,80).edits=[loop(12,6,90)];
    s.box("Tube","Steel",0,-600,200,0,400,400,300).edits=[facing(12,[[-500,500],[500,500]])];
  });
  const models=new PlacedModels(new T.Group()),world=new R.World({x:0,y:0,z:0});
  models.apply(putModel(undefined,stock,{x:0,y:0,z:0,yaw:0,scale:100,solid:1}),()=>0);
  try{
    installSurfaces(world,{} as never,models,[]);
    world.step();
    const dir=new T.Vector3(0,0,-1);
    const contact=(x:number,y:number)=>world.castRay(new R.Ray({x,y,z:1},dir),2,true);
    for(const x of [-.6,.6]){
      expect(contact(x,.2)).toBeNull();
    }
    expect(contact(.6,.38)).not.toBeNull();
    expect(world.castRay(new R.Ray({x:-1,y:.2,z:0},{x:1,y:0,z:0}),.4,true)).not.toBeNull();
    expect(contact(.199,.399)).not.toBeNull();
    const shot=(y:number)=>new PaintHit().aim([],new Map(),new T.Vector3(.199,y,1),dir,null,models);
    expect(shot(.399)).toBeNull();
    expect(shot(.38)?.z).toBeCloseTo(.195,4);
  }finally{world.free();}
});

it("enters Play through Mechanics and can grab and push a crate where the maker put it",async()=>{
  await ready;
  const {b,model,models,studio}=await guardScene();
  const fx=new Workshop(model,b,new Stickers(model),{context:{state:"suspended"}} as unknown as WorldKit["audio"],models);
  fx.apply(false);
  const plan=new Landscape(1280);
  plan.refreshChannels(studio);
  b.water.usePlan(plan);
  const say=vi.fn(),kit={controls:{say},jukeboxChannel:()=>undefined} as unknown as WorldKit;
  const play=new Mechanics(kit,fx,b),eye=new T.Vector3(4.4,1.6,6.55);
  const tick=()=>play.tick(1/60,eye,"guard",()=>false,false);
  try{
    tick();
    await vi.waitFor(()=>expect(play.running||say.mock.calls.length>0).toBe(true),{timeout:5000});
    expect(say).not.toHaveBeenCalled();
    const id=fx.list.findIndex(s=>s.kind==="Crate"&&s.y===1000);
    play.toggle(id);
    expect(play.held).toBe(id);
    play.drop();
    const crate=fx.fixtures.get(id)!,x=crate.position.x;
    play.impact(id,new T.Vector3(1,0,0));
    for(let i=0;i<5;i++)tick();
    expect(crate.position.x-x).toBeGreaterThan(.05);
  }finally{play.endPlay();}
});
