import { it, expect } from "vitest";
import * as T from "three";
import { layout, studio, type Mark } from "../src/voxel/studio.js";
import { normalize, stateRoot, recipeText, type Stroke } from "../src/voxel/recipe.js";
import { fieldReader, fieldAt, chunkField } from "../src/voxel/field.js";
import { changedChannels } from "../src/voxel/basins.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { checked } from "../src/library.js";
import { Landscape } from "../src/landscape.js";
import { waterGeometry } from "../src/water.js";
import { Coast } from "../src/coast.js";
import { Weather } from "../src/weather.js";
import { applyMaterial, encodeMaterial, decodeMaterial } from "../src/material-library.js";
import { textures } from "../src/environment.js";
import { collections, original, paint, encodeKit, decodeKit } from "../src/catalog.js";
const base = normalize({ seed: 41, terrain: { heightMm: 0 }, studio: studio() });
const river: Mark = {
  kind: "river",
  points: [
    [-6000, 0, 6200],
    [6000, 0, 5800],
  ],
  radius: 2000,
  natural: true,
};
const crossed = (marks: Mark[]) => applyEdit(base, difference(studio(), layout({ ...studio(), marks })));

it("fills missing ground to the wet bed and agrees on the seam, including walking and undo", async () => {
  const r = crossed([river]),
    read = fieldReader(r);
  expect(read.top(0, 0)).toBe(5650);
  expect(read.top(0, 2000)).toBe(6180);
  expect(read.top(0, 3250)).toBe(4000);
  const legacy = { ...river };
  delete legacy.natural;
  expect(fieldReader(crossed([legacy])).top(0, 0)).toBe(4000);
  for (const cx of [-1, 0]) {
    const {
      origin: [u, v, w],
      values,
      size,
    } = chunkField(r, { cx, cy: 0, cz: 0 });
    for (let y = 3500; y <= 6500; y += 250) {
      const i = -u + size * (y / 250 - v - size * w);
      expect(values[i]).toBe(read(0, y, 0));
      expect(values[i]).toBe(fieldAt(r, 0, y, 0));
    }
  }
  expect(await stateRoot(checked(JSON.parse(recipeText(r))))).toBe(await stateRoot(r));
  expect(await stateRoot(applyEdit(r, difference(r.studio!, studio())))).toBe(await stateRoot(base));
});
it("follows the last crossing even after duplicate strokes and ignores nearby shoulders", () => {
  const low: Mark = {
    ...river,
    points: [
      [0, -4500, 3000],
      [0, 4500, 3000],
    ],
  };
  const a = crossed([river, low]),
    b = crossed([river, low, river]);
  expect(fieldReader(a).top(0, 0)).toBe(2650);
  expect(fieldReader(a).top(2250, 0)).toBe(5575);
  expect(fieldReader(b).top(0, 0)).toBe(5650);
  expect(changedChannels(a, b)).toHaveLength(1);
  expect(changedChannels(b, crossed([low, river, river])).length).toBeGreaterThan(0);
});
it("accepts a world-sized brush and separates erosion geometry from paint", () => {
  const stroke: Stroke = { op: "erode", id: 1, pattern: "runoff", strength: 1, radiusMm: 80000, pointsMm: [[0, 4000, 0]] };
  const legacy = chunkField(checked(applyEdit(base, { stroke })), { cx: 0, cy: 0, cz: 0 });
  const fresh = chunkField(checked(applyEdit(base, { stroke: { ...stroke, shapeOnly: true } })), { cx: 0, cy: 0, cz: 0 });
  expect(fresh.values.every((v, i) => v === legacy.values[i])).toBe(true);
  expect(legacy.wear?.some((v) => v > 0)).toBe(true);
  expect(fresh.wear).toBeUndefined();
  expect(() => checked({ ...base, edits: [{ ...stroke, shapeOnly: "yes" }] })).toThrow();
});
it("leaves the middle of a still pond clear of bank fade", () => {
  const l = new Landscape();
  l.compile({ ...studio(), marks: [{ kind: "pond", natural: true, radius: 5000, points: [[0, 0, 4000]] }] }, [], () => true);
  const g = waterGeometry(l);
  const pos = g.getAttribute("position"),
    bank = g.getAttribute("shore");
  let found = false;
  const indices = g.index!.array;
  for (let i = 0; i < indices.length; i += 6) {
    if (pos.getX(indices[i]) <= 0 && pos.getX(indices[i + 2]) >= 0 && pos.getZ(indices[i]) === 0) {
      found = true;
      for (let k = 0; k < 6; k++) expect(bank.getX(indices[i + k])).toBeLessThan(0.65);
    }
  }
  expect(found).toBe(true);
  g.dispose();
});

