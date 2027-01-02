import { afterEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as T from "three";
import { allTiles, boardSpan, closeSheets, closeSlice, closeTiles, fineSheets, sheetBytes } from "../src/close-tiles.js";
import { fineTiles, side } from "../src/surface-tiles.js";
import { damageShape, looks, sectors } from "../src/damage-shapes.js";
import { safeGap } from "../same-plane.js";
import { damageLists, faceAxes, overDamage, RoomDamage } from "../src/damage.js";
import { guardDamage } from "../src/close-room.js";
import { CloseRoom, closeCheaper, closeFull, closeLines, closeNone, closeTurns } from "../src/close-room-stop.js";
import { FineWalls } from "../src/surface-detail.js";
import { CloseUp } from "../src/surface-close.js";
import { slots } from "../src/environment.js";
import { LocalReflection } from "../src/local-reflection.js";
import { closeLamps } from "../src/close-lamps.js";
import { roomOpenings, RoomSight } from "../src/room-sight.js";
import { BeamLight } from "../src/beam.js";
import { LightPool } from "../src/light-pool.js";

afterEach(() => { vi.unstubAllGlobals(); });

// Which walls carry the light in rooms is light-programs.test.ts's.
const programs = { own: <M,>(m: M) => m, touch() {}, settled: true };

it("makes the close sheets the same each time, without a seam, and neutral from afar", () => {
  const made = closeTiles();
  expect(made.length).toBe(closeSheets.length * sheetBytes);
  expect(Buffer.compare(made, closeTiles())).toBe(0);
  for (let k = 0; k < closeSheets.length; k++) {
    const sum = [0, 0, 0, 0];
    let seam = 0, inside = 0;
    for (let i = 0; i < side * side; i++) {
      const p = k * sheetBytes + 4 * i;
      for (let c = 0; c < 4; c++) sum[c]! += (made[p + c]! - 128) / (side * side);
      const before = i % side ? p - 4 : p + (side - 1) * 4, step = Math.abs(made[p + 2]! - made[before + 2]!);
      if (i % side) inside += step / (side * (side - 1)); else seam += step / side;
    }
    // What fades in with nearness must not lighten or tilt a wall.
    for (const mean of sum) expect(Math.abs(mean), closeSheets[k]).toBeLessThan(3);
    expect(seam, closeSheets[k]).toBeLessThan(1.6 * inside);
  }
  const fine = fineTiles(), all = allTiles(fine);
  expect(Buffer.compare(all.subarray(0, fine.length), fine)).toBe(0);
  expect(closeSlice("wood")).toBe(fineSheets);
  // What furniture, cast concrete and damage read stays as it was, to the last byte: the walls' own sheets come behind them.
  expect(closeSheets.slice(0, 6)).toEqual(["wood", "mineral", "metal", "cloth", "brick", "broken"]);
  expect(createHash("sha256").update(made.subarray(0, 6 * sheetBytes)).digest("hex")).toBe("321dbaf1ad6d45448370f560eea59be4a7b227fb2e329aee785f2e7d0003c425");
});

it("breaks a wall inside its outline, with a lid as large as the hole", () => {
  const area = (xy: readonly number[], index: readonly number[]) => {
    let sum = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
      sum += Math.abs((xy[2 * b]! - xy[2 * a]!) * (xy[2 * c + 1]! - xy[2 * a + 1]!) - (xy[2 * c]! - xy[2 * a]!) * (xy[2 * b + 1]! - xy[2 * a + 1]!)) / 2;
    }
    return sum;
  };
  for (const d of guardDamage) {
    const s = damageShape(d), n = s.lift.length;
    expect(damageShape(d)).toEqual(s);
    expect([s.flat.length, s.normal.length, s.tone.length, s.look.length, s.rim.length]).toEqual([2 * n, 3 * n, 4 * n, 2 * n, sectors * n]);
    const { far: flat1, ...rest } = s, { areas, ...points } = flat1;
    for (const list of [...Object.values(rest), ...Object.values(points), ...areas.map((a) => [...a.outline, ...a.holes.flat()].flat())]) expect(list.every(Number.isFinite)).toBe(true);
    expect(Math.max(...s.index)).toBeLessThan(n);
    expect(s.far.index.length + s.far.areas.length).toBeGreaterThan(0);
    expect(Math.min(...s.lift)).toBeGreaterThan(-.06);
    expect(Math.max(...s.lift)).toBeLessThan(d.kind === "tiles" ? .012 : .001);
    for (let i = 0; i < n; i++) if (d.kind !== "crack") expect(Math.abs(s.flat[2 * i]!) / d.size[0] + Math.abs(s.flat[2 * i + 1]!) / d.size[1]).toBeLessThan(1.6);
    // Seen flat, what is broken fills the hole: else the wall would show nothing there.
    if (d.kind === "render" || d.kind === "chip") {
      expect(area(s.flat, s.index)).toBeGreaterThan(.97 * area(s.lid, s.lidIndex));
      // And so does what is drawn from afar.
      const { far } = damageLists([{ ...d, normal: [0, 0, 1], at: [0, 0, 0], turn: 0 }]), flat = far.position.filter((_, i) => i % 3 < 2);
      expect(area(flat, far.index) / area(s.lid, s.lidIndex)).toBeCloseTo(1, 1);
    }
  }
});

