import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { BrushCache, chunkField, columnFrom, contact, fieldReader, type Waves } from "../src/voxel/field.js";
import { profileHeight } from "../src/voxel/profile-height.js";
import { meshChunk } from "../src/voxel/mc.js";
import { LARGE_BOUNDS, normalize, recipeText, type Stroke, type Recipe } from "../src/voxel/recipe.js";
import { layerTools } from "../src/layers-seeds.js";

vi.hoisted(() => vi.stubGlobal("__forgeLayers", true));

const peak: Stroke = { id: 1, op: "add", radiusMm: 4000, pointsMm: [[0,4000,0]],
  profile: { curve: "round", form: "mountain", core: 25, height: 1600, noise: 60, scale: 3000 } };
const wear: Stroke = { id: 2, op: "erode", radiusMm: 3000, pointsMm: [[1500,5000,1000]], strength: 2, pattern: "strata" };
const flat = (seed: number, edits = [peak]) => normalize({ seed, boundsMm: LARGE_BOUNDS, terrain: {heightMm:0}, edits });
const a = 20261108, b = a+1, key = {cx:0,cy:0,cz:0};
const tool = layerTools("?layers=1", () => 0)!;
const hash = (v: string | Uint8Array | Int16Array | Float32Array | Uint32Array | Uint16Array) =>
  createHash("sha256").update(v).digest("hex");
function samples(r: Recipe) {
  const {top} = fieldReader(r);
  return Array.from({length:33}, (_,i) => top(i*250-4000,0));
}
function buffers(r: Recipe) {
  const f = chunkField(r,key), m = meshChunk(f,250);
  return [hash(f.values),hash(f.wear!),hash(m.positions),hash(m.normals),hash(m.wear!),hash(m.indices)];
}

