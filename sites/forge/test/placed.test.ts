import {it,expect,vi} from "vitest";
import {Group,MeshBasicMaterial,PointLight,Scene,Vector3} from "three";
import {layout,studio,type Block} from "../src/voxel/studio.js";
import {compileDetails,type Placement} from "../src/voxel/placed.js";
import {normalize,recipeText,stateRoot} from "../src/voxel/recipe.js";
import {checked} from "../src/library.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {pointedPiece,setPlaced} from "../src/room-pieces.js";
import {Blockout} from "../src/blockout.js";
import {PlacedLayer} from "../src/placed-layer.js";
import {rectangle} from "../src/face-pen.js";

const lamp:Placement={kind:"lamp",on:"-Z",u:1000,y:1800};
const pipe:Placement={kind:"pipe",on:"-Z",u:3000,y:1700,length:5600};
const room=(more:Partial<Block>={}):Block=>({type:"room",x:0,y:0,z:0,w:6000,d:5000,h:3000,thickness:200,finish:"gray",...more});
const state=(...blocks:Block[])=>layout({...studio(),blocks});

it("round trips placed pieces alone in format 33 and reverses to the original hash",async()=>{
  const a=normalize({seed:1,studio:state(room())});
  expect(()=>setPlaced(room(),[lamp])).toThrow();
  const b=applyEdit(a,difference(a.studio!,state(room({placed:[lamp,{...pipe,y:2400}]}))));
  expect(b.format).toBe(33);
  const saved=checked(JSON.parse(recipeText(b)));
  expect(saved.studio!.lights).toHaveLength(0);
  expect(saved.studio!.blocks[0].placed).toEqual([lamp,{...pipe,y:2400}]);
  expect(await stateRoot(saved)).toBe(await stateRoot(b));
  const undo=applyEdit(saved,difference(saved.studio!,a.studio!));
  expect(recipeText(undo)).toBe(recipeText(a));
  expect(await stateRoot(undo)).toBe(await stateRoot(a));
});
it("validates both lists, their fields and their supports",()=>{
  for(const placed of [null,[],[null],[lamp,lamp],[{...lamp,u:.1}],[{...lamp,length:400}],
    [{...lamp,kind:"post"}],[{...lamp,on:"floor"}],[{...pipe,length:0}],[{...lamp,raw:1}],[{...lamp,kind:"rail"}]]){
    expect(()=>state(room({fittings:["frames"],placed:placed as Placement[]}))).toThrow();
  }
  expect(()=>state(room({placed:[lamp],fittings:["frames","frames"]}))).toThrow();
  expect(()=>state(room({placed:[lamp,pipe]}))).toThrow(/between/);
  expect(()=>state(room({placed:[lamp],gone:["-Z"]}))).toThrow(/Wall lamp/);
  expect(()=>state(room({placed:[lamp],cuts:[{on:"-Z",points:rectangle(700,1250,1400,2050),depth:-100}]}))).toThrow(/backing/);
  expect(()=>state(room({w:4000,placed:[{...lamp,u:3900}]}))).toThrow();
});
it("snaps a point, matches shelf heights and keeps the chosen stair side",()=>{
  const b=room({placed:[lamp]});
  expect(pointedPiece(b,"-Z","shelf",[1859,1750])).toEqual({kind:"shelf",u:1850,y:1800,on:"-Z",length:1000});
  expect(pointedPiece(b,"-X","plate",[2560,1539])).toMatchObject({u:2500,y:1550});
  expect(pointedPiece(b,"+Z","rail",[500,1900])).toMatchObject({u:-1,y:0});
});
it("interrupts repeating runs at doors, windows and cut faces",()=>{
  const b=room({openings:[{wall:"-Z",width:1000,offset:0,height:1200,sill:900}],
    cuts:[{on:"-Z",points:rectangle(500,900,1200,2000),depth:-200}],
    fittings:["frames"],placed:[pipe,{...pipe,on:"+Z",kind:"cable"}]});
  const [p,c]=compileDetails(state(b).blocks).items;
  expect(p.profiles.filter(o=>o.radius===56&&o.a[1]===1700&&o.b[1]===1700).map(o=>[o.a[0],o.b[0]])).toEqual([[200,310],[1390,2310],[3690,5800]]);
  expect(c.profiles.filter(o=>o.b[0]-o.a[0]>200&&o.b[1]<1800).map(o=>[o.a[0],o.b[0]])).toEqual([
    ...Array(3).fill([200,2060]),...Array(3).fill([3940,5800])
  ]);
});
it("refits each tread and post on a resized stair",()=>{
  for(const steps of [200,1200,3000]){
    const b=room({steps,placed:[{kind:"edge",on:"+Z",u:0,y:0},{kind:"rail",on:"+Z",u:1,y:0}]});
    const [edge,rail]=compileDetails(state(b).blocks).items;
    expect(edge.triangles).toBe(steps/200*24);
    expect(rail.triangles).toBe(32+36*(1+Math.floor(steps/400)));
  }
});
it("counts all sources against both light limits",()=>{
  const list=Array.from({length:24},()=>({x:0,y:1500,z:0,power:5,range:3000,color:0xffffff}));
  const s={...studio(),lights:list,blocks:[room({placed:[lamp]})]};
  expect(()=>layout(s)).toThrow(/Light limit/);
  expect(()=>layout(s,320000)).toThrow(/region/);
  expect(()=>layout({...s,lights:list.slice(1)})).not.toThrow();
});
it("moves a real light with the room and releases its slot",()=>{
  const group=new Group(),b=new Blockout(new Scene(),group,new MeshBasicMaterial());
  const source=()=>group.children.find(o=>o instanceof PointLight);
  b.apply(state(room({placed:[lamp]})));
  expect(b.lampTotal).toBe(1);
  expect(source()?.position.toArray()).toEqual([1,1.8,.342]);
  b.apply(state(room({placed:[lamp],x:1000,frame:{x:0,z:0,angle:9000}})));
  expect(source()?.position.toArray()).toEqual([-.342,1.8,2]);
  b.apply(state(room()));expect(source()).toBeUndefined();
});
it("bounds the world and room before making render buffers",()=>{
  const pipes=Array.from({length:6},(_,i)=>({...pipe,y:500+i*300,length:20000,u:10000}));
  const b=room({w:21000,placed:pipes});
  expect(()=>state(b)).toThrow(/triangle/);
  expect(()=>state(room({placed: Array(25).fill(lamp)}))).toThrow(/24/);
  expect(()=>compileDetails(Array(129).fill(room({placed:[lamp]})))).toThrow(/128/);
  expect(()=>compileDetails(Array(6).fill(room({...b,placed:pipes.slice(0,4)})))).toThrow(/triangle/);
});
it("uses one indexed draw and drops distant and masked placements",()=>{
  const layer=new PlacedLayer();
  layer.update(state(room({placed:[lamp]}),room({x:23000,placed:[pipe]})));
  const g=layer.mesh.geometry,all=g.drawRange.count;
  expect(all).toBeGreaterThan(132*3);
  for(const v of g.attributes.normal.array)expect(Number.isFinite(v)).toBe(true);
  layer.viewer(new Vector3(-30,2,0));expect(g.drawRange.count).toBe(132*3);
  layer.viewer(new Vector3(0,2,0),[0]);expect(g.drawRange.count).toBe(all-132*3);
  layer.viewer(new Vector3(100,0,0));expect(layer.mesh.visible).toBe(false);
  layer.viewer(new Vector3());expect(g.drawRange.count).toBe(all+192*3);
  layer.viewer(new Vector3(5,2,0));expect(g.drawRange.count).toBe(all);
});
it("lets agents inspect and replace the two lists independently",async()=>{
  vi.resetModules();
  const {roomFittings}=await import("../src/new-kinds.js");
  roomFittings.open=true;
  try{
    const {made}=await import("./workshop-page.js");
    const t=made(),placed=[{kind:"shelf",on:"-Z",y:1.2,u:2,length:1.1}];
    const r=await t.build("dress",[{do:"place",kind:"room",set:{x:0,z:0,y:5,w:6,d:5,placed,fittings:["skirting"]}}]);
    expect(r.ok,r.error).toBe(true);
    expect((await t.run("look",{x:0,z:0})).pieces).toMatchObject([{placed}]);
    await t.build("clear",[{do:"change",piece:r.pieces[0],set:{placed:[]}}]);
    expect(t.state().blocks[0].placed).toBeUndefined();
    expect(t.state().blocks[0].fittings).toEqual(["skirting"]);
  }finally{roomFittings.open=false;vi.resetModules();}
});