it("ends a torn edge where the under coat is, with nothing to see between them", () => {
  for (const d of guardDamage.filter((x) => x.kind === "render")) {
    const s = damageShape(d), at = new Map<string, number[]>();
    s.lift.forEach((lift, i) => { if (lift < -.003 && lift > -.016) { const key = [s.flat[2 * i]!, s.flat[2 * i + 1]!].map((n) => Math.round(n * 1e6)).join(); at.set(key, [...(at.get(key) ?? []), lift]); } });
    const shared = [...at.values()].filter((l) => l.length > 1);
    expect(shared.length).toBeGreaterThan(50);
    for (const l of shared) expect(Math.max(...l) - Math.min(...l)).toBeLessThan(1e-6);
  }
});

it("keeps the guard room's damage small, and turns it out of its wall", () => {
  const all = damageLists(guardDamage), at = new T.Vector3(), n = new T.Vector3();
  expect((all.index.length + all.lidIndex.length + all.stainIndex.length) / 3).toBeLessThan(20000);
  expect(all.lift.length).toBeLessThan(13000);
  // From afar a tenth of it does.
  expect(all.far.index.length / 3).toBeLessThan(1600);
  expect(all.places.reduce((n, p) => n + p.far[1], 0)).toBe(all.far.index.length);
  expect(new Set(all.look.filter((_, i) => i % 4 === 2)).size).toBe(Object.keys(looks).length);
  // Every place is on a wall, the floor or the ceiling of the room.
  for (let i = 0; i < all.position.length; i += 3) {
    at.fromArray(all.position, i); n.fromArray(all.wall, i);
    expect(Math.abs(at.dot(n) - (n.x ? -7.2 : n.y ? 0 : n.z > 0 ? 4.3 : -7.7))).toBeLessThan(1e-3);
  }
  const { right, up, out } = faceAxes([0, 0, -1]);
  expect(right.clone().cross(up).distanceTo(out)).toBeLessThan(1e-9);
});