it("samples the sea once per horizontal cell and only resamples touched columns", () => {
  const l = new Landscape(),
    g = new T.Group(),
    coast = new Coast(g);
  l.compile({ ...studio(), sea: 4100 }, [], () => true);
  let reads = 0;
  const bed = (x: number) => {
    reads++;
    return x < 0 ? 4150 : 3000;
  };
  coast.update(l, bed);
  expect(reads).toBe(128 * 128);
  expect(coast.data.byteLength).toBe(65536);
  expect(coast.data[4 * 63 + 1]).toBe(0);
  expect(coast.data[4 * 64 + 1]).toBe(16);
  expect(coast.data[4 * 65 + 1]).toBe(32);
  coast.update(l, bed, {}, ["0,0,0", "0,1,0"]);
  expect(reads).toBe(128 * 128 + 256);
  coast.update(l, bed, { scatter: 100 }, []);
  expect(g.children.length).toBe(1);
  coast.update(l, bed, {}, []);
  expect(g.children[0].visible).toBe(false);
});
it("round trips the library patterns and applies only the target material", async () => {
  const base = paint({ ...original, finishes: { soil: { color: 123 } } });
  for (const pattern of textures) {
    const layer = {
      pattern,
      color: 0xb18d33,
      tint: 0xffbc4f,
      contrast: 72,
      warp: 28,
      seed: 32,
      rotate: 90,
      octave: 52,
      rough: 52,
    };
    const tile = "ab".repeat(128);
    const code = await encodeMaterial({ name: "Amber", layer, tile });
    expect(code.length).toBeLessThan(pattern === "image" ? 540 : 280);
    const m = await decodeMaterial(code);
    expect(m.layer).toEqual(layer);
    expect(m.tile).toBe(pattern === "image" ? tile : undefined);
    applyMaterial(base, "rock", m);
    expect(base.finishes?.soil).toEqual({ color: 123 });
    await expect(decodeMaterial(code.replace("Amber", "Other"))).rejects.toThrow();
  }
  expect(() =>
    applyMaterial(base, "grass", { name: "Other", layer: { pattern: "image", color: 0 }, tile: "0".repeat(256) }),
  ).toThrow();
  await expect(encodeMaterial({ name: "Bad", layer: { color: 0, warp: 101 } })).rejects.toThrow();
});
const climate = { kind: "Snow" as const, amount: 80, channel: 3, sound: 40 };
it("replays weather and oriented decals, verifies bounds and shares climate in kits", async () => {
  const decals = [
    { kind: "Crack" as const, x: 0, y: 4000, z: 0, size: 1100, angle: 120, normal: [1000, 0, 0] as [number, number, number] },
  ];
  const scene = layout({ ...studio(), decals, climate });
  const r = applyEdit(base, difference(studio(), scene));
  expect(r.studio?.decals).toEqual(decals);
  expect(r.studio?.climate).toEqual(climate);
  expect(await stateRoot(applyEdit(r, difference(scene, studio())))).toBe(await stateRoot(base));
  expect(() => layout({ ...scene, decals: [{ ...decals[0], normal: [1, 0, 0] }] })).toThrow();
  expect(() => layout({ ...scene, climate: { ...climate, channel: 17 } })).toThrow();
  const kit = { ...collections[0], climate, paint: { ...original, waterFX: { scatter: 60, clarity: 20, reach: 75, edge: 50 } } };
  expect(await decodeKit(await encodeKit(kit))).toEqual(kit);
});
it("reuses one weather batch and suppresses it under cover, in overview and with reduced motion", () => {
  const scene = new T.Scene(),
    weather = new Weather(scene);
  const theme = { motion: true };
  const kit = { head: new T.Vector3(), controls: { theme }, audio: { context: null } };
  let roof = false;
  const block = { wind: { vector: { value: new T.Vector4() } }, clear: () => !roof, soil: () => 0 };
  function update(hidden = false) {
    weather.update(kit as never, 0.25, climate, block as never, hidden, 0);
    return scene.children[0].visible;
  }
  expect(update()).toBe(true);
  expect(weather.fog).toBeGreaterThan(0);
  roof = true;
  expect(update()).toBe(false);
  roof = false;
  expect(update(true)).toBe(false);
  expect(weather.fog).toBeGreaterThan(0);
  for(const kind of ["Snow","Rain","Dust","Ash","Fog"] as const){
    const w={...climate,kind,fog:70};
    weather.update(kit as never,.25,w,block as never,true,0);
    expect(weather.fog).toBeCloseTo(.117*.7);
    weather.update(kit as never,.25,{...w,fog:0},block as never,false,0);
    expect(weather.fog).toBe(0);
    expect(layout({...studio(),climate:w}).climate).toEqual(w);
    expect(()=>layout({...studio(),climate:{...w,fog:101}})).toThrow();
  }
  theme.motion = false;
  expect(update()).toBe(false);
  theme.motion = true;
  expect(update()).toBe(true);
  expect(scene.children.length).toBe(1);
});

