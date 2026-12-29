// World format 51: everything stands at any height the ground of a tall map has. One of each kind of thing is put on ground at 200 m
// and at -60 m. Until 29 December 2026 only building pieces, lamps, water and outcrops could stand there.
import { describe, expect, it } from "vitest";
import { formatNeeded, normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { site, type Site } from "../src/fx-data.js";
import { assetId } from "../src/studio-assets.js";
import { seat } from "../src/agent-camp.js";
import { beyondUsual } from "../src/heights.js";

const T = 160000, id = "0123456789ab", chair = assetId(seat);
/** Flat ground at this height on a map whose ground may lie from -128 to 384 m. */
const tall = (y: number, s: object = {}) => ({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: y, heightMm: 0 }, studio: { ...studio(), ...s },
  edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[120000, y, 120000]], profile: { curve: "linear", core: 0, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } }] }) as unknown as Recipe;
const plain = (s: object) => ({ seed: 4, studio: { ...studio(), ...s } }) as unknown as Recipe;
const effect = (kind: Site["kind"], y: number) => ({ effects: [{ ...site(kind), y }] });
const model = (y: number, more = {}) => ({ models: [{ hash: chair, model: seat, poses: [{ x: 0, y, z: 0, yaw: 0, scale: 100, ...more }] }] });
const volume = (y: number, more = {}) => ({ zones: [{ id, kind: "boundary", x: 0, y, z: 0, w: 2000, h: 2000, d: 2000, yaw: 0, channel: 1, ...more }] });
const decal = (y: number) => ({ decals: [{ kind: "Crack", x: 0, y, z: 0, angle: 0, size: 800, normal: [0, 1000, 0] }] });
const sign = (y: number) => ({ signs: [{ id, x: 0, y, z: 0, yaw: 0, tilt: 0, width: 1000, color: 0, text: "Hi", next: "", font: "serif", style: "Plaque", action: "none", channel: 1 }] });
const arrival = (y: number) => ({ entities: [{ id: "main-entrance", kind: "spawn", x: 0, z: 4000, yaw: 0, floor: y }] });
const effects = ["Emitter", "Paint", "Crate", "Gate", "Lift", "Gust", "Mask", "Probe", "Glass", "Lamp", "Sound", "Valve", "Cable"] as const;

/** Kept with a height of their own, and stopped at 24 m before format 51. */
const now: Record<string, (y: number) => object> = {
  model, "model that is lifted": (y) => model(y, { liftMm: 5000 }),
  "model one can push": (y) => ({ ...model(y), effects: [{ ...site("Crate"), y, studioBody: { hash: chair, copy: 0 } }] }),
  ...Object.fromEntries(effects.map((k) => ["effect " + k, (y: number) => effect(k, y)])),
  decal, sign, volume, "door to another world": (y) => volume(y, { kind: "bitportal", h: 3000, d: 500, level: "grove" }), entrance: arrival,
};
/** Could stand there before, and say the same format as before. */
const before: Record<string, [(y: number) => object, number]> = {
  lamp: [(y) => ({ lights: [{ x: 0, y: y + 2000, z: 0, color: 0xffffff, power: 50, range: 8000 }] }), 5],
  room: [(y) => ({ blocks: [{ type: "room", x: 0, y: y + 300, z: 0, w: 5000, h: 3000, d: 5000, finish: "gray", thickness: 200 }] }), 5],
  pond: [(y) => ({ marks: [{ kind: "pond", radius: 2000, points: [[0, 0, y]] }] }), 49],
  outcrop: [(y) => ({ marks: [{ kind: "outcrop", radius: 2000, points: [[0, 0, y]], formation: { stone: "granite", rise: 100, density: 50, seed: 1 } }] }), 27],
  sea: [(y) => ({ sea: y }), 49],
  // These say no height of their own. They lie on the ground, wherever it is.
  plant: [() => ({ plants: [{ kind: "oak", x: 0, z: 0 }] }), 5], grass: [() => ({ marks: [{ kind: "grass", radius: 2000, points: [[0, 0, 0]] }] }), 5],
  road: [() => ({ marks: [{ kind: "road", radius: 2000, points: [[0, 0, 0], [4000, 0, 0]], road: { surface: "asphalt", line: "None", walk: 0 } }] }), 5],
};

