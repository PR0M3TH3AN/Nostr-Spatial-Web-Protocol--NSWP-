import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { beforeAll, expect, it, vi } from "vitest";
import type { PlaceJob } from "../src/place-bake.js";
import type { PlaceFile } from "../src/place-file.js";
import { roomStride, type RoomXYZ } from "../src/room-depth.js";

let job: PlaceJob, built: PlaceFile, evening: PlaceFile;
beforeAll(async () => {
  vi.stubGlobal("__questTour", true);
  vi.stubGlobal("location", { pathname: "/", search: "?tour=guard", href: "https://forge.invalid/?tour=guard" });
  const { readPlace } = await import("../src/place-file.js"), light = (mood: string) => readPlace(gunzipSync(readFileSync(new URL(`../places/guard-${mood}.light`, import.meta.url))));
  [built, evening] = [light("built"), light("evening")];
  job = await (await import("../bake-place-scene.js")).guardPlace();
}, 120000);

it("keeps the light of the bunker as it is built today", async () => {
  const { placeKey } = await import("../src/place-file.js"), key = placeKey(job);
  // Not so? Then the bunker, a lamp or its furniture has changed: node --import tsx sites/forge/bake-place.ts
  expect(built.book.key).toBe(key);
  expect(evening.book.key).toBe(key);
  expect(job.lamps.filter((l) => !l.cone && !l.sun)).toHaveLength(24);
  expect(built.book.rooms).toHaveLength(13);
});

it("has light on every wall that one can see", () => {
  const { book, walls } = built, [W, H] = book.walls;
  const boxes = Array.from({ length: job.boxes.length / roomStride }, (_, i) => {
    const b = job.boxes.subarray(i * roomStride, (i + 1) * roomStride), c = Math.abs(b[6]!), s = Math.abs(b[7]!);
    if (Math.min(c, s) > 1e-4) return undefined;
    const h = c > s ? [b[3]!, b[4]!, b[5]!] : [b[5]!, b[4]!, b[3]!];
    return { lo: h.map((v, k) => b[k]! - v), hi: h.map((v, k) => b[k]! + v) };
  });
  let seen = 0, dark = 0, missing = 0;
  book.rooms.forEach((r, room) => {
    const near = boxes.filter((b) => b && b.lo.every((v, k) => v <= r.max[k]! && b.hi[k]! >= r.min[k]!));
    near.forEach((b) => {
      for (let dir = 0; dir < 6; dir++) {
        const a = dir >> 1, u = (a + 1) % 3, v = (a + 2) % 3, sign = dir & 1 ? -1 : 1, face = sign > 0 ? b!.hi[a]! : b!.lo[a]!, inside = (p: number[]) => p.every((c, k) => c >= r.min[k]! && c <= r.max[k]!);
        const middle = [0, 0, 0]; middle[a] = face + sign * .01; middle[u] = (b!.lo[u]! + b!.hi[u]!) / 2; middle[v] = (b!.lo[v]! + b!.hi[v]!) / 2;
        if (!inside(middle)) continue;
        const at = (s: (typeof book.sheets)[number], p: number[]) => { const t = [p[u]! / r.pitch, p[v]! / r.pitch]; if (s.turned) t.reverse(); return [t[0]! - s.u0, t[1]! - s.v0] as const; };
        const sheet = book.sheets.find((s) => { if (s.room !== room || s.dir !== dir || !s.offsets.some((o) => Math.abs(o - face) < .001)) return false; const [x, y] = at(s, middle); return x > .4 && y > .4 && x < s.w - .4 && y < s.h - .4; });
        for (let n = 0; n < 9; n++) {
          const p = [0, 0, 0]; p[a] = face + sign * .005; p[u] = b!.lo[u]! + (b!.hi[u]! - b!.lo[u]!) * (.1 + .4 * (n % 3)); p[v] = b!.lo[v]! + (b!.hi[v]! - b!.lo[v]!) * (.1 + .4 * Math.floor(n / 3));
          if (!inside(p) || near.some((q) => q !== b && p.every((c, k) => c > q!.lo[k]! - 1e-5 && c < q!.hi[k]! + 1e-5))) continue;
          seen++;
          if (!sheet) { missing++; continue; }
          const [x, y] = at(sheet, p);
          if (!walls[4 * (sheet.x + Math.floor(x) + W * (sheet.y + Math.floor(y) + H * sheet.layer))]) dark++;
        }
      }
    });
  });
  expect(seen).toBeGreaterThan(8000);
  expect(dark).toBe(0);
  // What isn't in the picture is drawn with the light of the air before it.
  expect(missing / seen).toBeLessThan(.02);
});

it("writes a place's light down and reads it back the same", async () => {
  const { readPlace, writePlace, shelve, pile } = await import("../src/place-file.js"), again = readPlace(writePlace(evening));
  expect(again.book).toEqual(evening.book);
  for (const part of ["walls", "furniture", "air"] as const) expect(Buffer.compare(again[part], evening[part])).toBe(0);
  expect(() => readPlace(writePlace(evening).subarray(0, 5_000_000))).toThrow("cut short");
  // Nothing lies over anything else.
  const flat = [[10, 4], [6, 9], [30, 2], [7, 7], [31, 9], [12, 12]].map(([w, h]) => ({ w: w!, h: h! })), { at } = shelve(flat, 32);
  flat.forEach((p, i) => flat.forEach((q, j) => { if (j < i && at[i]!.layer === at[j]!.layer) expect(at[i]!.x >= at[j]!.x + q.w || at[j]!.x >= at[i]!.x + p.w || at[i]!.y >= at[j]!.y + q.h || at[j]!.y >= at[i]!.y + p.h).toBe(true); }));
  const deep = [[3, 4, 5], [9, 2, 2], [4, 4, 4], [1, 9, 3], [5, 5, 1]] as RoomXYZ[], heap = pile(deep);
  deep.forEach((p, i) => { expect(p.every((v, k) => heap.at[i]![k]! + v <= heap.size[k]!)).toBe(true); deep.forEach((q, j) => { if (j < i) expect(p.some((v, k) => heap.at[i]![k]! >= heap.at[j]![k]! + q[k]! || heap.at[j]![k]! >= heap.at[i]![k]! + v)).toBe(true); }); });
});

