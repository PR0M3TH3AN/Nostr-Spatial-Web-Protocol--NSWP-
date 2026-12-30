import { expect, it } from "vitest";
import { probeTracer } from "../src/probe-solve.js";
import { roomBoxes } from "../src/room-bounce.js";
import { bakeShares, boxTracer, lampHousing, shapeTracer, sharePitch, shareRows, type ShareShapes, tubeOf } from "../src/room-share-bake.js";
import { composeLight, fieldAt, litLow, litSpan } from "../src/room-lit-bake.js";
import { ballFaces } from "../src/room-near.js";
import { flickerAt } from "../src/room-light.js";
import { H, SITES, W } from "../src/probe-grid.js";
import { roomPitch, type RoomLamp } from "../src/room-depth.js";
import { glintOpening } from "../src/place-glint.js";

type V = [number, number, number];
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => [x, y, z, w, h, d, 1, 0];
/** The twelve triangles of a box by its corners. */
const solid = (lo: V, hi: V) => {
  const out: number[] = [], at = (i: number) => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
  for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) for (const i of [a, b, c, a, c, d]) out.push(...at(i!));
  return out;
};
// A room of 3 x 2.4 x 3 metres with a panel 6 mm thick on one wall, and a table: a top and four thin legs.
const shell = [box(0, -.1, 0, 1.7, .1, 1.7), box(0, 2.5, 0, 1.7, .1, 1.7), box(-1.6, 1.2, 0, .1, 1.3, 1.7), box(1.6, 1.2, 0, .1, 1.3, 1.7), box(0, 1.2, -1.6, 1.7, 1.3, .1), box(0, 1.2, 1.6, 1.7, 1.3, .1),
  box(-1.497, 1.2, .5, .003, .3, .3)].flat();
const table = [...solid([-.4, .7, -.3], [.4, .74, .3]), ...[[-.4, -.3], [.36, -.3], [-.4, .26], [.36, .26]].flatMap(([x, z]) => solid([x!, 0, z!], [x! + .04, .7, z! + .04]))];
const shapes: ShareShapes = { triangles: Float32Array.from(table), starts: [0], origins: [[0, 0, 0]] };
const lamp: RoomLamp = [.9, 2.1, 0, 8], boxes = Float32Array.from(shell), trace = probeTracer(roomBoxes(boxes), true);
const min: V = [-1.6, -.1, -1.6], max: V = [1.6, 2.5, 1.6], size: [number, number] = [143, 75];
const baked = bakeShares(min, max, [lamp], boxes, shapes, roomBoxes(boxes), size);

/** What the vertex and the fragment shader do, in room-mask.ts. */
function read(data: Uint8Array, shift: number, p: V, dir: number, channel = 0) {
  const [w, h] = size, cell = (i: number) => baked.data.subarray(4 * i, 4 * i + 4), axis = dir >> 1;
  const id = cell(dir * shareRows + Math.round((p[axis]! - min[axis]!) * 100))[0]!;
  if (!id) return undefined;
  const [at, of, from, wide] = [0, 1, 2, 3].map(k => cell(6 * shareRows + 4 * (id - 1) + k)) as [Uint8Array, Uint8Array, Uint8Array, Uint8Array], two = (b: Uint8Array, i: number) => 256 * b[i]! + b[i + 1]!;
  const t = [p[(axis + 1) % 3]! / sharePitch - two(from, 0) + 32768, p[(axis + 2) % 3]! / sharePitch - two(from, 2) + 32768];
  if (t[0]! < .5 || t[1]! < .5 || t[0]! > two(wide, 0) - .5 || t[1]! > two(wide, 2) - .5) return undefined;
  let x = two(at, 0) + t[0]!, y = two(at, 2) + t[1]!, z = two(of, 0) + shift;
  if (of[2]) { const i = Math.floor(t[0]! / (w - 2)), j = Math.floor(t[1]! / (h - 2)); x = t[0]! - i * (w - 2) + 1; y = t[1]! - j * (h - 2) + 1; z += i + j * of[2]; }
  let sum = 0;
  for (let m = 0; m < 4; m++) {
    const i = Math.floor(x - .5) + (m & 1), j = Math.floor(y - .5) + (m >> 1), f = x - .5 - Math.floor(x - .5), g = y - .5 - Math.floor(y - .5);
    sum += (m & 1 ? f : 1 - f) * (m >> 1 ? g : 1 - g) * data[4 * (i + w * (j + h * z)) + channel]!;
  }
  return sum / 255;
}

