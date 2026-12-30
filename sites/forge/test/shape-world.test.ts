import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createControls } from "nswp-sdk/three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Forge } from "../src/forge.js";
import { authoring } from "../src/tools.js";
import { normalize,recipeText } from "../src/voxel/recipe.js";
import { studio,layout,type Studio,type Mark } from "../src/voxel/studio.js";
import { realScale } from "../src/flora.js";
import { memory } from "./device-memory.js";

const at=(x:number,z=0)=>new THREE.Vector3(x,4,z);
function ground(){
  const b=new Blockout(new THREE.Scene(),new THREE.Group(),groundMaterial());
  b.terrain=b.soil=()=>4000;
  b.tool="land";
  return b;
}

it.each([["grow",675],["shrink",432]] as const)("uses real pine sizes for %s", (kind,expected)=>{
  const b=ground();
  b.tool="plant"; b.seed="pine"; b.begin(at(0));
  const first=b.finishDrag();
  expect(first.plants![0].scale).toBe(realScale("pine"));
  b.apply(first);
  b.tool="land"; b.layer=kind; b.begin(at(0));
  const next=b.finishDrag();
  expect(next.plants![0].scale).toBe(expected);
  expect(first.plants![0].scale).toBe(540);
  const saved=normalize({seed:1,studio:next});
  expect(normalize(JSON.parse(recipeText(saved)))).toEqual(saved);
});

it.each(["grow","shrink","clear","erase"] as const)("sweeps between samples for %s",kind=>{
  const b=ground();
  b.apply(layout({...studio(),plants:[0,501].map(z=>({kind:"fern",x:0,z}))}));
  b.landRadius=b.plantRadius=500;
  if(kind==="erase"){b.tool="plant"; b.seed="erase";}
  else b.layer=kind;
  b.begin(at(-2));b.move(at(2));b.move(at(-2));
  const next=b.finishDrag();
  const plants=next.plants??[];
  expect(plants.find(p=>p.z===501)).toEqual({kind:"fern",x:0,z:501});
  const hit=plants.find(p=>p.z===0);
  if(kind==="erase"||kind==="clear")expect(hit).toBeUndefined();
  else expect(hit?.scale).toBe(kind==="grow"?125:80);
  expect(b.state.plants).toHaveLength(2);
});

it("keeps a long straight forest stroke and its turn at the edge of a big world",()=>{
  const b=ground();
  b.halfExtent=160000;b.layer="forest";b.forestRadius=2000;
  b.begin(at(100)); b.move(at(100,4));
  for(let i=1;i<=120;i++)b.move(at(100+i*.5,4));
  const next=b.finishDrag();
  expect(next.marks).toHaveLength(1);
  const pts=next.marks![0].points;
  expect(pts[0]).toEqual([100000,0,0]);
  expect(pts).toContainEqual([100000,4000,0]);
  expect(pts.at(-1)).toEqual([160000,4000,0]);
});

it("keeps the paint contact and accepts a path on the same ground",()=>{
  const b=ground();
  b.layer="rock";b.facingAt=()=>1;b.landRadius=750;
  b.begin(at(0));b.move(at(1));
  expect(b.finishDrag().marks![0]).toMatchObject({radius:750,facing:[1,1],points:[[0,0,4000],[1000,0,4000]]});
  b.tool="path";b.begin(at(1));b.move(at(6));
  expect(b.finishDrag().blocks.at(-1)?.sketch).toBeDefined();
});

afterEach(()=>{vi.unstubAllGlobals();});
function editor(xr=false,marks:Mark[]=[]){
  const nothing = (own: object = {}): any => new Proxy(own, { get: (o: any, k) => (k in o ? o[k] : k === "then" || typeof k === "symbol" ? undefined : () => undefined) });
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
  vi.stubGlobal("document", nothing({ baseURI: "https://forge.test/", createElement: () => nothing({ width: 1, height: 1, style: {}, dataset: {}, getContext: () => pen }), querySelector: () => null }));
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("window", nothing());
  vi.stubGlobal("location", new URL("https://forge.test/"));
  const r=normalize({seed:4,studio:{...studio(),surface:"natural",marks}});
  const controls = createControls({ title: "Forge" });
  const kit: any = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), head: new THREE.Vector3(0, 1.6, 0), controls, sign: () => new THREE.Sprite(), editView: (c: () => void) => c(), sound() {}, note() {}, audio: nothing({ context: nothing(), voices: [] }) };
  const f = new Forge(kit, r), made: Studio[] = [];
  controls.addSection({ id: "my-worlds", label: "My Worlds" }); controls.addSection({ id: "world-settings", label: "World Settings" });
  authoring(kit, f, []);
  f.blockout.halfExtent = r.boundsMm[3]; f.blockout.maxHeightM = r.boundsMm[4] / 1000;
  f.blockout.apply(r.studio!);
  Object.defineProperty(f,"inXR",{get:()=>xr});
  const b=f.blockout;
  f.change=async s=>{made.push(layout(s));};
  const press=async(id:string,value?:string)=>{
    expect(controls.run("fg-"+id,value),id).toBe(true);
    await Promise.resolve();await Promise.resolve();
  };
  return {f,b,made,press};
}