describe("Relief on equal ground", () => {
  it("keeps the original recipe, samples, wear and mesh buffers", () => {
    const source = flat(a,[peak,wear]);
    const bytes = recipeText(source);
    expect(hash(bytes)).toBe("0fc9d0e2837365d63f1c3d9903d17cd5159dcc51c60587e96d5de54909e3b86b");
    const original = buffers(source);
    expect(original).toEqual([
      "7197aa888b70769f94e8cef84b13977dab6aa67119686ca7c4cb111b3b7c1511",
      "2a06435f860c84cde51b9842bcfbb738e932061c8152b3f4a46f514522fb6d31",
      "2ba58ddeb0834a3d3059bc9f956be30848d2ef3c7be96379df8d01bae5352107",
      "8efaead5377685a301d3665a8b844ba8e16b0f07832731226f31ee848741b489",
      "76dcf33cf6e3c0bd4e537fdf7ba657e2024b2f050776e7c66384a4095ae8814b",
      "7aa0ddf088dbf2d81319304a6621cef03a6b5e66fec15527d7df6881696c9b49",
    ]);
    const copy = tool.protect(normalize(JSON.parse(bytes)));
    expect(buffers(copy)).toEqual(original);
    expect(buffers(structuredClone({...copy,seed:b}))).toEqual(original);
    expect(recipeText(source)).toBe(bytes);
    expect(() => recipeText(copy)).toThrow(/unknown key/);
  });

  it("detects another number and preserves the legacy diameter", () => {
    const old = samples(flat(a)), other = samples(flat(b));
    const diff = old.map((v,i) => Math.abs(v-other[i]!));
    expect([diff.filter(Boolean).length, Math.max(...diff)]).toEqual([31,504]);
    const smooth = {...peak,profile:{...peak.profile!,noise:0}};
    expect(samples(flat(a,[smooth]))).toEqual(samples(flat(b,[smooth])));
    const projected = tool.protect(flat(a));
    expect(samples({...projected,seed:b})).toEqual(old);
    const changed = {...projected.edits[0]!, reliefSeed:b};
    expect(samples({...projected,edits:[changed]})).toEqual(other);
  });

  it("makes a choice once per press, including zero, only on request", () => {
    expect(layerTools("")).toBeUndefined();
    expect(layerTools("?layers=0")).toBeUndefined();
    const draw = vi.fn(() => 0), tools = layerTools("?layers=1",draw)!;
    const stroke = tools.begin(peak);
    const r = tools.protect({...flat(a), edits:[stroke]});
    expect(draw).toHaveBeenCalledTimes(1);
    expect(samples({...r,seed:b})).toEqual(samples(flat(0)));
    expect(peak).not.toHaveProperty("reliefSeed");
    expect(() => layerTools("?layers=1",()=>-1)!.begin(peak)).toThrow();
  });

  it("shares a column only for the same relief", () => {
    const waves: Waves = {size:-1,x:0,z:0,warp:0,wide:0,grain:0};
    const hit = contact(peak,250,0)!;
    const r = flat(a);
    const col = (s: Stroke, w?: Waves) => columnFrom(r,s,hit,250,0,w);
    const other = tool.begin(peak);
    expect(col(peak,waves)).not.toEqual(col(other));
    expect(col(other,waves)).toEqual(col(other));
    expect(col(peak,waves)).toEqual(col(peak));
  });

  it("agrees across a broad stroke seam and after cloning", () => {
    const broad = tool.begin({...peak,radiusMm:32000,profile:{...peak.profile!,pitchMm:1000}});
    const edge = (seed:number,dx:number) => {
      const x = dx ? -320000 : 320000;
      const r = normalize({...flat(seed,[]),district:[dx,0],edits:[{...peak,radiusMm:broad.radiusMm,
        profile:broad.profile,pointsMm:[[x,4000,0]]}]});
      const view = structuredClone({...r,edits:[{...broad,pointsMm:r.edits[0]!.pointsMm}]});
      const {top} = fieldReader(view);
      return Array.from({length:33}, (_,i) => top(x,i*250-4000));
    };
    expect(edge(a,0)).toEqual(edge(b,1));
    expect(edge(a,0)).toEqual(edge(0,0));
  });

  it("tells two histories with the same ids apart in the worker cache", () => {
    const cache = new BrushCache();
    for (const n of [0,b,0]) {
      const r = {...flat(a), edits:[{...peak,reliefSeed:n},tool.begin(wear)]};
      const direct = chunkField(r,key);
      const kept = cache.prepare(r)(key);
      expect(hash(kept.values)).toBe(hash(direct.values));
      expect(hash(kept.wear!)).toBe(hash(direct.wear!));
    }
  });
});

it("gives new rock, water and wood brushes their own width of number",()=>{
  const fresh=layerTools("?layers=1",()=>0x1234abcd)!;
  const mark={kind:"river" as const,radius:1000,points:[],falls:{seed:1}};
  expect(fresh.beginMark(mark).falls!.seed).toBe(0xabcd);
  expect(mark.falls.seed).toBe(1);
  expect(fresh.beginMark({kind:"forest",radius:1000,points:[],
    sow:{v:1,seed:1,plants:[["oak",100]]}}).sow!.seed).toBe(0x1234abcd);
  expect(fresh.beginMark({kind:"outcrop",radius:1000,points:[],
    formation:{stone:"granite",density:50,rise:100,seed:1}}).formation!.seed).toBe(0xabcd);
});

it("uses the same grain at near and far detail for four erosion profiles",()=>{
  for (const pattern of ["runoff","strata","gullies","scree"] as const) {
    const erode:Stroke={id:2,op:"erode",radiusMm:4000,pointsMm:[[0,4000,0]],
      strength:2,pattern,profile:{curve:"round",height:400,core:0,noise:50,scale:3000}};
    const prior=flat(a,[peak,erode]);
    const projected=tool.protect(prior);
    const mixed={...projected,edits:[projected.edits[0]!,tool.begin(erode)]};
    const far=profileHeight(mixed,-4,-4,8);
    expect(samples(mixed)).toEqual(Array.from({length:33},(_,i)=>far(i*250-4000,0)));
    expect(samples(mixed)).toEqual(samples({...mixed,seed:b}));
    expect(samples(mixed)).not.toEqual(samples(prior));
  }
});