it("finds the same boxes in the way as the live light does", () => {
  const some = Array.from({ length: 60 }, (_, i) => ({ x: Math.sin(i * 7) * 3, y: Math.cos(i * 5) * 2, z: Math.sin(i * 3 + 1) * 3, w: .1 + i % 5 * .1, h: .1 + i % 3 * .2, d: .1 + i % 4 * .1, c: Math.cos(i), s: Math.sin(i), tint: [0, 0, 0] as V }));
  const one = boxTracer(some), other = probeTracer(some, true);
  let seed = 7, hits = 0;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
  for (let i = 0; i < 4000; i++) {
    const o = [rnd() * 4, rnd() * 3, rnd() * 4], d = i % 50 ? [rnd(), rnd(), rnd()] : [0, 1, 0], l = Math.hypot(...d), t = 5 + rnd() * 4;
    const seen = !!other(o[0]!, o[1]!, o[2]!, d[0]! / l, d[1]! / l, d[2]! / l, t).box;
    hits += +seen;
    expect(one(o[0]!, o[1]!, o[2]!, d[0]! / l, d[1]! / l, d[2]! / l, t)).toBe(seen);
  }
  expect(hits).toBeGreaterThan(400);
});

it("finds the same obstacles as a look at every triangle", () => {
  const tree = shapeTracer(shapes.triangles), one = (i: number) => shapeTracer(shapes.triangles.subarray(9 * i, 9 * i + 9)), all = Array.from({ length: table.length / 9 }, (_, i) => one(i));
  let seed = 3, hits = 0;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 2000; i++) {
    const d = [rnd() - .5, rnd() - .5, rnd() - .5], n = Math.hypot(...d), ray = [2 * rnd() - 1, 1.5 * rnd(), 2 * rnd() - 1, d[0]! / n, d[1]! / n, d[2]! / n, 2 * rnd()] as const;
    const said = tree(...ray);
    if (said) hits++;
    expect(said).toBe(all.some(f => f(...ray)));
  }
  expect(hits).toBeGreaterThan(100);
});

it("puts a table's own shadow on the floor, not that of the box around it", () => {
  const floor = (x: number, z: number) => read(baked.data, 0, [x, 0, z], 2)!;
  // In the open, and under the middle of the top as the lamp sees it.
  expect(floor(.9, 1.2)).toBe(1);
  expect(floor(-.4, 0)).toBe(0);
  // Under the edge nearest to the lamp there is light between the legs. A box would have shut it out.
  expect(floor(.2, 0)).toBe(1);
  // Right behind a leg there isn't.
  expect(floor(.345, -.28)).toBeLessThan(.2);
});

it("takes a thin panel and the wall behind it as one sheet, whichever lies in front", () => {
  expect(read(baked.data, 0, [-1.5, 2, -.8], 0)).toBe(1);
  expect(read(baked.data, 0, [-1.494, 1.2, .5], 0)).toBe(1);
  // No face looks this way in the middle of the room.
  expect(read(baked.data, 0, [0, 1, 0], 0)).toBeUndefined();
});

it("keeps furniture's own cells lit towards the lamp and dark under the top", () => {
  const [m] = baked.models, at = (x: number, y: number, z: number) => {
    const c = [(x - m!.min[0]) / sharePitch, (y - m!.min[1]) / sharePitch, (z - m!.min[2]) / sharePitch].map(Math.floor), q = m!.turned ? [c[1]!, c[0]!, c[2]!] : [c[1]!, c[2]!, c[0]!];
    return baked.data[4 * (q[0]! + size[0] * (q[1]! + size[1] * (q[2]! + m!.z)))]! / 255;
  };
  expect(baked.models).toHaveLength(1);
  expect(at(0, .76, 0)).toBe(1);
  expect(at(0, .68, 0)).toBe(0);
});

it("works out a lamp's light on a wall to a few parts in a hundred, and leaves out one that is off", () => {
  const flux = new Uint8Array(28 * SITES), lit = composeLight(baked.keep, { lit: 1, lamps: [{ at: [lamp[0], lamp[1], lamp[2]], range: lamp[3], rgb: [6, 3, 1.5] }], flux, origin: [0, 1.2, 0] });
  expect(lit.slices).toBe(2 * baked.sheetSlices);
  for (const [x, z] of [[.9, 1.2], [-1.2, -1.2], [.2, 0]] as const) {
    const d = Math.hypot(lamp[0] - x, lamp[1], lamp[2] - z), want = 2.1 / d / (d * d) * (1 - (d / 8) ** 4) ** 2;
    [6, 3, 1.5].forEach((power, c) => expect(Math.abs(litLow * (2 ** (litSpan * read(lit.data, -1, [x, 0, z], 2, c)!) - 1) / (power * want) - 1)).toBeLessThan(.05));
  }
  const off = composeLight(baked.keep, { lit: 2, lamps: [undefined], flux, origin: [0, 1.2, 0] });
  expect(read(off.data, -1, [.9, 0, 1.2], 2)!).toBeLessThan(.005);
});