it.each([false,true])("never arms Level behind a round Smooth or Erode brush, wrist %s",async xr=>{
  const {f,press}=editor(xr);
  f.panel="terrain";f.wrist.open();
  for(const mode of ["smooth","erode"] as const){
    f.mode=mode;
    f.profile.curve="linear";
    await press("sculpt-curve");
    expect(f.curveLabel).toBe("Round");
    f.mode="add";
    expect(f.captureBrush()!.curve).toBe("round");
  }
});

it("chooses a landform, sets the radius, lowers, and cuts a cave",async()=>{
  const {f,press}=editor();
  f.panel="terrain";f.mode="add";
  await press("forms");await press("form-cliff");
  expect(f.captureBrush()).toMatchObject({op:"add",radius:3500,height:1500,form:"cliff"});
  await press("range-sculpt","6");
  await press("lower");
  expect(f.captureBrush()).toMatchObject({op:"dig",radius:2000,height:900,curve:"round"});
  f.useDig();
  expect(f.captureBrush()).toMatchObject({op:"dig",curve:"volume"});
});

// Hold a real local change while another drawing arrives. Stop just before
// remeshing so the test can inspect the final edit after Forge rebases it.
function waitingForGround(f:Forge,made:Studio[]){
  let release!:()=>void,waiting=true;
  const gate=new Promise<void>(done=>{release=done;});
  Object.defineProperties(f,{
    ready:{get:()=>!waiting},soonReady:{get:()=>waiting},
    settled:{value:async()=>{await gate;return true;}},
    changeNow:{value:async(s:Studio)=>{made.push(s);}},
  });
  f.change=Forge.prototype.change;
  return async()=>{
    waiting=false;release();
    await (f as unknown as {turns?:Promise<unknown>}).turns;
    await Promise.resolve();
  };
}

it("keeps a deferred layer deletion on the pressed layer",async()=>{
  const layer=(x:number):Mark=>({kind:"river",radius:500,depth:350,points:[[x,0,4000],[x,3000,3900]],falls:{layer:true}});
  const {f,b,press,made}=editor(false,[layer(0),layer(3000)]);
  f.panel="nature"; b.tool="land";b.layer="river";b.riverMode="layer";
  const finish=waitingForGround(f,made);
  await press("water-delete-layer");
  const now=normalize({seed:4,studio:{...b.state,marks:[...b.state.marks!,layer(6000)]}});
  b.apply(now.studio!);
  f.recipe=()=>now;
  await finish();
  expect(made).toHaveLength(1);
  expect(made[0].marks!.map(m=>m.points[0][0])).toEqual([0,6000]);
});

it("edits the selected rock even if another is pointed at while waiting",async()=>{
  const {f,b,press,made}=editor(true,[{kind:"river",radius:1500,points:[[0,0,4000],[0,3000,3900]],falls:{rocks:40}}]);
  f.panel="nature"; b.tool="land";b.layer="river";b.riverMode="rock";f.wrist.open("water");
  b.pickedRock={mark:0,id:1,x:0,z:0,scale:100};
  const finish=waitingForGround(f,made);
  await press("water-remove");
  b.pickedRock={mark:0,id:2,x:0,z:500,scale:100};
  await finish();
  expect(made[0].marks![0].falls!.edits).toEqual([{id:1,hide:true}]);
  expect(b.pickedRock?.id).toBe(2);
});

it("changes a slope, the sea, sunlight and rain from the shared controls",async()=>{
  const {f,b,press,made}=editor(true);
  f.panel="terrain"; f.wrist.open("ground");await press("slope-angle","49");
  expect(made.at(-1)?.paint?.angle).toBe(49);
  f.panel="nature"; f.wrist.open("water");await press("sea");expect(made.at(-1)?.sea).toBe(4100);
  b.apply(made.at(-1)!);
  await press("water-level","1200");expect(made.at(-1)?.sea).toBe(4000);
  f.panel="lighting";f.wrist.open("sky");await press("day-preset-dusk");
  expect(made.at(-1)?.atmosphere?.minutes).toBe(1050);
  b.apply(made.at(-1)!);
  await press("day-weather-Rain");
  expect(made.at(-1)?.climate?.kind).toBe("Rain");
  expect(made.at(-1)?.atmosphere?.minutes).toBe(1050);
});
