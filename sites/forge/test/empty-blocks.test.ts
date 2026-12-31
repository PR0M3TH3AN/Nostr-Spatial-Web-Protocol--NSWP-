import { expect, it, vi } from "vitest";
import { crowded } from "../src/crowded.js";
import { BrushCache, chunkField, fieldReader } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { newRecipe, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { activeFocus, previewTiles, solid, tilePlan, type Tile } from "../src/voxel/residency.js";

// Real work, counted out in full: 6 to 8 s on the desktop with nothing wrong. The limit is only there for a hang.
vi.setConfig({ testTimeout: 60000 });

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

function sameField(actual: ReturnType<typeof chunkField>, plain: ReturnType<typeof chunkField>, name: string) {
  expect(Buffer.from(actual.values.buffer).equals(Buffer.from(plain.values.buffer)),name).toBe(true);
  expect(actual.wear?.byteLength,name).toBe(plain.wear?.byteLength);
  if(plain.wear)expect(Buffer.from(actual.wear!.buffer).equals(Buffer.from(plain.wear.buffer)),name).toBe(true);
  expect(actual.crosses,name).toBe(plain.crosses);
}

// Keep plain replay independent of the indexed worker and compare every
// requested field, including its gradient samples, rather than just vertices.
it.each([1,2,3,4,5,6,7,8,9])("press %i matches plain replay across every requested block", n => {
  const {r,lines}=cuts(), line=lines[n-1]!;
  const base={...r,edits:[...r.edits,...lines.slice(0,n-1)]};
  const [x,,z]=lines[Math.max(0,n-2)]!.pointsMm[0]!;
  const focus=n===1 ? {x:0,z:0} : activeFocus({x:0,z:0},{x:x/1000,z:z/1000,radius:5},undefined,1);
  const tip={...line,pointsMm:[line.pointsMm[0]!]}, next={...base,edits:[...base.edits,tip]};
  const {wanted}=press(base,tilePlan(base,[focus]),tip);
  const batch=[...wanted.values()].map(t=>({cx:t.x/8,cy:t.cy,cz:t.z/8}));
  const read=new BrushCache().prepare(next,true,base.edits.length,batch);
  for(const c of batch)sameField(read(c),chunkField(next,c),JSON.stringify(c));
});

it("keeps the same bytes through Smooth, Flatten, a lift, a peer arriving mid-stroke and Undo", () => {
  const base=newRecipe(7,320), world=(edits:Stroke[]): Recipe => ({
    ...base, boundsMm:[-160000,-128000,-160000,160000,384000,160000], edits,
  });
  const raised:Stroke={...brush,pointsMm:[[-2000,4000,0],[3000,5000,1000]]};
  const smooth:Stroke={...raised,id:2,op:"smooth",strength:3,radiusMm:2200};
  const level:Stroke={...raised,id:3,profile:{...brush.profile!,curve:"level"}};
  const lift:Stroke={...raised,id:4,radiusMm:20000,profile:{...brush.profile!,pitchMm:1000,height:4000}};
  const wear:Stroke={...raised,id:5,op:"erode",strength:2,pattern:"strata",pointsMm:[[1500,8500,1500]]};
  const mine:Stroke={id:7,op:"dig",radiusMm:3000,pointsMm:[[0,7500,0]]};
  const peer:Stroke={...raised,id:6,pointsMm:[[1000,8000,500]]};
  const keys=[-1,0].flatMap(cx=>[0,1].map(cy=>({cx,cy,cz:0})));
  const edits=[raised,smooth,level,lift,wear];
  for(const bytes of [160000,12*1024*1024]){
    const cache=new BrushCache(bytes);
    function check(label:string, list:Stroke[], preview=false) {
      const r=world(list), read=cache.prepare(r,true,preview?edits.length:undefined,preview?keys:undefined,!preview);
      for(const c of keys)sameField(read(c),chunkField(r,c),label+JSON.stringify(c));
      expect(cache.kept).toBeLessThanOrEqual(bytes);
    }
    for(let i=1;i<=edits.length;i++)check("draw "+i,edits.slice(0,i));
    check("held",[...edits,mine],true);
    check("peer",[...edits,peer]);
    check("held again",[...edits,peer,mine],true);
    check("let go",[...edits,peer,mine]);
    check("Undo",[...edits,peer]);
    check("old id, different stroke",[...edits,{...peer,op:"dig"}]);
    check("before lift",edits.slice(0,3));
  }
});

it("keeps the last drawn edit too when the only change is a new press", () => {
  const cache=new BrushCache(), c={cx:0,cy:0,cz:0};
  const r={...newRecipe(5),edits:[{...brush,pointsMm:[[2000,4000,2000]]} as Stroke]};
  const next={...r,edits:[...r.edits,{...r.edits[0]!,id:2}]};
  cache.prepare(r,true,undefined,undefined,true)(c);
  expect(cache.kept).toBe(35**3*2);
  const old=cache.checkpointHits;
  sameField(cache.prepare(next)(c),chunkField(next,c),"one stroke");
  expect(cache.checkpointHits).toBe(old+1);
});

it("uses the restored field for a different stroke immediately after Undo", () => {
  const cache=new BrushCache(), c={cx:0,cy:0,cz:0};
  const raised:Stroke={...brush,pointsMm:[[4000,4000,4000]]};
  const base={...newRecipe(9),edits:[raised]}, cut:Stroke={...raised,id:2,op:"dig"};
  const committed={...base,edits:[raised,cut]};
  for(const r of [base,committed,base])
    sameField(cache.prepare(r,true,undefined,undefined,true)(c),chunkField(r,c),"draw and undo");
  const next={...base,edits:[raised,{...cut,radiusMm:3000}]}, before=cache.checkpointHits;
  sameField(cache.prepare(next)(c),chunkField(next,c),"different cut");
  expect(cache.checkpointHits).toBe(before+1);
});

it("rounds both signs of a half-millimeter tie upward and preserves the fade at the rim", () => {
  const c={cx:0,cy:0,cz:0}, r=newRecipe(5);
  for(const op of ["add","dig"] as const){
    const s:Stroke={id:1,op,radiusMm:2000,pointsMm:[[0,4000,0]],
      profile:{curve:"linear",core:0,height:11,noise:0,scale:4000}};
    const world={...r,terrain:{...r.terrain,baseMm:4000,heightMm:0},edits:[s]};
    const got=chunkField(world,c,undefined,undefined,0,true);
    sameField(got,chunkField(world,c),op);
    // x=1000, y=4000, z=0. The linear weight at half radius is exactly half.
    expect(got.values[5+35*(17+35)]).toBe(op==="add"?-5:6);
  }
});
