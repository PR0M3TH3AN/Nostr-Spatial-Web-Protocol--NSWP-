import { expect, it } from "vitest";
import { crowded } from "../src/crowded.js";
import { BrushCache, chunkField, fieldReader } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { newRecipe, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { activeFocus, previewTiles, solid, tilePlan, type Tile } from "../src/voxel/residency.js";

function press(r: Recipe, tiles: Map<string,Tile>, s: Stroke) {
  const wanted = new Map<string,Tile>(), over = new Map<string,string>();
  previewTiles(r, tiles, s, wanted, over);
  return { wanted, over };
}

// forge-real-pace.mjs (1a69f1905), quick / wood / tunnel. The trial reads every
// height before the first press. Replay each 25 ms tick before 400 ms, with
// the preceding commit visible (no browser scheduling or skipped ticks).
function cuts() {
  const r = crowded(), top = fieldReader(r).top;
  const lines = Array.from({length: 9}, (_, k): Stroke => ({
    id: r.edits.length + k + 1, op: "dig", radiusMm: 5000,
    pointsMm: Array.from({length: 16}, (_, i) => {
      const x = -21000 + k%6*7000 + i*375, z = k < 6 ? -5000 : 5000;
      return [x, top(x,z), z];
    }),
  }));
  return { r, lines };
}

it("spends fewer fields on the first tunnel and never more on the following presses", () => {
  const { r, lines } = cuts();
  let base = r, tiles = tilePlan(r,[{x:0,z:0}]);
  const before = [47,34,35,12,27,18,33,30,30]; // ace20d3ca
  const after = lines.map(line => {
    const [x,,z] = line.pointsMm[0]!;
    const { wanted } = press(base, tiles, {...line, pointsMm:[line.pointsMm[0]!]});
    expect([...wanted.values()].every(t => solid(t) && t.span === 8)).toBe(true);
    base = {...base, edits:[...base.edits,line]};
    tiles = tilePlan(base,[activeFocus({x:0,z:0},{x:x/1000,z:z/1000,radius:5},undefined,1)]);
    return wanted.size;
  });
  expect(after).toEqual([38,31,32,12,12,18,30,21,17]);
  after.forEach((n,i) => expect(n).toBeLessThanOrEqual(before[i]!));
});

const tile: Tile = { x:0,z:0,cy:0,span:8,edges:[.25,.25,.25,.25] };
const one = new Map([["0,0,0",tile]]);
const brush: Stroke = { id:1,op:"add",radiusMm:5000,pointsMm:[[-4100,4000,-4100]],
  profile:{curve:"round",height:1500,core:35,noise:0,scale:4000} };

it("skips a missed corner but keeps the halo, smoothing reach and a diagonal crossing", () => {
  const r = newRecipe(7);
  expect(press(r,one,brush).wanted.size).toBe(0);
  const touches = (s: Stroke) => press(r,one,s).wanted.has("0,0,0");
  expect(touches({...brush,pointsMm:[[-5200,4000,1000]]})).toBe(true);
  const mixed = new Map([["tile",{...tile,edges:[.5,.25,.25,.25]}]]);
  expect(press(r,mixed,{...brush,pointsMm:[[-5450,4000,1000]]}).wanted.size).toBeGreaterThan(0);
  expect(touches({...brush,op:"smooth",strength:2,pointsMm:[[1000,15400,1000]]})).toBe(true);
  expect(touches({...brush,pointsMm:[[-8000,4000,-8000],[15000,4000,15000]]})).toBe(true);
});

it("a cut crossing a tile face needs both neighbors in the same picture", () => {
  const base = newRecipe(5), r = {...base,terrain:{...base.terrain,heightMm:0,baseMm:4000}};
  const cut:Stroke = {id:1,op:"dig",radiusMm:2000,pointsMm:[[0,4000,4000]]};
  const tiles = new Map([...one,["-1,0,0",{...tile,x:-8}] as const]);
  expect([...press(r,tiles,cut).wanted.keys()].sort()).toEqual(["-1,0,0","0,0,0"]);
  const edge = (world:Recipe,cx:number) => {
    const {positions} = meshChunk(chunkField(world,{cx,cy:0,cz:0}),250);
    const heights = new Set<number>();
    for(let i=0;i<positions.length;i+=3)if(positions[i]===0 && positions[i+2]===4)heights.add(positions[i+1]!);
    return [...heights].sort();
  };
  const carved = {...r,edits:[cut]};
  expect(edge(r,-1)).toEqual([4]);
  expect(edge(carved,0)).toEqual([2]);
  expect(edge(carved,-1)).toEqual(edge(carved,0));
});

it("leaves only proven empty layers out of a full grid replacement, even after Undo", () => {
  const { r, lines } = cuts(), cut = { ...lines[0]!, pointsMm:lines[0]!.pointsMm.slice(0,1) };
  const after = {...r,edits:[...r.edits,cut]}, focus = [{x:0,z:0}];
  const tiles = tilePlan(r,focus), {wanted,over} = press(r,tiles,cut);
  const columns = new Set([...wanted.values()].map(t => [t.x,t.z].join()));
  expect(columns.size).toBe(9);
  const cache = new BrushCache(), read = cache.prepare(after,true,r.edits.length,
    [...wanted.values()].map(t => ({cx:t.x/8,cy:t.cy,cz:t.z/8})));
  let omitted = 0;
  for(const [key,t] of tilePlan(after,focus)){
    if(!columns.has([t.x,t.z].join()))continue;
    const c = {cx:t.x/8,cy:t.cy,cz:t.z/8};
    const full = chunkField(after,c,undefined,undefined,0,true);
    if(!wanted.has(key)){
      expect(full.crosses,key).toBe(false);
      omitted++;
      continue;
    }
    expect(tiles.get(over.get(key)!)?.surface,key).toBe(true);
    const held = read(c);
    expect(Buffer.from(held.values.buffer).equals(Buffer.from(full.values.buffer)),key).toBe(true);
    expect(held.crosses,key).toBe(full.crosses);
  }
  expect(omitted).toBeGreaterThan(0);
  expect(press(r,tiles,cut).wanted).toEqual(wanted);
});

it("keeps the signed-distance margin once, and the normal row on either side of a cave", () => {
  const base = newRecipe(3), old: Stroke[] = Array.from({length: 2000}, (_,i) =>
    ({id:i+1,op:"add",radiusMm:500,pointsMm:[[-24000,1000,-24000]]}));
  const cave: Stroke = {id:2001,op:"dig",radiusMm:1200,pointsMm:[[0,1500,4000],[6000,1500,4000]]};
  const r = {...base,edits:[...old,cave]};
  const cut = (x:number): Stroke => ({id:2002,op:"dig",radiusMm:5000,pointsMm:[[x,4000,4000]]});
  expect(press(r,one,cut(-6250)).wanted.has("0,0,0")).toBe(true);
  expect(press(r,one,cut(-6251)).wanted.size).toBe(0);
  const c = {cx:0,cy:0,cz:0}, cache = new BrushCache();
  for(const s of [cut(-6251),cut(-6250),cut(0),undefined]){
    const next = s ? {...r, edits:[...r.edits,s]} : r;
    const before = chunkField(r,c), full = chunkField(next,c);
    const got = s && !press(r,one,s).wanted.size ? before : cache.prepare(next)(c);
    expect(Buffer.from(got.values.buffer).equals(Buffer.from(full.values.buffer))).toBe(true);
    expect(got.crosses).toBe(full.crosses);
  }
});
