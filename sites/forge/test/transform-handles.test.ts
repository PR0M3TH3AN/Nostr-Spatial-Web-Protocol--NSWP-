import {expect,it} from "vitest";
import * as T from "three";
import {TransformHandles,type Subject,type Operation} from "../src/transform-handles.js";
import {resizeCopy,transformBlock,transformPlant,selection,transformEffect,effectAxes} from "../src/transform-selection.js";
import type {Forge} from "../src/forge.js";
import {Handles} from "../src/handles.js";
import {layout,studio,type Studio,type Plant} from "../src/voxel/studio.js";
import type {Site} from "../src/fx-data.js";

type Look={eye?:T.Vector3;basis?:number;xr?:boolean;axes?:string;step?:number};
function harness({eye=new T.Vector3(1.6,2.4,4.2),basis,xr=false,axes="xyzrs",step=50}:Look={}){
  const h=new TransformHandles(),parent=new T.Group(),camera=new T.PerspectiveCamera(60,1.6,.01,100);
  if(xr){parent.scale.setScalar(.04);parent.rotation.y=.5;parent.position.set(1,.4,-.3);}
  const center=new T.Vector3(.3,.2,-.4);
  camera.position.copy(parent.localToWorld(eye.clone().add(center)));
  if(Math.abs(eye.x)+Math.abs(eye.z)<.01*eye.length())camera.up.set(0,0,-1);
  camera.lookAt(parent.localToWorld(center.clone()));camera.updateMatrixWorld();
  const changes:[Operation,number][]=[],preview:[Operation,number][]=[];
  const s:Subject={parent,center,extent:new T.Vector3(2,1,3),axes,step,angle:15,yaw:0,basis,
    commit:(op,v)=>changes.push([op,v]),preview:(op,v)=>preview.push([op,v])};
  h.show(s,camera,xr);
  const span=h.root.children[0].scale.x;
  const axis=(op:"x"|"y"|"z")=>{const v=new T.Vector3();v[op]=1;return v.applyAxisAngle(new T.Vector3(0,1,0),basis??0);};
  /** A place `far` arrow lengths along a direction from the middle, in the parent's own metres. */
  const at=(dir:T.Vector3,far:number)=>center.clone().addScaledVector(dir,far*span);
  const ray=(p:T.Vector3)=>new T.Ray(camera.position.clone(),parent.localToWorld(p.clone()).sub(camera.position).normalize());
  const screen=(p:T.Vector3)=>{const v=parent.localToWorld(p.clone()).project(camera);return new T.Vector2(v.x*800,v.y*500);};
  const round=(degrees:number)=>new T.Vector3(Math.cos(degrees*Math.PI/180),0,-Math.sin(degrees*Math.PI/180));
  const mesh=h.root.children[0] as T.Mesh,colors=mesh.geometry.attributes.color,places=mesh.geometry.attributes.position;
  /** The corners of one grip as drawn, in the parent's metres, with how plainly each is drawn. */
  const drawn=()=>Array.from({length:places.count},(_,i)=>({p:new T.Vector3().fromBufferAttribute(places,i).multiplyScalar(span).add(center),color:new T.Color(colors.getX(i),colors.getY(i),colors.getZ(i)).getHex(),clear:colors.getW(i)}));
  return {h,changes,preview,ray,at,axis,round,screen,drawn,camera,s,span};
}
const tones={x:0xff6258,y:0x69eda5,z:0x56acff,turn:0xc69aff,size:0xffcc65};
for(const xr of [false,true]){
  const id=xr?-2:13;
  it("keeps one grip mesh and commits one snapped edit on release "+(xr?"in a rotated miniature":"on desktop"),()=>{
    const {h,ray,at,axis,changes,preview,span,s,camera}=harness({xr});
    expect(h.root.children.filter(c=>c.visible)).toHaveLength(1);
    expect(h.point(ray(s.center),id,true)).toBe(false);
    expect(h.point(ray(at(axis("x"),.82)),id,true)).toBe(true);
    h.show(s,camera,xr);
    h.move(ray(at(axis("x"),1)),id);h.move(ray(at(axis("x"),.82+.314/span)),id);
    h.end(2);
    expect(changes).toEqual([]);
    expect(preview.at(-1)).toEqual(["x",300]);
    h.end(id);h.end(id);
    expect(changes).toEqual([["x",300]]);
    expect(h.root.children.filter(c=>c.visible)).toHaveLength(1);
    for(const op of ["y","z"] as const){
      expect(h.point(ray(at(axis(op),.8)),id,true)).toBe(true);
      h.move(ray(at(axis(op),1.6)),id);h.end(id);
    }
    expect(changes.map(c=>c[0])).toEqual(["x","y","z"]);
    for(const [,v] of changes.slice(1))expect(Math.abs(v-800*span)).toBeLessThanOrEqual(25);
  });
  it("rotates, scales and cancels without committing a stale drag "+id,()=>{
    const {h,ray,at,axis,round,drawn,changes,camera,s}=harness({xr});
    h.point(ray(at(round(0),1.22)),id,true);h.move(ray(at(round(-50),1.22)),id);h.move(ray(at(round(-90),1.22)),id);h.end(id);
    const cube=drawn().filter(v=>v.color===tones.size).reduce((n,v,_,all)=>n.addScaledVector(v.p,1/all.length),new T.Vector3());
    const out=cube.clone().sub(s.center);
    expect(h.point(ray(cube),id,true)).toBe(true);
    h.move(ray(cube.clone().addScaledVector(out,.5/.84)),id);h.end(id);
    expect(changes).toEqual([["turn",-90],["size",1.5]]);
    h.point(ray(at(axis("y"),.8)),id,true);h.move(ray(at(axis("y"),1.6)),id);
    h.show(undefined,camera,xr);h.end(id);
    expect(h.visible).toBe(false);
    expect(changes).toHaveLength(2);
  });
}
it("suppresses unsupported controls, including Z for a size-only stamp",()=>{
  const {h,ray,at,axis,round,drawn}=harness({axes:"s"});
  for(const p of [at(round(30),1.22),at(axis("x"),.8),at(axis("y"),.8),at(axis("z"),.8)])expect(h.point(ray(p),0)).toBe(false);
  const cube=drawn().filter(v=>v.color===tones.size).reduce((n,v,_,all)=>n.addScaledVector(v.p,1/all.length),new T.Vector3());
  expect(h.point(ray(cube),0)).toBe(true);
});
it("points every arrow along its true axis, keeps what was taken under the pointer and lays the ring flat, from 200 views",()=>{
  let seed=7;
  const roll=()=>(seed=seed*16807%2147483647)/2147483647;
  let hidden=0,taken=0,widest=0,off=0;
  for(let n=0;n<200;n++){
    const up=2*roll()-1,turn=roll()*2*Math.PI,flat=Math.sqrt(1-up*up),far=2+roll()*30;
    const v=harness({eye:new T.Vector3(flat*Math.cos(turn),up,flat*Math.sin(turn)).multiplyScalar(far),basis:[0,Math.PI/4,-1.1][n%3],step:1,xr:n%2===1});
    const drawn=v.drawn();
    for(const op of ["x","y","z"] as const){
      const own=drawn.filter(d=>d.color===tones[op]),dir=v.axis(op);
      const looks=dir.angleTo(v.camera.position.clone().sub(v.s.parent.localToWorld(v.s.center.clone())).applyQuaternion(v.s.parent.quaternion.clone().invert()));
      if(own[0].clear<.5){hidden++;expect(Math.sin(looks)).toBeLessThan(.27);expect(v.h.point(v.ray(v.at(dir,.8)),1)&&v.h.hovering===op).toBe(false);continue;}
      // The arrow's tip and its middle, as drawn, against the axis itself on the screen.
      const long=Math.max(...own.map(d=>d.p.clone().sub(v.s.center).dot(dir))),tip=own.find(d=>Math.abs(d.p.clone().sub(v.s.center).dot(dir)-long)<1e-5*long)!;
      const a=v.screen(tip.p).sub(v.screen(v.s.center)),b=v.screen(v.at(dir,long/v.span)).sub(v.screen(v.s.center));
      widest=Math.max(widest,Math.abs(a.angleTo(b)));
      const from=v.at(dir,.7);
      if(!v.h.point(v.ray(from),1)||v.h.hovering!==op)continue;
      v.h.point(v.ray(from),1,true);
      const to=v.at(dir,1.9);
      v.h.move(v.ray(to),1);
      const moved=v.preview.at(-1)![1]/1000;
      off=Math.max(off,v.screen(from.clone().addScaledVector(dir,moved)).distanceTo(v.screen(to)));
      v.h.end(1,true);
      taken++;
    }
    const ring=drawn.filter(d=>d.color===tones.turn);
    expect(Math.max(...ring.map(d=>Math.abs(d.p.y-v.s.center.y)))/v.span).toBeLessThan(.032);
    if(Math.abs(up)<.9)expect(Math.min(...ring.map(d=>d.clear))).toBeLessThan(.31);
  }
  expect(widest*180/Math.PI).toBeLessThan(1);
  expect(off).toBeLessThan(2);
  expect(hidden).toBeGreaterThan(5);
  expect(taken).toBeGreaterThan(400);
});
it("turns the same way round from above, from below and seen from the side",()=>{
  for(const eye of [new T.Vector3(.01,9,0),new T.Vector3(2,-6,3),new T.Vector3(0,.2,9)]){
    const {h,ray,at,round,changes}=harness({eye,axes:"r"});
    // The near side of the ring, where it is taken.
    const start=Math.atan2(-eye.z,eye.x)*180/Math.PI;
    expect(h.point(ray(at(round(start),1.22)),1,true)).toBe(true);
    for(const d of [10,20,30])h.move(ray(at(round(start+d),1.22)),1);
    h.end(1);
    expect(changes).toEqual([["turn",30]]);
  }
});
it("preserves a plant's specimen key and refuses collisions",()=>{
  const p:Plant={kind:"oak",x:300,z:0,form:{}},plants=[p,{...p,x:800}];
  transformPlant(plants,p,"x",100);
  transformPlant(plants,p,"y",120);
  transformPlant(plants,p,"turn",-15);
  transformPlant(plants,p,"size",1.25);
  expect(p).toMatchObject({origin:[300,0],x:400,lift:120,scale:125,turn:345});
  transformPlant(plants,p,"x",-100);expect(p.origin).toBeUndefined();
  expect(()=>transformPlant(plants,p,"x",500)).toThrow(/already/);
});
it("rotates and scales the route of a free cable, leaving anchored endpoints attached",()=>{
  const cable={kind:"Cable",end:[100,10,0],second:[100,0,100]} as Site;
  transformEffect(cable,"turn",90);transformEffect(cable,"size",2);
  expect(cable.end).toEqual([0,20,-200]);expect(cable.second).toEqual([200,0,-200]);
  expect(effectAxes({...cable,pinA:1} as Site)).toBe("");
});
it("edits through a fresh layout and ignores stale selections after history changes",()=>{
  const state={...studio(),lights:[{x:150,y:1000,z:0,aboveSoil:800,range:500}]} as Studio;
  const b={state,tool:"select",pick:{index:0},selectedLight:state.lights[0],interval:10,soil:()=>200};
  const updates:Studio[]=[];
  const subject=selection({blockout:b,ready:true,change:async(n:Studio)=>{updates.push(n);}} as unknown as Forge)!;
  expect(subject.center.y).toBe(1);
  subject.commit("y",50);
  expect(updates[0].lights[0]).toMatchObject({y:1050,aboveSoil:850});
  expect(state.lights[0].y).toBe(1000);
  b.state=updates[0];subject.commit("size",2);
  expect(updates).toHaveLength(1);
});