it.each(["pipe","cable"] as const)("leads a %s over a door or sleeves both ends under a low roof",kind=>{
  const run=(h:number)=>compileDetails(state(room({h,doorHeight:2250,fittings:["frames"],placed:[{...pipe,kind,on:"+Z"}]})).blocks).items[0].profiles;
  const high=run(3000),low=run(2500);
  expect(high.some(p=>p.a[0]<2200&&p.b[0]>3800&&p.a[1]>2200)).toBe(true);
  expect(high.filter(p=>p.b[1]-p.a[1]>400)).toHaveLength(kind==="pipe"?2:6);
  expect(low.some(p=>p.a[0]<3000&&p.b[0]>3000)).toBe(false);
  expect(low.filter(p=>p.b[0]-p.a[0]===28)).toHaveLength(4);
});
it("shades the placed batch but lights the diffuser from within",()=>{
  const bind=vi.fn(),own=vi.fn(),layer=new PlacedLayer({bind,programs:{own}} as any);
  layer.update(state(room({placed:[lamp]})));
  const shader={vertexShader:"#include <begin_vertex>",fragmentShader:"#include <opaque_fragment>"};
  layer.mesh.material.onBeforeCompile(shader as any,{} as any);
  expect(bind).toHaveBeenCalledWith(shader);
  expect(own).toHaveBeenCalledWith(layer.mesh.material,"rooms","probes");
  expect(shader.fragmentShader).toContain("mix(outgoingLight");
  expect(new Set(layer.mesh.geometry.attributes.diffuser.array)).toEqual(new Set([0,1]));
});
