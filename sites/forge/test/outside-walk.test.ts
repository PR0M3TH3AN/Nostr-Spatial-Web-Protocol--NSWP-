import "../place-switches.js";
import * as T from "three";
import {afterEach,expect,it,vi} from "vitest";
import {OutsideView} from "../src/outside-view.js";
import {Solids,crosses} from "../src/solid-panels.js";
import type {Cell,Rooms} from "../src/room-view.js";
import {RoomView} from "../src/room-view.js";
import {ViewInstances} from "../src/visibility.js";
import {x10} from "../src/x10-spots.js";
import {raster} from "./room-raster.js";
vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});
afterEach(()=>{vi.restoreAllMocks();});

it("walks past the guard rooms with both eyes and never leaves out what an eye would see",async()=>{
  const {scene,model,b,models}=await (await import("../bake-place-scene.js")).guardScene();
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,320/450,.05,500)),pair=new T.ArrayCamera(eyes);
  const renderer={shadowMap:{render(){}}} as T.WebGLRenderer,room=new RoomView();
  const from=x10.find(s=>s.id==="yard")!,to=x10.find(s=>s.id==="road")!;
  let left=0;
  for(let step=0;step<=420;step++){
    const k=step/420,head=new T.Vector3(from.x+(to.x-from.x)*k+Math.sin(k*40),from.y+(to.y-from.y)*k+1.6+.03*Math.sin(step*.5),from.z+(to.z-from.z)*k);
    eyes.forEach((eye,i)=>{eye.rotation.y=.9*Math.sin(k*22);eye.position.set((i-.5)*.063,0,0).applyQuaternion(eye.quaternion).add(head);eye.updateMatrixWorld();});
    b.viewer(head);models.viewer(head);scene.updateMatrixWorld();
    const all=step%35?[]:model.children.filter(o=>o instanceof ViewInstances&&o.name.startsWith("forge-object-")&&o.visible&&o.count) as ViewInstances[];
    room.begin(renderer,scene,model,pair,b);
    const gone=all.filter(o=>!o.visible);
    room.end();
    if(!all.length)continue;
    left+=gone.length;
    const {cap,boxes,near}=b.roomBatches!;
    for(const eye of eyes){
      const r=raster(eye,true);
      for(const m of all)r.draw(m,0);
      for(const [i,m] of [cap,boxes,near.mesh].entries())r.draw(m,i+1);
      const seen=new Set(r.owners);
      // Not one sample of the whole picture belongs to something that was left out.
      expect(gone.filter(m=>seen.has(-m.id)).map(m=>m.name),`step ${step}`).toEqual([]);
    }
  }
  expect(left).toBeGreaterThan(200);
},60000);

it("renews a few proofs a picture on a walk, not all of them at every few steps",()=>{
  vi.spyOn(performance,"now").mockReturnValue(0);
  const identity=new T.Matrix4();
  const cells=Array.from({length:24},(_,i):Cell=>({block:i,box:new T.Box3(new T.Vector3(i*8,-2,-2),new T.Vector3(i*8+4,2,2)),holes:[],floor:-2}));
  const plans=cells.map(({box})=>({inverse:identity,bounds:box}));
  const view=new OutsideView({walls:{plans},may:1,room:(i:number)=>cells[i],behind:()=>null} as unknown as Rooms);
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,1,.05,300));
  const begin=(x:number)=>{eyes.forEach((e,i)=>{e.position.set(x+(i-.5)*.064,0,9);e.updateMatrixWorld();});return view.begin(eyes,identity);};
  const batches=cells.map(({box})=>{const m=new ViewInstances(new T.BoxGeometry(.4,.4,.4),new T.MeshBasicMaterial(),1);m.setMatrixAt(0,new T.Matrix4().makeTranslation(box.min.x+2,0,0));return m;});
  while(view.preparing)begin(0);
  begin(0);for(const m of batches)expect(view.omit(m)).toBe(true);
  const proofs=vi.spyOn(view as unknown as {prove(p:unknown):void},"prove");
  // A metre a second at 72 pictures a second, for two metres.
  for(let i=1;i<=144;i++){expect(begin(i/72)).toBe(true);for(const m of batches)expect(view.omit(m)).toBe(true);}
  // Each was a question at every six centimetres before: 24 of them 33 times.
  expect(proofs.mock.calls.length).toBeLessThan(24*12);
  // Somewhere else at once: nothing found for the old place counts.
  proofs.mockClear();
  begin(100);for(const m of batches)expect(view.omit(m)).toBe(true);
  expect(proofs.mock.calls.length).toBeGreaterThanOrEqual(24);
});

it("gives the same answer about many solids as one question for each",()=>{
  let seed=7;const r=()=>(seed=seed*16807%2147483647)/2147483647,v=(a:number)=>new T.Vector3((r()-.5)*a,(r()-.5)*a*.3,(r()-.5)*a);
  const boxes=Array.from({length:60},()=>{const c=v(40),thin=r()<.5;return new T.Box3().setFromCenterAndSize(c,new T.Vector3(thin?.2:2+r()*9,1+r()*5,thin?2+r()*9:.2));}),all=new Solids(boxes);
  let hidden=0;
  for(let i=0;i<20000;i++){
    const eye=v(60),c=v(60),target=new T.Box3().setFromCenterAndSize(c,new T.Vector3(.1+r(),.1+r(),.1+r())),pad=r()<.5?.12:.4;
    const want=boxes.some(b=>crosses(b,eye,target,pad,pad));
    if(want)hidden++;
    if(all.hide(eye,target,pad,pad)!==want)expect.soft({eye,target,pad}).toBeUndefined();
  }
  expect(hidden).toBeGreaterThan(300);
});
