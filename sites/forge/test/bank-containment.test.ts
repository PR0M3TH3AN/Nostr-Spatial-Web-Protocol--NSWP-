import {expect,it} from "vitest";
import {Landscape,DRY,N} from "../src/landscape.js";
import {waterGeometry} from "../src/water.js";
import {changedChannels,shoreLift} from "../src/voxel/basins.js";
import {adjustedStudio,fieldReader,BrushCache,chunkField} from "../src/voxel/field.js";
import {normalize,recipeText,type Stroke,type Recipe} from "../src/voxel/recipe.js";
import {type Mark,studio} from "../src/voxel/studio.js";

const pond:Mark={kind:"pond",natural:true,after:0,points:[[0,0,6000]],radius:2000};
const river:Mark={...pond,kind:"river",points:[[-6500,-3500,10000],[-500,0,5800],[3750,1000,4150]]};
const cut:Stroke={op:"dig",id:1,radiusMm:1750,pointsMm:[[0,6100,2000]],
  profile:{curve:"round",core:40,height:900,noise:0,scale:2000}};
const world=(marks:Mark[],edits:Stroke[]=[],sea?:number)=>normalize({
  seed:123,terrain:{heightMm:0},edits,studio:{...studio(),marks,...(sea===undefined?{}:{sea})}
});

function verifyShore(r:Recipe) {
  const plan=new Landscape();
  plan.compile(adjustedStudio(r)!,[],()=>true);
  const mesh=waterGeometry(plan);
  const p=mesh.attributes.position, read=fieldReader(r);
  let count=0,clearance=Infinity;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*1000,z=p.getZ(i)*1000;
    const a=(x+32000)/250+N*((z+32000)/250);
    if(![a,a-1,a-N,a-N-1].some(b=>plan.levels[b]===DRY))continue;
    count++;
    clearance=Math.min(clearance,read.top(x,z)-p.getY(i)*1000);
  }
  mesh.dispose();
  expect(count).toBeGreaterThan(0);
  expect(clearance).toBeGreaterThanOrEqual(70);
}

it("backs the visible shore after overpainting, crossing a raised river and digging into its banks",()=>{
  const cross:Mark={...river,points:[[-6200,2300,8500],[3000,-4000,4050]],radius:1150};
  for(const marks of [[river],[cross,river,pond],[pond,river,cross,river]]) {
    const r=world(marks,[cut]);
    verifyShore(r);
    verifyShore(normalize(JSON.parse(recipeText(r))));
  }
});

it("lets a bank retreat to the drawn edge and agrees with the worker on replay and undo",()=>{
  const a=world([pond]), b=world([pond],[cut]);
  expect(fieldReader(b).top(0,1750)).toBeLessThan(6000);
  expect(fieldReader(b).top(0,2000)).toBeLessThan(fieldReader(a).top(0,2000));
  verifyShore(b);
  const cache=new BrushCache();
  for(const recipe of [a,b,a]){
    const key={cx:0,cy:0,cz:0};
    const values=cache.prepare(recipe)(key).values;
    const chunk=chunkField(recipe,key).values;
    expect(values.every((v,i)=>v===chunk[i])).toBe(true);
  }
});

it("leaves a wet centre at the smallest brush size without changing the recipe",()=>{
  for(const offset of [0,75,100,125]) {
    const r=world([{...pond,points:[[offset,offset,4000]],radius:250,depth:100}]);
    verifyShore(r);
    expect(fieldReader(r).top(offset,offset)).toBeLessThan(4000);
    expect(r.studio!.marks![0].radius).toBe(250);
  }
});

it("distinguishes banks from downhill outlets and invalidates geometry after moving a drain",()=>{
  const h=new Int16Array(N*N).fill(4000),v=new Int8Array(2*N*N);
  h[0]=h[N]=7000;
  v[0]=v[2*N]=100;
  expect(shoreLift(h,v,1,1)).toBe(0);
  v[0]=v[2*N]=71;
  v[1]=v[2*N+1]=71;
  expect(shoreLift(h,v,1,1)).toBeGreaterThan(0);
  const drain:Mark={kind:"drain",radius:500,points:[[0,0,0]]};
  expect(changedChannels(world([pond,drain]),world([drain,pond]))).not.toHaveLength(0);
  expect(changedChannels(world([pond]),world([pond],[],4000))).not.toHaveLength(0);
});
