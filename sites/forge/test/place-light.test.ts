import "../place-switches.js";
import { readFileSync } from "node:fs";
import * as T from "three";
import { beforeAll, expect, it, vi } from "vitest";
import type { PlaceJob } from "../src/place-bake.js";
import type { PlaceFile, PlaceParts } from "../src/place-file.js";
import { roomStride, type RoomXYZ } from "../src/room-depth.js";

let job: PlaceJob, built: PlaceFile, evening: PlaceFile, parts: PlaceParts;
beforeAll(async () => {
  vi.stubGlobal("__questTour", true);
  vi.stubGlobal("location", { pathname: "/", search: "?tour=guard", href: "https://forge.invalid/?tour=guard" });
  const { gather, readPlace } = await import("../src/place-file.js"), light = (mood: string) => readPlace(readFileSync(new URL(`../places/guard-${mood}.light`, import.meta.url)));
  parts = await light("evening");
  [built, evening] = [gather(await light("built")), gather(parts)];
  job = await (await import("../bake-place-scene.js")).guardPlace();
}, 120000);

it("keeps the light of the bunker as it is built today", async () => {
  const { placeKey } = await import("../src/place-file.js"), { roomKeys } = await import("../src/place-keys.js"), key = placeKey(job);
  // Not so? Then the bunker, a lamp or its furniture has changed: node --import tsx sites/forge/bake-place.ts --missing
  expect(built.book.key).toBe(key);
  expect(evening.book.key).toBe(key);
  expect(job.lamps.filter((l) => !l.cone && !l.sun)).toHaveLength(24);
  for (const { book } of [built, evening]) { expect(book.rooms.map((r) => r.key)).toEqual(roomKeys(job)); expect(book.from).toBe((job as { from?: string }).from); }
  expect(built.book.rooms).toHaveLength(15);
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
  const { gather, readPlace, writePlace, shelve, pile } = await import("../src/place-file.js"), file = await writePlace(parts), again = gather(await readPlace(file));
  expect(again.book).toEqual(evening.book);
  for (const part of ["walls", "furniture", "air"] as const) expect(Buffer.compare(again[part], evening[part])).toBe(0);
  await expect(readPlace(file.subarray(0, 1_000_000))).rejects.toThrow("cut short");
  // A room that no longer fits is left out, and the others keep theirs, sample for sample.
  const less = gather(parts, (r) => r !== parts.rooms[1]), of = (f: PlaceFile, room: number) => { const s = f.book.sheets.find((x) => x.room === room)!; return [...f.walls.subarray(4 * (s.x + f.book.walls[0] * (s.y + 1 + f.book.walls[1] * s.layer)), 4 * (s.x + s.w + f.book.walls[0] * (s.y + 1 + f.book.walls[1] * s.layer)))]; };
  expect(less.book.rooms.map((r) => r.key)).toEqual(parts.rooms.filter((_, i) => i !== 1).map((r) => r.key));
  expect(of(less, 1)).toEqual(of(evening, 2));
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
  const lamp = "if (any(notEqual(pointLight.color,vec3(0.))) && true)", chunk = placeChunk(lamp);
  expect(chunk.match(/geometryViewDir/g)).toHaveLength(1);
  // A lamp that is in the picture isn't counted a second time, and shines on where there is no picture. Any other shines everywhere.
  expect(chunk).toContain("if (!(fgPlaceHit && pointLight.decay>2.0005) &&");
  expect(() => placeChunk("")).toThrow("has changed");
  const place = new PlaceLight();
  place.add(built); place.add(evening);
  expect(place.show("built")).toBe(true);
  const crate = new T.Object3D(); crate.position.set(-6.7, .35, -6.9); crate.scale.setScalar(.7);
  const roof = { type: "room", x: 0, y: 0, z: 0, w: 4000, h: 2800, d: 4000, roof: true }, building = { structureRevision: 1, state: { blocks: [roof] } }, open = () => place.uniforms.fgPlaceHash.value.w;
  place.frame(building as never, { fixtures: new Map([[0, crate]]), list: [{ kind: "Crate" }], models: undefined } as never);
  // What lies in none of its rooms is under the open sky, and has the sun: until another house is put up beside them.
  const none = { fixtures: new Map(), list: [], models: undefined } as never;
  expect(open()).toBe(1);
  place.frame({ structureRevision: 2, state: { blocks: [roof, { ...roof, x: 9000 }] } } as never, none);
  expect(open()).toBe(0);
  place.frame({ ...building, structureRevision: 3 } as never, { fixtures: new Map([[0, crate]]), list: [{ kind: "Crate" }], models: undefined } as never);
  expect(open()).toBe(1);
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
  expect(place.uniforms.fgPlaceLamp.value.slice(0, evening.book.rooms.length).every((l) => l.w === 1)).toBe(true);
  // A room that changed holds no point any more, on walls or furniture. The next picture has it again.
  const packed = place.shaderUniforms.fgPlaceMax.value;
  const checkBounds = () => {
    for (const key of ["fgPlaceMin", "fgPlaceMax"] as const)
      expect(place.shaderUniforms[key].value).toEqual(Float32Array.from(place.uniforms[key].value.flatMap(v => v.toArray())));
    expect(place.shaderUniforms.fgPlaceMax.value).toBe(packed);
  };
  checkBounds();
  place.leave(1);
  checkBounds();
  const kept = () => [1, 2].map((i) => place.uniforms.fgPlaceMax.value[i]!.w > 0);
  expect([place.left, kept()]).toEqual([1, [false, true]]);
  // It is a room all the same: its walls get no sun and no sky as if they stood outside.
  expect(place.uniforms.fgPlaceMin.value[1]!.x).toBe(evening.book.rooms[1]!.min[0]);
  expect(place.why).toContain("1 of 15 rooms");
  place.show("built");
  expect([place.left, kept()]).toEqual([0, [true, true]]);
  checkBounds();
});

it("lets a wall that goes on past its room take each side's own light", async () => {
  const { placeFirst, placePars, placeVertex } = await import("../src/place-light.js");
  // The corners say which two rooms there are, in the two numbers they send anyway: no varying and no uniform more.
  expect(placeVertex).toContain("fgPlaceRooms|=(fgPlacePast+2)<<6");
  expect(placePars).toContain("fgPlaceRoom=(fgPlaceRooms>>6)-2");
  expect(placePars.match(/varying/g)!.length).toBe(placeVertex.match(/varying/g)!.length);
  // The pixel asks before any other chunk reads the room.
  expect(placeFirst("void main() {\n  rest", "there")).toMatch(/^void main\(\) \{\n {2}fgPlaceHere\(there\);/);
  expect(() => placeFirst("void main(){", "there")).toThrow();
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