/** A room of 4 by 3 by 4 m with walls 20 cm thick, and a door in the wall at x = 0. */
function walls() {
  const parts: { box: T.Box3; index: number; sliding: boolean }[] = [], plans: { matrix: T.Matrix4 }[] = [];
  const wall = (a: [number, number, number], b: [number, number, number], sliding = false) => { parts.push({ box: new T.Box3(new T.Vector3(...a), new T.Vector3(...b)), index: plans.length, sliding }); plans.push({ matrix: new T.Matrix4() }); };
  wall([-.2, 0, -.2], [0, 3, 1]); wall([-.2, 0, 2], [0, 3, 4.2]); wall([-.2, 2.2, 1], [0, 3, 2]);
  wall([4, 0, -.2], [4.2, 3, 4.2]); wall([-.2, 0, -.2], [4.2, 3, 0]); wall([-.2, 0, 4], [4.2, 3, 4.2]);
  wall([-.2, -.2, -.2], [4.2, 0, 4.2]); wall([-.2, 3, -.2], [4.2, 3.2, 4.2]);
  wall([-.2, 0, 1], [0, 2.2, 2], true);
  return { inside: new T.Box3(new T.Vector3(0, 0, 0), new T.Vector3(4, 3, 4)), walls: { parts, plans } as never };
}
it("knows where one can see into a room, and takes a door for open", () => {
  const { inside, walls: made } = walls(), holes = roomOpenings(inside, made), sight = new RoomSight(inside, made), across = new T.Vector3(4, 1.5, 1.5);
  expect(holes).toHaveLength(1);
  expect(holes[0]!.axis).toBe("x");
  expect(holes[0]!.min.z).toBeLessThan(1); expect(holes[0]!.max.z).toBeGreaterThan(2);
  expect(sight.sees(new T.Vector3(1, 1.6, 1), across, .1)).toBe(true);
  expect(sight.sees(new T.Vector3(-3, 1.6, 1.5), across, .1)).toBe(true);
  // Past the door's side, behind the far wall, and over the roof.
  expect(sight.sees(new T.Vector3(-1, 1.6, 3.6), across, .1)).toBe(false);
  expect(sight.sees(new T.Vector3(6, 1.6, 1.5), across, .1)).toBe(false);
  expect(sight.sees(new T.Vector3(2, 9, 2), across, .1)).toBe(false);
});

it("draws a place in full from close by, flat from afar, both on the way, and not at all where nothing shows it", () => {
  const coat = { fine: new FineWalls(), reflection: new LocalReflection(), shade: { programs } }, one = [{ kind: "chip", at: [0, 1.5, 0], normal: [0, 0, 1], size: [.2, .2], seed: 5 }] as const;
  const d = new RoomDamage(one, coat as never), at = (z: number) => { d.frame(new T.Vector3(0, 1.5, z)); return [d.uniforms.dmgGone.value[0]!, d.drawn] as const; };
  const { broken, lid, stain, far } = d.triangles;
  expect(at(1)).toEqual([0, broken + lid + stain]);
  expect(at(2.99)).toEqual([0, broken + lid + stain]);
  const [gone, both] = at(3.3);
  expect(gone).toBeCloseTo(.5);
  expect(both).toBe(broken + stain + far);
  expect(at(3.7)).toEqual([1, stain + far]);
  // A chip keeps its whole outline, so it saves less than a bullet hole or a broken wall.
  expect(far).toBeLessThan((broken + lid) / 5);
  d.frame(new T.Vector3(0, 1.5, 1), () => false);
  expect(d.drawn).toBe(0);
  d.mode = "off";
  expect(d.drawn).toBe(0);
  d.dispose();
});

class FakeWorker {
  static asked: unknown[] = [];
  onmessage?: (e: { data: unknown }) => void;
  postMessage(ask: unknown) {
    FakeWorker.asked.push(ask);
    const data = ask === "close-walls" ? allTiles(fineTiles()) : (ask as { damage: typeof guardDamage }).damage.map(damageShape);
    queueMicrotask(() => this.onmessage?.({ data }));
  }
  terminate() {}
}
function page() {
  FakeWorker.asked = [];
  vi.stubGlobal("document", { baseURI: "https://example.invalid/" });
  vi.stubGlobal("Worker", FakeWorker);
}

it("is there from the start in every world, whole on a computer and in its short kind in a headset", () => {
  const walls = new FineWalls(), { uniforms } = walls.close;
  expect(walls.close.on).toBe(true);
  walls.close.open(false);
  expect([uniforms.closeParts.value, uniforms.closeCheap.value, walls.close.reach]).toEqual([[1, 1, 1], false, 1]);
  walls.close.open(true);
  expect([uniforms.closeParts.value, uniforms.closeCheap.value]).toEqual([[1, 1, 1], true]);
  expect(walls.close.reach).toBeCloseTo(.75);
});

