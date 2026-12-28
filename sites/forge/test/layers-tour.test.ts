import { createHash } from "node:crypto";
import { deepStrictEqual, notDeepStrictEqual } from "node:assert/strict";
import { expect, it, vi } from "vitest";
import { layerPanel } from "../src/layer-panel.js";
import { drawingRecipe } from "../src/layers-drawing.js";
import type { LayerView } from "../src/layers-ground.js";
import { tourLandscape } from "../src/layers-tour.js";
import { checkGround } from "../src/layers-worker.js";
import { rootStride } from "../src/prepared-roots.js";
import { prepareCover } from "../src/region-cover.js";
import { architecture } from "../src/voxel/architecture.js";
import { chunkField, chunksTouched, keyOf } from "../src/voxel/field.js";
import { sockets } from "../src/voxel/joints.js";
import { recipeText, type Recipe } from "../src/voxel/recipe.js";
import { roofHeight } from "../src/voxel/studio.js";

vi.hoisted(()=>vi.stubGlobal("__forgeLayers",true));

// Hold the input surface constant while retaining the actual preview seed.
// This catches a brush that borrows noise from the hills even if every
// control point and every serialized byte of the stroke stayed identical.
function sculpt(r:Recipe){
  const flat={...r,studio:undefined,terrain:{...r.terrain,heightMm:0}};
  const chunks=new Map(flat.edits.flatMap(s=>chunksTouched(flat,s)).map(c=>[keyOf(c),c]));
  const result=createHash("sha256");
  for(const [key,c] of chunks)result.update(key).update(chunkField(flat,c).values);
  return result.digest("hex");
}

function river({plan,water,bed}:ReturnType<typeof prepareCover>){
  expect(plan.rivers).toHaveLength(1);
  expect(water!.index.length).toBeGreaterThan(0);
  expect(bed).toBeTruthy();
  return {water,levels:plan.levels,flow:plan.flow,bed};
}

function house(r:Recipe){
  const s=r.studio!,ports=sockets(s.blocks,s.joints);
  return s.blocks.map((b,i)=>({parts:architecture(b,ports[i]),roof:roofHeight(b),style:b.roofStyle}));
}

it("holds the tour's relief, river, wood and room through repeated keeps, a cancelled change and Undo",async()=>{
  const source=tourLandscape(),bytes=recipeText(source);
  const opening=prepareCover(source);
  const relief=sculpt(source),water=river(opening),building=house(source);
  expect(source.edits).toHaveLength(20);
  expect(opening.roots!.rows.length/rootStride).toBe(152);
  expect(building[0]!.parts.length).toBeGreaterThan(4);

  let shown:LayerView|undefined,original:LayerView|undefined;
  const panel=layerPanel("?layers=1&groundTour=1",{
    source:()=>source,selected:()=>[],refresh(){},point(){},say(s){throw Error(s);},
    review:async job=>checkGround(structuredClone(job)),
    show(view,_hidden,before,baseOnly){
      expect(baseOnly).toBe(true);
      shown=view;
      original=before;
    },
  })!;

  // Sample the actual combined terrain at the mountain, river, forest and
  // house too. Only equal grounds should match here, including after Undo.
  const fields=(r:Recipe)=>[[-2,-1],[-2,1],[1,-2],[0,0]].map(([cx,cz])=>
    createHash("sha256").update(chunkField(r,{cx:cx!,cy:0,cz:cz!}).values).digest("hex"));
  const seen=new Map([[source.seed,fields(source)]]);
  async function press(id:string,offset:number){
    const action=panel.actions.find(a=>a.id==="fg-layers-"+id)!;
    expect(action.hidden!()).toBe(false);
    await action.act();
    expect(recipeText(source)).toBe(bytes);
    expect(!!shown).toBe(offset!==0);
    const r=shown?drawingRecipe(shown):source;
    expect(r.seed).toBe(source.seed+offset);
    expect(sculpt(r)).toBe(relief);
    deepStrictEqual(river(prepareCover(r)),water);
    deepStrictEqual(house(r),building);
    deepStrictEqual((shown??original)?.roots,opening.roots);
    const sample=fields(r);
    if(seen.has(r.seed))expect(sample).toEqual(seen.get(r.seed));
    else {
      for(const prior of seen.values())expect(sample).not.toEqual(prior);
      seen.set(r.seed,sample);
    }
  }
  await press("new",1);
  await press("take",1);
  await press("new",2);
  await press("another",3);
  await press("leave",1);
  await press("new",4);
  await press("take",4);
  await press("undo",1);
  await press("original",0);
  await press("new",1);
  await press("take",1);
  await press("undo",0);
  expect(panel.active).toBe(false);
  expect(panel.canUndo).toBe(false);
  panel.dispose();
});

it("detects an unprotected reroll, a moved river, a filled clearing and a shifted room",()=>{
  const r=tourLandscape(),opening=prepareCover(r);
  expect(sculpt({...r,seed:r.seed+1})).not.toBe(sculpt(r));

  const diverted=tourLandscape();
  diverted.studio!.marks!.find(m=>m.kind==="river")!.points[2]![1]+=500;
  notDeepStrictEqual(river(prepareCover(diverted)).water,opening.water);

  const overgrown=tourLandscape();
  overgrown.studio!.marks=overgrown.studio!.marks!.filter(m=>m.kind!=="clear");
  expect(prepareCover(overgrown).roots!.rows.length).toBeGreaterThan(opening.roots!.rows.length);

  const raised=tourLandscape();
  raised.studio!.blocks[0]!.y+=100;
  notDeepStrictEqual(house(raised),house(r));
});