it("lets a long bulb shine from its whole length, and leaves a longer one a point", () => {
  const bulb = [[.9, 2.4, -.55, .9, 2.4, .55]];
  expect(tubeOf(lamp, bulb)).toEqual([0, 0, .55]);
  expect(tubeOf(lamp, [[.9, 2.4, -1.2, .9, 2.4, 1.2]])).toBeUndefined();
  expect(tubeOf([-.9, 2.1, 0], bulb)).toBeUndefined();
  const long = bakeShares(min, max, [lamp], boxes, { ...shapes, tubes: bulb }, roomBoxes(boxes), size);
  // Under the table's end the edge of its shadow is wide along the bulb. Beside it, across the bulb, it stays narrow.
  const part = (b: typeof baked, p: V) => { const v = read(b.data, 0, p, 2)!; return v > .1 && v < .9; };
  const wide = (b: typeof baked, along: boolean) => { let n = 0; for (let t = -1.4; t < 1.4; t += .02) if (part(b, along ? [-.2, 0, t] : [t, 0, 0])) n++; return n; };
  expect(wide(long, true)).toBeGreaterThan(2 * wide(baked, true));
  expect(wide(long, false)).toBeLessThan(wide(long, true));
  // The wall beside it is lit along the bulb, and less hot at the middle.
  const flux = new Uint8Array(28 * SITES), on = { at: [.9, 2.1, 0] as V, range: 8, rgb: [6, 3, 1.5] as V }, value = (l: object, z: number) => read(composeLight(long.keep, { lit: 1, lamps: [{ ...on, ...l }], flux, origin: [0, 1.2, 0] }).data, -1, [1.5, 2.1, z], 1)!;
  expect(value({ half: [0, 0, .55] }, 0)).toBeLessThan(value({}, 0));
});

it("reads the field of bounced light as the shader does", () => {
  const flux = new Uint8Array(28 * SITES), slab = 4 * SITES, out = [0, 0, 0, 0];
  // Every site open all round and equally bright upwards.
  for (let i = 0; i < SITES; i++) { flux.set([128, 64, 32, 255], 2 * slab + 4 * i); flux.set([255, 127, 255, 127], 6 * slab + 4 * i); }
  fieldAt(flux, [0, 0, 0], [.1, -.2, .3], 2, out);
  expect(out.map(v => Math.round(255 * v))).toEqual([128, 64, 32, 255]);
  // Out of the field there is nothing to say.
  fieldAt(flux, [0, 0, 0], [W * roomPitch, 0, 0], 2, out);
  expect(out).toEqual([0, 0, 0, 0]);
  expect(H).toBe(6);
});

it("draws only the faces of the lamp's cube that a moving thing can show in", () => {
  expect(ballFaces(3, 0, 0, .3)).toBe(1);
  expect(ballFaces(0, -2, 0, .3)).toBe(1 << 3);
  // On the line between two faces, and round the lamp itself.
  expect(ballFaces(2, 0, 2, .3)).toBe(1 | 1 << 4);
  expect(ballFaces(0, .1, 0, 1)).toBe(63);
});

it("never quite puts a flickering lamp out", () => {
  expect(flickerAt("maz", 0)).toBe(1);
  expect(flickerAt("maz", 100)).toBe(.02);
  expect(flickerAt("maz", 250)).toBeCloseTo(25 / 12);
  expect(lampHousing).toBeGreaterThan(.3);
});

it("gives a lamp in a block of glass the light and the gleam it has without one, and a cap over it still shades", () => {
  const glass = box(lamp[0], lamp[1] - .05, lamp[2], .13, .185, .13), cap = box(lamp[0], lamp[1] + .2, lamp[2], .21, .05, .21), base = box(lamp[0], lamp[1] - .29, lamp[2], .19, .055, .19);
  const lit = (...more: number[][]) => { const all = Float32Array.from([...shell, ...more.flat()]); return Buffer.from(bakeShares(min, max, [lamp], all, shapes, roomBoxes(all), size).data); };
  expect(lit(glass).equals(lit())).toBe(true);
  expect(lit(base).equals(lit())).toBe(false);
  const outside: V = [3, 1.2, 0], way = (...more: number[][]) => glintOpening(roomBoxes([...more, box(5, 1, 0, .1, 1, 1)].flat()), outside, min, max, [-3, -.6, 0]);
  expect(way()).toBeDefined();
  expect(way(box(3, 1.15, 0, .13, .185, .13))).toEqual(way());
  expect(way(box(2.4, 1.1, 0, .05, .4, .4))).toBeUndefined();
});
