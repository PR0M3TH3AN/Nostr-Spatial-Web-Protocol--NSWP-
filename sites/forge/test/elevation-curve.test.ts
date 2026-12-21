import { expect,it } from "vitest";
import { landscapeWorld } from "../src/landscape-world.js";
import { generateLandscape } from "../src/landscape-generation.js";
import { normalize,recipeText,type Recipe } from "../src/voxel/recipe.js";
import { fieldAt,hillRange,hillsHeight,HillCache } from "../src/voxel/field.js";
import { checkBudget } from "../src/voxel/sculpt-budget.js";
import { curveValue,identityCurve,isIdentity,readCurve,readRegions,type ElevationCurve } from "../src/voxel/elevation-curve.js";

const shallow={...identityCurve(),scale:50};
const high={...identityCurve(),scale:200};
function remap(r:Recipe,curve?:ElevationCurve,regions?:unknown) {
  return normalize({...r,terrain:{...r.terrain,map:{...r.terrain.map,curve,regions}}});
}

it("interpolates through handles with no reversals or overshoot, even on plateaus and terraces",()=>{
  const c=readCurve({points:[[-250,-250],[-249,-20],[0,0],[200,500],[900,500],[1000,1000]],scale:100,terraces:0});
  for(const [x,y] of c.points)expect(curveValue(c,x)).toBeCloseTo(y);
  expect(curveValue(c,285)).toBe(500);
  for(const terraces of [0,1,6,32]) {
    const shape={...c,terraces,scale:200};
    let last=-500;
    for(let x=-250;x<=1000;x+=0.125){
      const y=curveValue(shape,x);
      if(y+1e-9<last || y>2000 || !Number.isFinite(y))throw Error("Curve reversed or escaped the input range");
      last=y;
    }
  }
  expect(curveValue({...identityCurve(),terraces:10},20)).toBeLessThan(5);
  expect(curveValue(shallow,-100)).toBe(-50);
  expect(curveValue(high,500)).toBe(1000);
  expect(isIdentity(identityCurve())).toBe(true);
});

it("rejects malformed curves, unsigned extras and excessive work before sampling",()=>{
  const r=landscapeWorld(1,640,"alpine");
  for(const patch of [{scale:201},{scale:24},{scale:99.5},{terraces:-1},{terraces:33},{terraces:1.1},
    {points:[]},{points:[[-250,0],[1000,1001]]},{points:[[-250,500],[1000,0]]},
    {points:[[-250,0],[0,0],[0,1],[1000,500]]},{points:[[0,1],[1000,2]]},
    {points:[[-250,1],[1000,2,3]]},{points:[...identityCurve().points,...identityCurve().points,...identityCurve().points]},
    {other:"raw"}])
    expect(()=>readCurve({...shallow,...patch})).toThrow();
  const region={curve:high,strokes:[[0,0,5000]]};
  for(const strokes of [[],[[0,0,0]],[[0,0,320001]],[[0,0]],[[320001,0,5000]],[[0,0.1,5000]],Array(129).fill([0,0,5000])])
    expect(()=>remap(r,shallow,[{...region,strokes}])).toThrow();
  expect(()=>remap(r,shallow,Array(9).fill(region))).toThrow();
  expect(()=>readRegions([{...region,extra:true}])).toThrow();
  expect(()=>recipeText(remap(r,shallow,[{...region,strokes:[[-0,-0,5000]]}]))).not.toThrow();
});

