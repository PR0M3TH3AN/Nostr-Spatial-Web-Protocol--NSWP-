// Same in-memory page and device-free worker pattern as character-level.test.ts.

import {afterEach,expect,it,vi} from "vitest";
import {Group,Vector3} from "three";
import {made} from "./workshop-page.js";
import {normalize} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {ChrLevel} from "../src/character-level.js";
import {ChrLevelRender} from "../src/character-level-render.js";
import {figure} from "../src/figure-index.js";
import type {ChrAnchor} from "../src/character-level-data.js";
import {chrPeople} from "../src/character-level-data.js";

vi.hoisted(()=>vi.stubGlobal("__forgeCast",true));
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const dormant:ChrAnchor={id:1,who:"dog",mode:"follow",x:-3000,y:0,z:0,size:100,ring:3000,turn:0};
const figures=new Map<string,ReturnType<typeof figure>>();
function fixture(who:string){
  if(!figures.has(who))figures.set(who,figure(who));
  return figures.get(who)!;
}
const clear={clear:()=>true};
function level(anchors:ChrAnchor[]=[dormant],say=(s:string):void=>{throw Error(s);}){
  const t=made(normalize({seed:7,terrain:{baseMm:0,heightMm:0},studio:{...studio(),...(anchors.length?{cast:anchors}:{})}}));
  const f={recipe:t.page.recipe,workshopPage:()=>t.page,gameSession:1,group:new Group(),setMode(){},
    footing:()=>0,view:{active:false},displays:clear,volumes:clear,fx:{clear:()=>true},
    blockout:{bodyClear:()=>true,planting:clear,water:{waterLevel:()=>-Infinity}}};
  const kit={controls:{add(){},say},head:new Vector3(0,1.6,0)};
  const cast=t.page.cast=new ChrLevel(kit as any,f as any);
  const controls=new Map<string,any>();
  cast.actions(a=>controls.set(a.id,a));
  async function press(name:string,v?:string){
    const row=controls.get("fg-cast-"+name);
    expect(row.hidden?.(),name).toBe(false);await row.act(v);
  }
  let id=0;
  const edit=(...steps:object[])=>t.run("cast",{id:"req-"+(++id),steps});
  return {f,t,cast,press,edit};
}
const eye=new Vector3(8,1.6,6);
function loader(fail:(who:string)=>boolean){
  const calls:string[]=[];
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){
      calls.push(who);
      this.onmessage?.({data:fail(who)?{error:"one failed request"}:{result:fixture(who)}});
    }
    terminate(){}
  });
  return calls;
}

it("E: closing the shelf drops shelf-only requests while a placed dog remains visible",async()=>{
  const {cast,press}=level();
  const calls:string[]=[];
  let deliver!:()=>void;
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){
      calls.push(who);
      const finish=()=>this.onmessage?.({data:{result:fixture(who)}});
      if(calls.length===2)deliver=finish;else finish();
    }
    terminate(){}
  });
  const tick=()=>cast.update(.02);
  await vi.waitFor(()=>{tick();expect(cast.stats().count).toBe(1);},{timeout:5000});
  expect(calls).toEqual(["dog"]);
  await press("open");tick();
  expect(calls.length).toBe(2);
  cast.close();tick();
  deliver();
  await new Promise(resolve=>setTimeout(resolve,0));
  tick();
  expect(cast.stats().members).toMatchObject([{id:1,hidden:false}]);
  expect(calls.slice(2)).toEqual([]);
},15000);

it("F: a missing middle slot, retry and rebuilt thumbnails retain slot identity",async()=>{
  vi.stubGlobal("document",{createElement:()=>({style:{},getContext:()=>({
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){}
  })})});
  const renderer={xr:{enabled:true},getRenderTarget:()=>null,setRenderTarget(){},render(){},readRenderTargetPixels(){}};
  const {f}=level([]);
  let offline=true;
  const calls=loader(who=>offline&&who==="robot");
  let done!:()=>void;
  const view=new ChrLevelRender(f as any,()=>done(),()=>{});
  for(const first of [true,false]){
    offline=first;
    const ready=new Promise<void>(resolve=>done=resolve);
    view.browse();await ready;
    for(let i=0;i<14;i++)view.update(.1,eye,new Set(),undefined,"moving",renderer as any);
    for(let j=0;j<9;j++){
      expect(!!view.thumbnail(j,false)).toBe(!first||j!==2);
      if(j<6)expect(!!view.thumbnail(j,true)).toBe(!first||j!==2);
    }
    expect(renderer.xr.enabled).toBe(true);
  }
  expect(calls).toEqual([...chrPeople,"robot"]);
  view.clear();
},15000);

it("keeps a queued resident on close, then loads the missing pictures when reopened",async()=>{
  const {cast,press}=level();
  const calls:string[]=[];
  let release!:()=>void;
  vi.stubGlobal("Worker",class {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){
      calls.push(who);
      const deliver=()=>this.onmessage?.({data:{result:fixture(who)}});
      if(calls.length===1)release=deliver;else deliver();
    }
    terminate(){}
  });
  await press("open");
  await vi.waitFor(()=>expect(calls).toEqual(["villager"]));
  cast.update(.02);cast.close();release();
  await vi.waitFor(()=>{cast.update(.02);expect(cast.stats().count).toBe(1);});
  expect(calls).toEqual(["villager","dog"]);
  await press("open");
  await vi.waitFor(()=>expect(calls).toHaveLength(chrPeople.length),{timeout:5000});
  expect(new Set(calls)).toEqual(new Set(chrPeople));
  cast.close();
},15000);

it("a figure that didn't come is asked for again by itself, and a visitor is told nothing",async()=>{
  const said:string[]=[];
  let offline=true;
  const calls=loader(()=>offline);
  const {cast}=level([dormant],s=>said.push(s));
  Object.assign(cast,{writable:false});
  const tick=async(s:number)=>{for(let i=0;i<10*s;i++){cast.update(.1);if(i%20===0)await new Promise(done=>setTimeout(done,0));}};
  await vi.waitFor(()=>{cast.update(.02);expect(calls).toHaveLength(1);});
  await tick(5);
  expect(calls).toHaveLength(1);
  await tick(8);
  expect(calls).toHaveLength(2);
  offline=false;
  // Longer each time.
  await tick(12);
  expect(calls).toHaveLength(2);
  await tick(12);
  expect(calls).toHaveLength(3);
  expect(cast.stats().members).toMatchObject([{id:1,hidden:false}]);
  expect(said).toEqual([]);
},15000);