it("keeps room seams joined during world-axis motion and yaw",()=>{
  const s=studio(),room={type:"room",x:0,y:400,z:0,w:5000,d:4500,h:3000,thickness:200,finish:"gray"} as const;
  s.blocks=[room,{...room,x:5000}];s.joints=[[0,1]];
  transformBlock(s,1,"turn",30);transformBlock(s,0,"x",300);transformBlock(s,1,"y",500);
  const [a,b]=layout(s).blocks;
  expect([a.x,b.x,a.y,b.y]).toEqual([300,5300,900,900]);
  expect(a.frame?.angle).toBe(33000);expect(a.frame).toEqual(b.frame);
});
it("scales the actual path points, grades and width",async()=>{
  const {rail,trace}=await import("../src/voxel/sketch.js");
  const s=studio();
  s.blocks=[trace("path",[[0,0],[3000,0],[6000,2000]],1000,3000,200,"gray",1200)];
  const line=rail(s.blocks[0]).length;
  s.blocks[0].sketch!.grades=Array.from({length:line},(_,i)=>i*10);
  transformBlock(s,0,"size",1.5);
  const {points,width,grades}=s.blocks[0].sketch!;
  expect([points[1][0]-points[0][0],width]).toEqual([4500,1800]);
  // A longer path has more cross sections. The heights go along with the size, at the same share of the way.
  expect(grades).toHaveLength(rail(s.blocks[0]).length);
  expect([grades![0],grades!.at(-1)]).toEqual([0,(line-1)*15]);
  expect(layout(s).blocks[0].sketch!.grades).toEqual(grades);
});
it("routes constrained edits to the selected record without altering unrelated copies",()=>{
  const move=(tool:string,state:Partial<Studio>,b:object,f:object,op:Operation,value:number)=>{
    let result:Studio|undefined;
    const target=selection({ready:true,blockout:{state:{...studio(),...state},tool,interval:10,...b},
      change:async (next:Studio)=>{result=next;},...f} as unknown as Forge)!;
    target.commit(op,value);
    return result!;
  };
  expect(move("spawn",{}, {},{},"turn",-45).entities![0].yaw).toBe(315);
  const zones=[{id:"portal",x:0,y:0,z:0,w:1000,d:2000,h:2500,yaw:0}] as Studio["zones"];
  expect(move("zone",{zones},{zoneSelection:"portal"},{},"size",2).zones![0]).toMatchObject({w:2000,d:4000,h:5000});
  const signs=[{id:"button",width:100,yaw:270,x:0,y:0,z:0}] as Studio["signs"];
  expect(move("sign",{signs},{},{displays:{selected:"button"}},"turn",120).signs![0].yaw).toBe(30);
  const road={kind:"road",points:[[0,0,0],[1000,0,0]],radius:500};
  const marks=[road] as Studio["marks"];
  expect(move("land",{marks},{layer:"road",selectedRoad:road},{},"turn",90).marks![0].points).toEqual([[1000,1000,0],[1000,0,0]]);
  const piece={box:new T.Box3(new T.Vector3(),new T.Vector3(1,1,1))};
  const river={marks:[{falls:{edits:[{id:3,scale:125}]}}]} as unknown as Studio;
  expect(move("land",river,{rockMode:true,pickedRock:{mark:0,id:3,x:100,z:200},water:{crags:{find:()=>piece}}},{},"z",-50)
    .marks![0].falls!.edits).toEqual([{id:3,x:100,z:150,scale:125}]);
  const pose={x:10,y:0,z:0,yaw:0,scale:100};
  const models=[{hash:"first",poses:[pose]},{hash:"second",poses:[{...pose}]}] as Studio["models"];
  const result=move("effect",{models},{},{fx:{selected:-1,propSelection:()=>1}},"y",250);
  expect(result.models!.map(m=>m.poses[0].liftMm)).toEqual([undefined,250]);
});
it("keeps surface paint on the right copy and at the original standoff during a scale",()=>{
  const s={models:[{hash:"v",poses:[{scale:100}]}],effects:[0,1].map(copy=>({
    kind:"Paint",studioFace:{hash:"v",copy,part:1},x:20,y:80,z:-50,w:100,path:[[10,0,0]]
  }))} as Studio;
  resizeCopy(s,0,0,1.5);
  expect(s.models![0].poses[0].scale).toBe(150);
  expect(s.effects![0]).toMatchObject({x:30,y:105,z:-75,w:150,path:[[15,0,0]]});
  expect(s.effects![1]).toMatchObject({x:20,y:80,z:-50,w:100,path:[[10,0,0]]});
});
it("normalizes old zero turns without allowing a shared tree to carry a nonzero pose",()=>{
  const at=(turn:number)=>layout({...studio(),plants:[{kind:"oak",x:2000,z:0,turn}]});
  expect(at(0)).toEqual(layout({...studio(),plants:[{kind:"oak",x:2000,z:0}]}));
  expect(()=>at(30)).toThrow(/Select one plant/);
});
it("knows the chosen room's own dots, which the ring crosses, without lighting any",()=>{
  const dots=new Handles(),room={x:-8000,y:0,z:-6000,w:16000,h:4000,d:12000,type:"room",thickness:200} as Studio["blocks"][number];
  const down=(x:number,z:number)=>new T.Ray(new T.Vector3(x,40,z),new T.Vector3(0,-1,0));
  dots.show(room,.02);
  expect(dots.meets(down(8,0))).toBe(true);
  expect(dots.meets(down(0,6))).toBe(true);
  expect(dots.meets(down(4,3))).toBe(false);
  const h=harness().h;
  h.leave();
  expect(h.hovering).toBeUndefined();
});
