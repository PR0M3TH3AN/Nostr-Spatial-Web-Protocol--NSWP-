// A friend presses at every moment of the second in which the host's notice of its newest revision can still be on its way.
import * as T from "three";
import {afterEach,expect,it,vi} from "vitest";
import {pages,type Builder} from "./coop-pages.js";
import {layout,studio} from "../src/voxel/studio.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {lantern} from "../src/studio-model.js";

let open:{close():void}|undefined;
afterEach(()=>{open?.close();open=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
const spots=({b}:Builder)=>(b.state.models??[]).flatMap(m=>m.poses.map(p=>p.x)).sort((a,b)=>a-b);
const press=(p:Builder,x:number)=>p.f.begin(new T.Vector3(x,4,0),"mouse");

it.each([0,300,900,2000])("a friend's press %i ms after the host's change stands, ten times one after the other",async ms=>{
  const {host,guest,agree}=open=await pages(normalize({...newRecipe(7),terrain:{baseMm:4000,heightMm:0},studio:layout(studio())} as never));
  for(const p of [host,guest]){p.f.placeModel(lantern(),0,100);p.words.length=0;}
  for(let i=1;i<=10;i++){
    press(host,i);
    // Counted from when the change stands on the friend's own page: from there on they can answer it.
    await vi.waitFor(()=>expect(spots(guest)).toContain(i*1000),{timeout:8000,interval:2});
    await guest.after(ms);
    press(guest,-i);
  }
  await agree();
  const all=[...Array(10).keys()].flatMap(i=>[(i+1)*1000,(i+1)*-1000]).sort((a,b)=>a-b);
  expect([guest.words,host.words]).toEqual([[],[]]);
  expect([spots(host),spots(guest)]).toEqual([all,all]);
},120000);