it("takes no lamp to the shaders, and nothing from where the visitor stands", async () => {
  const { PlaceLight, placeChunk, placePars, placeVertex, placeFill } = await import("../src/place-light.js"), { roomLightPars, roomShares } = await import("../src/room-light.js");
  expect(roomLightPars("finished")).toBe(placePars);
  expect(roomShares("finished")).toBe(placeVertex);
  // The eye turns up once: in the shine of the main lamp on metal and paint, as it does in the real thing.
  expect((placePars + placeVertex + placeFill).match(/cameraPosition|geometryViewDir|vViewPosition/)).toBeNull();
  expect(placeChunk("").match(/geometryViewDir/g)).toHaveLength(1);
  const place = new PlaceLight();
  place.add(built); place.add(evening);
  expect(place.show("built")).toBe(true);
  const crate = new T.Object3D(); crate.position.set(-6.7, .35, -6.9); crate.scale.setScalar(.7);
  place.frame({} as never, { fixtures: new Map([[0, crate]]), list: [{ kind: "Crate" }], models: undefined } as never);
  // The walls' programs read the rooms' numbers off the book's first line. It goes out again when one of them changes, and only then.
  const book = place.uniforms.fgPlaceBook.value!, line = (kind: number, i: number) => [...(book.image.data as unknown as Float32Array).slice(4 * (16 * kind + i), 4 * (16 * kind + i) + 4)], sent = book.version;
  place.send();
  expect(book.version).toBe(sent);
  expect(line(5, 5).slice(0, 2)).toEqual([0, 1]);
  expect(line(6, 0)[0]).toBeCloseTo(-6.7);
  place.beside[2]!.set(1, 2, 3, 7);
  place.send();
  expect([book.version, line(8, 2)]).toEqual([sent + 1, [1, 2, 3, 7]]);
  const moves = [...place.uniforms.fgPlaceMoves.value];
  expect(moves.filter((_, i) => i & 1).reduce((a, b) => a + b, 0)).toBe(1);
  expect(moves[2 * 5 + 1]).toBe(1);
  // One lamp flickers: its room follows, the others don't. Another mood starts with all of them steady.
  place.level({ x: 4, y: 2.25, z: 6 }, .3);
  expect(place.uniforms.fgPlaceLamp.value.map((l) => l.w).filter((w) => w === .3)).toHaveLength(1);
  place.show("evening");
  expect(place.uniforms.fgPlaceLamp.value.slice(0, 13).every((l) => l.w === 1)).toBe(true);
});

it("finds each piece of furniture by its own place", async () => {
  const { placeTables, sortPieces } = await import("../src/place-light.js"), { pages, at } = placeTables(built.book);
  expect(built.book.pieces.length).toBeGreaterThan(25);
  expect(sortPieces(built.book.pieces.map((p) => p.origin))).toBeDefined();
  let found = 0;
  for (let i = 0; i < 256; i++) if (pages[4 * (at[2] + 2 * i) + 3]) found++;
  expect(found).toBe(built.book.pieces.length);
});

it("says the light of the air for things its own programs don't draw", async () => {
  const { PlaceLight } = await import("../src/place-light.js"), place = new PlaceLight(), light = new Float32Array(18), lamp = new Float32Array(18);
  place.add(evening);
  expect(place.air({ x: 0, y: 0, z: 0 }, light, lamp)).toBe(-1);
  place.show(evening.book.mood);
  // In front of the guard room's desk, at the height of what one holds.
  const at = { x: 6.35, y: 1.3, z: 5.4 }, room = place.air(at, light, lamp);
  expect(room).toBeGreaterThanOrEqual(0);
  expect(Math.min(...light)).toBeGreaterThan(0);
  expect(Math.max(...light)).toBeGreaterThan(.05);
  light.forEach((v, i) => expect(lamp[i]!).toBeLessThanOrEqual(v + 1e-6));
  // Its lamp out: that part goes, the rest stays.
  const before = light.slice(), part = lamp.slice();
  place.lampOf(room).w = 0;
  place.air(at, light, lamp);
  expect(Math.max(...lamp)).toBe(0);
  light.forEach((v, i) => expect(v).toBeCloseTo(before[i]! - part[i]!, 5));
  // No jump from one cell to the next.
  place.lampOf(room).w = 1;
  let last = before[7]!;
  for (let x = 6.35; x > 5.6; x -= .01) { place.air({ ...at, x }, light, lamp); expect(Math.abs(light[7]! - last)).toBeLessThan(.12 * Math.max(last, .02)); last = light[7]!; }
  expect(place.air({ x: 900, y: 1, z: 900 }, light, lamp)).toBe(-1);
});