describe.each([200000, -60000])("on ground at %i mm", (y) => {
  it.each(Object.entries(now))("%s", (_, put) => {
    const r = normalize(tall(y, put(y)));
    expect(r.format).toBe(51);
    // Reading it again changes nothing.
    expect(recipeText(JSON.parse(recipeText(r)))).toBe(recipeText(r));
    expect(r.studio).toMatchObject(put(y).hasOwnProperty("effects") && "models" in put(y) ? { models: [{ poses: [{ y }] }] } : put(y));
  });
  it.each(Object.entries(before))("%s, as before", (_, [put, format]) => { expect(normalize(tall(y, put(y))).format).toBe(format); });
});

it("says 51 only from the first millimetre older Forges refuse", () => {
  const format = (s: object) => normalize(tall(0, s)).format;
  for (const put of [model, decal, sign, arrival, (y: number) => effect("Emitter", y)])
    expect([format(put(24000)), format(put(-8000)), format(put(24001)), format(put(-8001))].map((f) => f === 51)).toEqual([false, false, true, true]);
  // The top of a volume counts.
  expect([format(volume(22000)), format(volume(22001)), format(volume(-8001))].map((f) => f === 51)).toEqual([false, true, true]);
  expect(beyondUsual(undefined)).toBeUndefined();
});

it("says 51 also where something else in the world has a number of its own", () => {
  const s = { ...model(200000), marks: [{ kind: "pond", radius: 2000, points: [[0, 0, 200000]] }], effects: [{ ...site("Emitter"), own: 1 }] };
  expect(normalize(tall(200000, s)).format).toBe(51);
});

it("says 51 for a miniature that needs it, whatever else in the world has a number of its own", () => {
  const backdrop = { source: { format: 51 } };
  for (const more of [{}, { sea: 200000 }, { effects: [{ ...site("Emitter"), own: 1 }] }])
    expect(formatNeeded({ ...studio(), ...more, backdrop } as unknown as Studio)).toBe(51);
  // What a miniature needed before keeps its number.
  expect(formatNeeded({ ...studio(), sea: 200000, backdrop: { source: { format: 48 } } } as unknown as Studio)).toBe(48);
});

it("keeps to the ends of a tall map, and to 24 m on every other one", () => {
  for (const put of Object.values(now)) {
    expect(() => normalize(tall(0, put(384001)))).toThrow();
    expect(() => normalize(tall(0, put(-128001)))).toThrow();
    expect(() => normalize(plain(put(24001)))).toThrow();
    expect(() => normalize(plain(put(-8001)))).toThrow();
    expect(normalize(plain(put(1000))).format ?? 0).toBeLessThan(47);
  }
});

it("a world with characters says 50, and 51 where something stands as high as only that lets it", () => {
  const cast = [{ id: 1, who: "dog", mode: "stay", x: 0, y: 200000, z: 0, turn: 0, size: 100, ring: 3000 }];
  expect(normalize(tall(200000, { cast })).format).toBe(50);
  expect(normalize(tall(200000, { cast, ...model(200000) })).format).toBe(51);
  for (const format of [50, 51]) expect(formatNeeded({ ...studio(), cast, backdrop: { source: { format } } } as unknown as Studio)).toBe(format);
});

it("a world with a drawn arch says 52, also with something high up in it: whoever reads 52 reads 51", () => {
  const arch = { blocks: [{ doorTop: { kind: "round" } }] }, high = (more: object) => formatNeeded({ ...studio(), ...more } as unknown as Studio);
  expect([high(arch), high({ ...arch, ...model(200000) }), high({ ...arch, backdrop: { source: { format: 51 } } }), high({ ...model(200000), backdrop: { source: { format: 52 } } })]).toEqual([52, 52, 52, 52]);
  expect(high(model(200000))).toBe(51);
});
