// Two people build together, and each press counts: also in the second after the other one's.
import * as T from "three";
import {afterEach,expect,it,vi} from "vitest";
import {pages,type Builder} from "./coop-pages.js";
import {layout,studio} from "../src/voxel/studio.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {lantern} from "../src/studio-model.js";

let open:{close():void}|undefined;
afterEach(()=>{open?.close();open=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
const flat=(s:object={})=>normalize({...newRecipe(7),terrain:{baseMm:4000,heightMm:0},studio:layout({...studio(),...s} as never)} as never);
const together=async(s:object={},o:Parameters<typeof pages>[1]={})=>{const p=await pages(flat(s),o);open=p;return p;};
const spots=({b}:Builder)=>(b.state.models??[]).flatMap(m=>m.poses.map(p=>p.x)).sort((a,b)=>a-b);
const press=(p:Builder,x:number,z=0)=>p.f.begin(new T.Vector3(x,4,z),"mouse");
const inHand=(p:Builder)=>{p.f.placeModel(lantern(),0,100);p.words.length=0;};

it("a friend's press right after the host's stands, on both pages",async()=>{
  const {host,guest,agree}=await together();
  inHand(host);inHand(guest);
  press(host,1);
  await vi.waitFor(()=>expect(spots(guest)).toEqual([1000]),{timeout:5000,interval:5});
  press(guest,2);
  await agree();
  expect([spots(host),spots(guest),guest.words]).toEqual([[1000,2000],[1000,2000],[]]);
},60000);
it("both press in the same moment, ten times in a second: all twenty stand",async()=>{
  const {host,guest,agree,dropped}=await together();
  inHand(host);inHand(guest);
  for(let i=1;i<=10;i++){press(host,i);press(guest,-i);await host.after(90);}
  await agree();
  const all=[...Array(10).keys()].flatMap(i=>[(i+1)*1000,(i+1)*-1000]).sort((a,b)=>a-b);
  expect([spots(host),spots(guest)]).toEqual([all,all]);
  expect([host.words,guest.words,dropped]).toEqual([[],[],[]]);
},90000);