it("reuses the eroded base and landscape displacements unchanged across apply and reset",()=>{
  const r=generateLandscape(73,640,"moor",100,60,{erosion:60,rivers:false,vegetation:false});
  const original=normalize({...r,edits:[
    {id:1,op:"add",pointsMm:[[0,0,0]],radiusMm:320000,
      profile:{pitchMm:8000,height:2000,noise:0,scale:2000,curve:"round",core:10}},
    {id:2,op:"dig",pointsMm:[[0,1000,0]],radiusMm:1000}
  ]});
  const changed=remap(original,shallow);
  expect(changed.format).toBe(9);
  expect(changed.edits).toEqual(original.edits);
  expect(changed.terrain.map!.erosion).toEqual(original.terrain.map!.erosion);
  expect(checkBudget(changed)).toBe(checkBudget(original));
  const saved=normalize(JSON.parse(recipeText(changed)));
  expect(hillsHeight(saved,0,0)-hillsHeight(remap(r,shallow),0,0)).toBe(2000);
  expect(recipeText(remap(saved,identityCurve(),[]))).toBe(recipeText(original));
  const old=landscapeWorld(3,64,"dunes");
  expect(remap(old,identityCurve())).toEqual(old);
});

it("samples weighted local replacements in paint order, matching collision and shared district edges",()=>{
  const r=landscapeWorld(73,640,"fold"), global=remap(r,shallow), tall=remap(r,high);
  const stroke={curve:high,strokes:[[0,0,60000],[300000,0,100000]]};
  const local=remap(r,shallow,[stroke]);
  const overlap=remap(r,shallow,[stroke,{curve:identityCurve(),strokes:[[0,0,20000]]}]);
  expect(hillsHeight(local,0,0)).toBe(hillsHeight(tall,0,0));
  expect(hillsHeight(overlap,0,0)).toBe(hillsHeight(r,0,0));
  expect(hillsHeight(local,45000,0)).toBeCloseTo((hillsHeight(tall,45000,0)+hillsHeight(global,45000,0))/2,-1);
  expect(hillsHeight(local,80000,0)).toBe(hillsHeight(global,80000,0));
  const east=normalize({...local,district:[1,0]});
  const [min,max]=hillRange(local,312,-4,8);
  for(let z=-4000;z<=4000;z+=250){
    const y=hillsHeight(local,320000,z);
    expect(y).toBe(hillsHeight(east,-320000,z));
    expect(y).toBeGreaterThanOrEqual(min);
    expect(y).toBeLessThanOrEqual(max);
    expect(fieldAt(local,320000,y,z)).toBe(0);
  }
  const one=remap(r,undefined,[stroke]);
  for(let x=-280293;x<-70231;x+=943)
    expect(hillsHeight(one,x,22115)).toBe(hillsHeight(r,x,22115));
});

it("invalidates cached tiles on curve changes and clips to the small map ceiling",()=>{
  const r=landscapeWorld(2,64,"alpine",150);
  const cache=new HillCache();
  const read=(recipe:Recipe)=>cache.get(recipe,[0,0,0],8);
  const original=read(r);
  const c=readCurve({...high,points:[[-250,1000],[1000,1000]]});
  const ceiling=remap(r,c);
  expect(read(ceiling)[0]).toBe(23750);
  expect(hillRange(ceiling,0,0,4)).toEqual([23750,23750]);
  expect(read(r)).toEqual(original);
  expect(read(ceiling)).not.toEqual(original);
  expect(read(remap(r,shallow))).not.toEqual(original);
});

it("pins signed remap millimetres across new curves, cache reuse and revisiting the original",()=>{
  const r=landscapeWorld(73,640,"fold");
  const c=readCurve({points:[[-250,-220],[-50,-5],[0,0],[220,90],[540,450],[980,850],[1000,995]],scale:135,terraces:7});
  const changed=remap(r,c);
  const evaluate=(sample:Recipe)=>[-300,-220,-110,0,110,220,300].map(x=>hillsHeight(sample,x*1000,79000));
  const original=evaluate(r),expected=[4371,8182,49837,4233,49372,23605,4549];
  expect(evaluate(changed)).toEqual(expected);
  expect(evaluate(remap(r,high))).not.toEqual(expected);
  expect(evaluate(normalize(JSON.parse(recipeText(changed))))).toEqual(expected);
  expect(evaluate(r)).toEqual(original);
});