it("grades a steep reach into the shared bed and shares corners down the sloping cascade",()=>{
  const m:Mark={...river,points:[[-1000,0,6000],[1000,0,3500]]};
  const l=new Landscape(),recipe=crossed([m]);
  l.compile(recipe.studio!,[],()=>true);
  const ys=Array.from({length:8},(_,i)=>l.level(-875+i*250,0));
  expect(new Set(ys).size).toBe(8);
  expect(fieldReader(recipe).top(0,0)).toBe(4400);
  const legacy={...m};
  delete legacy.natural;
  expect(fieldReader(crossed([legacy])).top(0,0)).toBe(4400);
  const g=waterGeometry(l),p=g.getAttribute("position"), samples=new Map<number,number>();
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)!==0 || Math.abs(p.getX(i))>.75)continue;
    const x=p.getX(i);
    if(samples.has(x))expect(p.getY(i)).toBeCloseTo(samples.get(x)!,4);
    samples.set(x,p.getY(i));
  }
  expect(samples.size).toBe(7);
  g.dispose();
});

it("gives a puddle no surf: small or shallow water counts as far from land, and every larger water keeps its shore",()=>{
  const plan=(marks:Mark[])=>{const l=new Landscape();l.compile({...studio(),marks},[],()=>true);return l;};
  const pond=(x:number,radius:number):Mark=>({kind:"pond",natural:true,after:0,points:[[x,0,4000]],radius,depth:900});
  const read=(marks:Mark[],deep:number)=>{
    const c=new Coast(new T.Group());
    c.update(plan(marks),()=>4000-deep);
    return (x:number,z:number)=>c.data[4*(Math.floor((x+32000)/500)+128*Math.floor((z+32000)/500))+1];
  };
  // A lake eight metres wide beside a puddle of two and a half.
  const both=read([pond(-12000,4000),pond(12000,1250)],900);
  expect(both(12000,0)).toBe(255);
  expect(both(-12000,0)).toBeLessThan(200);
  expect(both(-15500,0)).toBeGreaterThan(0);
  expect(both(-15500,0)).toBeLessThan(60);
  // The same lake with ten centimetres of water in it.
  expect(read([pond(-12000,4000)],100)(-12000,0)).toBe(255);
  expect(read([pond(-12000,4000)],400)(-15500,0)).toBeLessThan(60);
});