it("makes holes of formwork in cast concrete and in nothing else", () => {
  const walls = new FineWalls(), gray = slots.indexOf("gray"), orange = slots.indexOf("orange"), of = () => [gray, orange].map((i) => walls.uniforms.plasterSlot.value[i]);
  walls.apply({});
  expect(of()).toEqual([0, 0]);
  for (const [gray, orange, says] of [["Concrete", "Metal", [-1, 0]], ["Plaster", "Concrete", [1, -1]], ["Timber", "Glass", [0, 0]]] as const) {
    walls.apply({ effects: { assign: { gray, orange } } } as never);
    expect(of()).toEqual(says);
  }
  expect(CloseUp.relief).toContain("plasterSlot[fineSlot]<-.5 && !boards && !blocks && closeMortar.x<0.");
});

it("costs a wall nothing while it is off, and adds its sheets to the same texture", async () => {
  page();
  const walls = new FineWalls();
  walls.closeUp(false);
  const before = [walls.pars, walls.coordinates, walls.sample];
  expect(before.join()).not.toMatch(/closeParts|closeCone|textureGrad\(fineSheet,vec3\(at,slice/);
  walls.set(true);
  await vi.waitFor(() => expect(walls.on).toBe(true));
  // All of them come in one trip. Without the close-up part the shader doesn't look at the later ones.
  expect([walls.pars, walls.coordinates, walls.sample]).toEqual(before);
  walls.closeUp(true);
  expect(FakeWorker.asked).toEqual(["close-walls"]);
  expect(walls.uniforms.fineSheet.value!.image.depth).toBe(4 + closeSheets.length);
  expect(walls.close.uniforms.closeSheets.value).toBe(true);
  // One texture for all of them: no other sampler.
  expect([walls.pars, walls.coordinates, walls.sample].join().match(/uniform[^;]*sampler/g)).toHaveLength(before.join().match(/uniform[^;]*sampler/g)!.length);
  walls.closeUp(false);
  expect([walls.pars, walls.coordinates, walls.sample]).toEqual(before);
});

it("shades the concrete round a tie hole with the holes' own switch and reach, and nothing but the concrete", () => {
  const { relief } = CloseUp, shade = relief.match(/diffuseColor\.rgb\*=(1\.-\.4\*dirt\*.*);/)![1]!, from = relief.match(/float deep=(.*);/)![1]!;
  const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // The shader's own two lines, worked out here. Only GLSL's bare decimals need a nought.
  const js = (text: string) => text.replace(/(\d)\.(?!\d)/g, "$1.0").replace(/(?<!\d)\.(\d)/g, "0.$1");
  const run = (text: string, names: Record<string, unknown>) => new Function(...Object.keys(names), "return " + js(text))(...Object.values(names)) as number;
  const at = (ring: number, far: number, on = 1) => run(shade, { smoothstep, pow: Math.pow, ring, dirt: run(from.replace("closeParts.y", "on").replace("closeRange.z", "near").replace("closeRange.w", "gone"), { smoothstep, on, near: 1.5, gone: 3, closeFar: far }) });
  // Darkest at the rim, softer outwards, and over within the panel.
  const out = [.0165, .03, .05, .07, .08, .4].map((ring) => at(ring, .5));
  expect(out[0]).toBeGreaterThan(.6); expect(out[0]).toBeLessThan(.75);
  for (let i = 1; i < 5; i++) expect(out[i]).toBeGreaterThan(out[i - 1]!);
  expect(out.slice(4)).toEqual([1, 1]);
  // Goes with distance as the holes do, and with their switch.
  expect(at(.0165, 2.2)).toBeGreaterThan(out[0]!); expect(at(.0165, 2.2)).toBeLessThan(1);
  expect(at(.0165, 3)).toBe(1);
  expect(at(.0165, .5, 0)).toBe(1);
  // Inside the branch for cast concrete, which rules out plaster and every other material.
  const inside = relief.indexOf("if(deep>0. && plasterSlot[fineSlot]<-.5"), line = relief.indexOf(shade);
  expect(inside).toBeGreaterThan(0); expect(line).toBeGreaterThan(inside);
  // Bricks, broken render and tiles are drawn by another shader, which hasn't got it.
  expect(CloseUp.pars).not.toContain("dirt");
  const coat = { fine: new FineWalls(), reflection: new LocalReflection(), shade: { programs, bind(s: { vertexShader: string }) { s.vertexShader += "roomP=position;\n       contactP=position+normal*.32;"; } } };
  const d = new RoomDamage([{ kind: "chip", at: [0, 1.5, 0], normal: [0, 0, 1], size: [.2, .2], seed: 5 }], coat as never), shader = { uniforms: {}, vertexShader: T.ShaderLib.lambert.vertexShader, fragmentShader: T.ShaderLib.lambert.fragmentShader };
  ((d.group.getObjectByName("forge-damage") as T.Mesh).material as T.Material).onBeforeCompile(shader as never, {} as never);
  expect(shader.fragmentShader).toContain("dmgPaint"); expect(shader.fragmentShader).not.toContain("dirt");
  d.dispose();
});

it("is gone three metres away, or as far as the visitor wants", () => {
  const { close } = new FineWalls();
  expect(close.uniforms.closeRange.value[3]).toBe(3);
  close.reach = 2;
  expect(close.reach).toBeCloseTo(2);
  expect(close.uniforms.closeRange.value[3]).toBe(6);
});

function room() {
  page();
  const fine = new FineWalls(), rooms = { reflections: false }, group = new T.Group();
  const b = { coatings: { fine, reflection: new LocalReflection(), shade: { rooms, programs, bind() {} } } };
  return { fine, rooms, group, close: new CloseRoom(group, b as never) };
}
it("switches each part by itself and leaves the room as it was", async () => {
  const { fine, rooms, group, close } = room();
  close.apply(closeNone);
  expect(fine.close.on).toBe(false);
  expect(FakeWorker.asked).toEqual([]);
  close.apply({ ...closeNone, damage: "shapes" });
  expect(close.ready({ ...closeNone, damage: "shapes" })).toBe(false);
  await new Promise((r) => setTimeout(r));
  close.apply({ ...closeNone, damage: "shapes", distance: 50 });
  expect(close.damage!.mode).toBe("shapes");
  expect(close.damage!.uniforms.dmgDepth.value.z).toBe(1.5);
  expect(fine.close.on).toBe(false);
  close.apply({ ...closeNone, mirror: "full" });
  expect([close.damage!.group.visible, close.wet.mesh.visible, rooms.reflections]).toEqual([false, true, true]);
  close.apply({ ...closeNone, mirror: "light" });
  expect(rooms.reflections).toBe(false);
  close.apply({ ...closeNone, grain: true });
  expect([fine.close.on, fine.close.get("micro"), fine.close.get("depth"), fine.close.get("lean")]).toEqual([true, 1, 0, 0]);
  close.dispose();
  // Whoever leaves the room with parts of it off finds the next world's walls whole.
  expect([fine.close.on, fine.kept, ...fine.close.uniforms.closeParts.value]).toEqual([true, false, 1, 1, 1]);
  expect(group.children).toHaveLength(0);
});

it("opens X10 with wet floor reflections on desktop and headset, and times each part against none", () => {
  expect([closeFull.mirror, closeCheaper.mirror]).toEqual(["full", "full"]);
  expect(closeNone.mirror).toBe("off");
  expect(closeTurns["None of it"]).toEqual(closeNone);
  const turn = (name: string, gpuMs: number | null) => ({ name, frames: 100, seconds: 2, longestMs: 31, gpuMs });
  const lines = closeLines([turn("Fine grain", 8), turn("Fine grain", 9), turn("All of it", null)]);
  expect(lines[1]).toBe("Fine grain: 50.0 frames a second, longest 31 ms, graphics 8.5 ms");
  expect(lines.at(-2)).toBe("All of it: 50.0 frames a second, longest 31 ms");
});

it("finds the strongest lamp of a room beside its main one, as a mood dims it", () => {
  const room = (min: [number, number, number], max: [number, number, number], lamp: [number, number, number]) => ({ min: new T.Vector4(...min), max: new T.Vector4(...max), lamp: new T.Vector4(...lamp, 1) });
  const rooms = [room([0, 0, 0], [4, 3, 4], [2, 2.5, 2]), room([4, 0, 0], [8, 3, 4], [6, 2.5, 2]), room([1e9, 1e9, 1e9], [-1e9, -1e9, -1e9], [0, 0, 0])];
  const u = { fgPlaceMin: { value: rooms.map((r) => r.min) }, fgPlaceMax: { value: rooms.map((r) => r.max) }, fgPlaceLamp: { value: rooms.map((r) => r.lamp) } };
  const lamps = [[2, 2.5, 2, 90], [1, 2, 1, 10], [3, 2, 3, 20], [6, 2.5, 2, 50]] as const, out = rooms.map(() => new T.Vector4(9, 9, 9, 9));
  const b = { roomFixtures: lamps.map((l) => ({ color: 0xffffff, power: l[3] })), roomPoints: lamps.map(([x, y, z]) => ({ position: new T.Vector3(x, y, z), visible: true })) } as never;
  closeLamps(out, u, b);
  expect(out[0]!.toArray().slice(0, 3)).toEqual([3, 2, 3]);
  expect(out[0]!.w).toBeCloseTo(20 / Math.PI);
  // One lamp only, and no room at all.
  expect(out[1]!.w).toBe(0); expect(out[2]!.w).toBe(0);
  closeLamps(out, u, b, { name: "evening", dim: ([x]) => (x === 3 ? .1 : 1) });
  expect(out[0]!.toArray().slice(0, 3)).toEqual([1, 2, 1]);
});

/** A corner's place on the screen's own scale, worked out as the vertex shader's text says it. Before and after the light is brought out. */
function corner(shader: string, camera: T.PerspectiveCamera, at: T.Vector3, normal: T.Vector3) {
  const m = camera.matrixWorldInverse, p = camera.projectionMatrix, clip = new T.Vector4(at.x, at.y, at.z, 1).applyMatrix4(m).applyMatrix4(p);
  const line = /float over=(.*?);gl_Position\.z\+=(.*?);/.exec(shader);
  if (!line) return [clip, clip] as const;
  const js = (text: string) => text.replace(/(\d)\.(?!\d)/g, "$1.0").replace(/(?<![\d\w])\.(\d)/g, "0.$1").replace("projectionMatrix[3][2]", "constant");
  const up = normal.clone().transformDirection(m), eye = -up.dot(at.clone().applyMatrix4(m));
  const over = new Function("eye", "min", "dot", "up", "return " + js(line[1]!))(eye, Math.min, (a: T.Vector3, b: T.Vector3) => a.dot(b), up);
  return [clip, clip.clone().setZ(clip.z + new Function("over", "constant", "return " + js(line[2]!))(over, p.elements[14]))] as const;
}
it("puts light a centimetre out from its wall, by the same amount at every corner, also behind whoever stands there", () => {
  const light = new BeamLight({ kind: "cone", from: new T.Vector3(0, 0, 0), along: new T.Vector3(0, 0, 1), lens: .05, angle: .3, length: 3 }, { color: 0xffffff, air: 1, dust: 1, soft: .3, mask: "none" }, new T.Box3(new T.Vector3(-9, -9, -9), new T.Vector3(9, 9, 9)));
  const pool = new LightPool(light, "brighten", 1, (add) => add(new T.Vector3(-1, -1, 2), new T.Vector3(0, 1, 2), new T.Vector3(1, -1, 2)));
  const m = [pool.mesh.material].flat()[0] as T.ShaderMaterial, was = m.vertexShader;
  overDamage(m); overDamage(m);
  expect(m.vertexShader.length).toBeGreaterThan(was.length);
  expect(m.vertexShader.match(/float over=/g)).toHaveLength(1);
  // Half a metre from a wall, looking along it: one corner far ahead, one behind, one high above.
  const camera = new T.PerspectiveCamera(90, 1, .05, 100), normal = new T.Vector3(0, 0, 1);
  const look = (z: number) => { camera.position.set(0, 1.5, z); camera.lookAt(3, 1.4, 0); camera.updateMatrixWorld(); return [[3, 1], [-3, 1], [0, 9]].map(([x, y]) => corner(m.vertexShader, camera, new T.Vector3(x, y, 0), normal)); };
  const [ahead, behind, above] = look(.5) as [readonly [T.Vector4, T.Vector4], readonly [T.Vector4, T.Vector4], readonly [T.Vector4, T.Vector4]];
  expect(behind[0].w).toBeLessThan(0);
  // By the same amount, or the triangle between them has the wrong depth all over.
  const added = [ahead, behind, above].map(([was, now]) => now.z - was.z);
  expect(added[0]).toBeLessThan(-.0005);
  for (const z of added) expect(z).toBeCloseTo(added[0]!, 9);
  // As deep as that plane, a centimetre out and .0007 of the way nearer.
  const seen = new T.Vector3(3, 1, 0), there = camera.position.clone().lerp(seen, .98 * .9993).project(camera);
  expect(ahead[1].z / ahead[1].w).toBeCloseTo(there.z, 7);
  // Somebody behind the wall doesn't get it through the wall.
  for (const [was, now] of look(-.02)) expect(Math.abs(now.z - was.z)).toBeLessThan(.0001);
});

it("brings no part of a broken place nearer at some corners only", () => {
  const text = readFileSync(fileURLToPath(new URL("../src/damage.ts", import.meta.url)), "utf8");
  expect(text.match(/nearer\(\.\d+/g)).toHaveLength(3);
  expect(text).not.toMatch(/if\(\w+\.w>/);
});

it("keeps the parts of a broken place in their order where all of it lies flat, and the light above the tiles", () => {
  const coat = { fine: new FineWalls(), reflection: new LocalReflection(), shade: { programs, bind(s: { vertexShader: string }) { s.vertexShader += "roomP=position;\n       contactP=position+normal*.32;"; } } };
  const d = new RoomDamage([{ kind: "chip", at: [0, 1.5, 0], normal: [0, 0, 1], size: [.2, .2], seed: 5 }], coat as never), shader = { uniforms: {}, vertexShader: T.ShaderLib.lambert.vertexShader, fragmentShader: T.ShaderLib.lambert.fragmentShader };
  const mesh = d.group.children.find((o) => o.name === "forge-damage") as T.Mesh;
  (mesh.material as T.Material).onBeforeCompile(shader as never, {} as never);
  const [, base, low, high, slope] = /projectionMatrix\[3\]\[2\]\*\(1\.\/\(([\d.]+)-clamp\(dmgLift,([-\d.]+),([-\d.]+)\)\*([\d.]+)\)/.exec(shader.vertexShader)!.map(Number) as [number, number, number, number, number];
  // How much nearer than the wall, in meters, for somebody `far` meters straight in front of it.
  const nearer = (lift: number, far: number) => Math.max(0, lift) + far * (1 - base + Math.min(high, Math.max(low, lift)) * slope);
  for (const far of [3, 3.6]) {
    // The wall, the bricks, the under coat and the torn edge's top.
    const order = [-.019, -.007, 0].map((lift) => nearer(lift, far));
    expect(order[0]).toBeGreaterThan(safeGap(far));
    expect(order[1]! - order[0]!).toBeGreaterThan(safeGap(far));
    expect(order[2]! - order[1]!).toBeGreaterThan(safeGap(far));
    expect(nearer(-.05, far)).toBeGreaterThan(safeGap(far));
  }
  const pool = { vertexShader: "gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);", userData: {} } as unknown as T.ShaderMaterial;
  overDamage(pool);
  const [, off, share] = /([\d.]+)\*dot\(up,up\)\/eye\):0\.;gl_Position\.z\+=projectionMatrix\[3\]\[2\]\*\(1\.\/\(\(1\.-over\)\*([\d.]+)\)/.exec(pool.vertexShader)!.map(Number) as [number, number, number];
  // Tiles stand 7.5 mm out, and lean a little.
  for (const far of [.5, 3, 5, 10]) expect(off + far * (1 - share) - nearer(.0081, far)).toBeGreaterThan(safeGap(far));
});

it("keeps the grain of boards, bricks and plaster longer than that of cast concrete, which has its holes", () => {
  const far = (kind: number, blocks: boolean, slot: number) => kind === 2 || kind === 1 && !blocks && slot < -.5;
  // The words of the shader, and what they say about each material.
  expect(CloseUp.sample).toContain("bool poured=kind==2. || (kind==1. && !blocks && plasterSlot[fineSlot]<-.5);");
  expect(CloseUp.sample).toContain("smoothstep(poured?.0006:.0014,poured?.0019:.0034,plaster ? max(length(closeWallX),length(closeWallY)) : closeDot)");
  expect([far(1, false, -1), far(2, false, 0)]).toEqual([true, true]);
  for (const other of [far(0, false, 0), far(0, false, -1), far(1, true, -1), far(1, false, 0), far(1, false, 1), far(3, false, 0)]) expect(other).toBe(false);
});

it("cuts strokes into boards that run along them, and are several times longer than they are wide", () => {
  const made = closeTiles().subarray(closeSheets.indexOf("boards") * sheetBytes, (closeSheets.indexOf("boards") + 1) * sheetBytes);
  let along = 0, across = 0;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const tone = (u: number, v: number) => made[4 * ((v % side) * side + u % side) + 2]!;
    along += Math.abs(tone(x + 1, y) - tone(x, y)); across += Math.abs(tone(x, y + 1) - tone(x, y));
  }
  // A point is three times as long as it is wide.
  expect(across / (along / (boardSpan[0] / boardSpan[1]))).toBeGreaterThan(4);
});

it("never turns a hair crack in plaster back on itself", () => {
  const long = ([x, y]: number[]) => Math.hypot(x!, y!), b = /b0=vec2\((.*?)\),b1=vec2\((.*?)\),b2=vec2\((.*?)\),b3=vec2\((.*?)\);/.exec(CloseUp.trowel)!.slice(1).map((v) => v.split(",").map(Number));
  const parts = [/b0\+([\d.]+)\*cos\(w\)\*b1/, /zig=([\d.]+)\*abs/, /\+([\d.]+)\*abs\(fract\(dot\(p,b3/].map((r) => Number(r.exec(CloseUp.trowel)![1]));
  expect(parts.reduce((sum, k, i) => sum + k * long(b[i + 1]!), 0)).toBeLessThan(long(b[0]!));
});

it("runs the grain of wood along its boards, and never stretches the sand in plaster", () => {
  const turned = (kind: number, blocks: boolean) => !(!blocks && (kind < .5 || kind > 2.5));
  expect(CloseUp.sample).toContain("mat2 turn=!blocks && (kind<.5 || kind>2.5) ? mat2(1.) : mat2(.8,.6,-.6,.8);");
  expect([turned(0, false), turned(3, false)]).toEqual([false, false]);
  expect([turned(1, false), turned(2, false), turned(1, true)]).toEqual([true, true, true]);
  // Laid on the wall itself; and a slope said along the bent pattern still says the same on the screen.
  expect(CloseUp.sample).toContain("plaster ? fineUV : sheetUV*scaleToMetres");
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]!;
  for (const [fineX, fineY] of [[[.001, .0004], [-.0002, .0009]], [[-.001, .0003], [.0005, .0016]]]) {
    const slope = [.3, -.7], grainX = [.0011, 0], grainY = [0, .0011], bend = fineX![0]! * fineY![1]! - fineX![1]! * fineY![0]!;
    const rise = [dot(slope, grainX), dot(slope, grainY)], k = Math.sign(bend) / Math.max(Math.abs(bend), 1e-12);
    const bent = [(rise[0]! * fineY![1]! - rise[1]! * fineX![1]!) * k, (rise[1]! * fineX![0]! - rise[0]! * fineY![0]!) * k];
    expect(dot(bent, fineX!)).toBeCloseTo(rise[0]!, 9); expect(dot(bent, fineY!)).toBeCloseTo(rise[1]!, 9);
  }
});
