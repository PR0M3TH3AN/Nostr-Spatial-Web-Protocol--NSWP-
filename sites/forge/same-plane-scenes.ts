// What same-plane.ts looks through: every room of the tour that is built of pieces, each piece of furniture, and the rifle.
// Set up as the page does it, but without a screen.
//
//   node --import tsx sites/forge/same-plane-scenes.ts [guard cabin lantern daylight weather camp bunker shelf houses doors models models:bed rifle] [--most=40]
//
// prints each spot where two faces would flicker.
import { readFileSync } from "node:fs";
import * as T from "three";
import { placeScene } from "./bake-place-scene.js";
import type { Thing, XYZ } from "./same-plane.js";
import type { Model } from "./src/studio-model.js";
import type { Recipe } from "./src/voxel/recipe.js";

/** From how far one sees them: a room down its longest corridor, a piece of furniture across a room. */
export const sight = { room: 20, model: 8 } as const;
/** In the ground, or a face that looks down on it from less than 25 cm: no eye gets there. */
const under = (ground: (x: number, y: number, z: number) => boolean) => ([x, y, z]: XYZ, n: XYZ) => ground(x, y, z) || (n[1] < -0.9 && ground(x, y - 0.25, z));
/** The same for a piece of furniture. What hangs can be looked at from below. */
export const standing = (name: string) => (/^(chandelier|sign|lantern|clock|picture|coat|bunker (main|housing))$/.test(name) ? undefined : under((_x, y) => y < 0));
const cube = new T.BoxGeometry(), rad = Math.PI / 180;

function triangles(g: T.BufferGeometry, m: T.Matrix4, at: "position" | "flatPoint" = "position", from = 0, to = g.index?.count ?? g.attributes[at]!.count) {
  const out = new Float64Array((to - from) * 3), p = g.attributes[at]!, v = new T.Vector3();
  // A mirrored copy turns every triangle over.
  const flip = m.determinant() < 0;
  for (let i = from; i < to; i++) {
    const j = flip ? i - (i % 3) + (3 - (i % 3)) % 3 : i;
    v.fromBufferAttribute(p, g.index ? g.index.getX(j) : j).applyMatrix4(m).toArray(out, (i - from) * 3);
  }
  return out;
}

/** The parts of a model as the Forge draws them from close by. */
export async function modelThings(model: Model, matrix = new T.Matrix4(), name = "", group?: string): Promise<Thing[]> {
  const { Parts } = await import("./src/studio-mesh.js"), parts = new Parts();
  parts.draw(model);
  const out = parts.meshes.map((m): Thing => {
    const clear = m.material.transparent;
    return { name: name + m.name, solid: !clear, twoSided: m.material.side === T.DoubleSide, ...(group ? { group } : {}),
      // A picture lies on each part in its own place. A plain color is the same on all.
      look: m.material.name + (m.material.map ? " " + m.name : ""), triangles: triangles(m.geometry, matrix.clone().multiply(m.matrix)) };
  });
  parts.dispose();
  return out;
}

const box = (name: string, look: Thing["look"], m: T.Matrix4, more: Partial<Thing> = {}): Thing => ({ name, look, solid: true, triangles: triangles(cube, m), ...more });
const mm = (v: number) => Math.round(v * 1000);

/** All that a room's page draws and that stands or slides: walls, trim, roofs, small pieces, doors, copies, marks and signs. */
export async function roomThings(recipe: Recipe, dress?: (assets: import("./src/studio-assets.js").Asset[]) => import("./src/studio-assets.js").Asset[]) {
  const { studio, b, models } = await placeScene(recipe, dress), out: Thing[] = [];
  const inner = b as unknown as {
    boxes: T.InstancedMesh; details: { mesh: T.Mesh; ranges: { owner: number; start: number; end: number }[]; indices: number[] };
    ranges: { start: number; end: number; matrix: T.Matrix4 }[]; doors: { index: number; start: number; end: number; distance: number; axis: "x" | "z" }[];
    colliders: { floor: boolean; detail?: boolean; ceiling?: boolean }[];
  };
  const m = new T.Matrix4(), color = new T.Color(), { boxes } = inner, kinds = boxes.geometry.attributes.finishKind!, up = boxes.geometry.attributes.skinUp, down = boxes.geometry.attributes.skinDown;
  inner.ranges.forEach(({ start, end, matrix }, index) => {
    const block = studio.blocks[index]!;
    for (let i = start; i < end; i++) {
      boxes.getMatrixAt(i, m);
      if (Math.abs(m.determinant()) < 1e-12) continue;
      boxes.getColorAt(i, color);
      const plain = color.getHexString() + " " + kinds.getX(i), c = inner.colliders[i]!, own = new T.Matrix4().copy(m);
      const name = `${block.type} ${index} ${c.ceiling ? "ceiling" : c.detail ? "trim" : c.floor ? "floor" : "wall"} ${i - start}`;
      // The six faces of a box: +x -x +y -y +z -z here, +x +y +z -x -y -z in the table of wall materials.
      const looks = [0, 3, 1, 4, 2, 5].flatMap((k) => { const skin = up ? (k < 3 ? up : down!).getComponent(i, k % 3) : 0; return Array<string>(2).fill(skin ? "skin " + skin : plain); });
      const door = inner.doors.findIndex((d) => i >= d.start && i < d.end), slide = inner.doors[door];
      if (!slide) { out.push(box(name, looks, own)); continue; }
      // A heavy door slides into its wall: shut, half open and open.
      const along = new T.Vector3().setComponent(slide.axis === "x" ? 0 : 2, slide.distance).transformDirection(matrix).multiplyScalar(Math.abs(slide.distance));
      [0, 0.5, 1].forEach((t, place) => out.push(box(`${name}, door ${["shut", "half open", "open"][place]}`, looks, new T.Matrix4().makeTranslation(along.clone().multiplyScalar(t)).multiply(own), { moves: { what: "door " + door, place }, solid: !place })));
    }
  });
  for (const [k, mesh] of b.roofs.meshes.entries()) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m); mesh.getColorAt(i, color);
    if (Math.abs(m.determinant()) > 1e-12) out.push({ name: `roof ${k ? "ridge" : "slab"} ${i}`, look: "roof " + color.getHexString(), solid: true, triangles: triangles(mesh.geometry, m) });
  }
  // A small piece keeps its plain and its finer faces beside each other.
  const small = inner.details.mesh.geometry;
  if (small.attributes.flatPoint) inner.details.ranges.forEach(({ owner, start, end }, i) => {
    const whole = small.clone(); whole.setIndex(inner.details.indices);
    const tint = whole.attributes.color!, at = inner.details.indices[start]!;
    out.push({ name: `small piece ${i} of room ${owner}`, look: "piece " + [0, 1, 2].map((k) => tint.getComponent(at, k).toFixed(3)).join(), solid: true, triangles: triangles(whole, new T.Matrix4(), "flatPoint", start, end) });
  });
  for (const [i, s] of (studio.effects ?? []).entries()) {
    const at = new T.Vector3(s.x, s.y, s.z).divideScalar(1000), size = new T.Vector3(s.w, s.h, s.d).divideScalar(1000), turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (s.yaw ?? 0) * rad);
    const name = `${s.kind.toLowerCase()} ${i}`;
    if ((s.kind === "Gate" || s.kind === "Lift") && s.track) [0, 0.5, 1].forEach((t, place) => out.push(box(`${name} ${["at rest", "half way", "at the end"][place]}`, "leaf", new T.Matrix4().compose(at.clone().add(new T.Vector3(s.track!.dx, s.track!.dy, s.track!.dz).multiplyScalar(t / 1000)), turn, size), { moves: { what: name, place }, solid: !place })));
    else if (s.kind === "Gate" || s.kind === "Lift") out.push(box(name, "leaf", new T.Matrix4().compose(at, turn, size)));
    else if (s.kind === "Crate" && !s.studioBody) out.push(box(name, name, new T.Matrix4().compose(at, turn, size)));
    else if (s.kind === "Glass") out.push({ name, look: name, solid: false, twoSided: true, triangles: triangles(new T.PlaneGeometry(), new T.Matrix4().compose(at, turn, size)) });
  }
  // As decals.ts and displays.ts lay them down.
  (studio.decals ?? []).forEach((d, i) => {
    if (d.soil) return;
    const n = new T.Vector3(...d.normal).normalize(), turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), d.angle * rad));
    out.push({ name: `mark ${i} (${d.kind})`, look: "mark", solid: false, offset: -3, triangles: triangles(new T.PlaneGeometry(), new T.Matrix4().compose(new T.Vector3(d.x, d.y, d.z).divideScalar(1000).addScaledVector(n, 0.003), turn, new T.Vector3().setScalar(d.size / 1000))) });
  });
  (studio.signs ?? []).forEach((s, i) => {
    if (s.soil) return;
    const turn = new T.Quaternion().setFromEuler(new T.Euler(-(s.tilt ?? 0) * rad, s.yaw * rad, 0, "YXZ")), w = s.width / 1000;
    out.push({ name: `sign ${i} (${s.text})`, look: "sign " + i, solid: false, triangles: triangles(new T.PlaneGeometry(), new T.Matrix4().compose(new T.Vector3(s.x, s.y, s.z).divideScalar(1000).add(new T.Vector3(0, 0, 0.016).applyQuaternion(turn)), turn, new T.Vector3(w, w / 2, 1))) });
  });
  for (const a of models.previewDressing?.(studio.models ?? []) ?? studio.models ?? []) for (const [slot, p] of a.poses.entries()) {
    const copy = models.placement(a.hash, slot);
    if (copy) out.push(...await modelThings(a.model, copy, `${a.model.parts[0]!.name} ${p.x},${p.z}: `, a.hash + slot));
  }
  const { fieldReader } = await import("./src/voxel/field.js"), field = fieldReader(recipe);
  return { things: out, hidden: under((x, y, z) => field(mm(x), mm(y), mm(z)) < 0) };
}

/** The tour's rooms as its build makes them (quest-rooms.mjs), the other stops that have pieces to build with, the two examples that share them, and what people can build. */
export const roomNames = ["guard", "cabin", "lantern", "daylight", "weather", "camp", "bunker", "shelf", "pump-house", "pump-dusk", "ferry", "houses", "neighbors", "doors"] as const;
export async function tourRoom(id: (typeof roomNames)[number]) {
  const { roomFittings, faceCuts } = await import("./src/new-kinds.js"), was = [roomFittings.open, faceCuts.open] as const;
  roomFittings.open = faceCuts.open = true;
  try {
    const { previewLevel, cabinDressing } = await import("./src/preview-levels.js"), same = (r: Recipe) => JSON.parse(JSON.stringify(r)) as Recipe;
    if (id === "guard") return roomThings(same(await previewLevel("bunker")), (await import("./src/guard-dressing.js")).guardDressing(rifleFile()));
    if (id === "cabin") return roomThings(same(await previewLevel("cabin")), cabinDressing(() => true));
    if (id === "lantern") return roomThings(same(await (await import("./wayfarer.mjs" as string)).wayfarer()));
    if (id === "bunker") return roomThings(same((await import("./src/bunker.js")).bunker()));
    if (id === "pump-house" || id === "pump-dusk") return roomThings(same((await import("./src/pump.js")).pumpHouse(id === "pump-dusk")));
    if (id === "ferry") return roomThings(same((await import("./src/ferry-trial.js")).ferryTrial()));
    if (id === "neighbors") return roomThings(same(await neighbors()));
    if (id === "houses") return roomThings(same(await houses()));
    if (id === "doors") return { things: await worldDoors(), hidden: standing("") };
    if (id === "shelf") return roomThings(same(await (await import("./src/furniture-examples.js")).furnishedExample("shelf")));
    if (id === "weather") return roomThings(same((await import("./src/lakeside.js")).lakeside()));
    const stop = id === "camp" ? (await import("./src/quest-camp.js")).campStop : (await import("./src/quest-collections.js")).collections.find((s) => s.id === id)!;
    return roomThings(same((await stop.load()).recipe));
  } finally { [roomFittings.open, faceCuts.open] = was; }
}

/** What people build themselves: in each style a pair of rooms with a doorway between them, once joined and once only side by side, with all trim, and stairs. */
export async function houses(): Promise<Recipe> {
  const { DEFAULTS, normalize } = await import("./src/voxel/recipe.js"), { studio } = await import("./src/voxel/studio.js"), { profiles } = await import("./src/catalog.js");
  type Room = ReturnType<typeof studio>["blocks"][number];
  const blocks: Room[] = [], joints: [number, number][] = [];
  [undefined, ...profiles].forEach((profile, i) => [0, 1, 2].forEach((k) => {
    const room = (x: number, w: number, more: Partial<Room>): Room => ({ type: "room", thickness: 200, finish: "gray", roof: true, trim: true, x, y: 200, z: i * 12000 - 30000, w, d: 8000, h: 3000,
      ...(profile ? { profile } : {}), ...more } as Room);
    const at = k * 18000 - 27000, two = room(at + 7000, 7000, { door: k === 1 ? "+Z" : "-X", tint: 0x8a9a80, ...(k === 2 ? { floors: { above: "+X" } } : {}) } as never);
    if (k === 1) joints.push([blocks.length, blocks.length + 1]);
    blocks.push(room(at, 7000, { door: "+Z", fittings: k ? ["frames"] : ["frames", "door"], ...(k === 1 ? {} : { openings: [{ wall: "+X", offset: 0, width: 1500, height: 2200, sill: 0 }] }) } as never), two);
  }));
  const s = studio();
  return normalize({ seed: 21, boundsMm: DEFAULTS.boundsMm, terrain: { preset: "rolling-hills", baseMm: -50, heightMm: 0 }, edits: [], studio: { ...s, blocks, joints } } as never);
}
/**
 * Two rooms built against each other and not joined, without roofs, so that the tops of their walls show: in each style, along x and
 * along z by turns, with openings that don't match, a narrower or lower neighbor, thin walls, windows, and a pair that is turned.
 */
export const neighborKinds: { name: string; a?: object; b?: object; cut?: [object?, object?]; shift?: number; size?: number; turned?: boolean }[] = [
  { name: "the same" }, { name: "5 mm wider each side", b: { doorWidth: 1510 } }, { name: "2 cm wider", b: { doorWidth: 1520 } }, { name: "much wider", b: { doorWidth: 2400 } },
  { name: "higher door", b: { doorHeight: 2205 } }, { name: "wider and higher", a: { doorWidth: 1300 }, b: { doorWidth: 1310, doorHeight: 2500 } },
  { name: "beside it", shift: 400 }, { name: "a hair beside it", shift: 5 }, { name: "narrower and lower room", size: 3600, b: { h: 2700 } },
  { name: "thin walls", a: { thickness: 100 }, b: { thickness: 100, doorWidth: 1510 } }, { name: "windows", cut: [{ width: 1200, sill: 900, height: 1100 }, { width: 1210, sill: 895, height: 1300 }] },
  { name: "turned", b: { doorWidth: 1510 }, turned: true },
];
export async function neighbors(): Promise<Recipe> {
  const { DEFAULTS, normalize } = await import("./src/voxel/recipe.js"), { studio } = await import("./src/voxel/studio.js"), { profiles } = await import("./src/catalog.js");
  type Room = ReturnType<typeof studio>["blocks"][number];
  const blocks: Room[] = [];
  neighborKinds.forEach((kind, i) => [undefined, ...profiles].forEach((profile, j) => {
    // Every other pair along x: five rows of six, and below them the others in three rows of ten.
    const n = i * 5 + j, m = n >> 1, along = n % 2 === 1, { size = 4600, shift = 0, cut } = kind;
    const x0 = (along ? (m % 6) * 9000 : (m % 10) * 5900) - 30500, z0 = along ? Math.floor(m / 6) * 5900 - 31000 : Math.floor(m / 10) * 9000 + 500;
    const room = (second: boolean, wide: number, from: number, more: object = {}, hole?: object): Room => {
      const u = second ? 4000 : 0, wall = (second ? "-" : "+") + (along ? "X" : "Z");
      return { type: "room", thickness: 200, finish: "gray", trim: true, y: 200, h: 3000, ...(along ? { x: x0 + u, z: z0 + from, w: 4000, d: wide } : { x: x0 + from, z: z0 + u, w: wide, d: 4000 }),
        door: hole ? (along ? "+Z" : "+X") : wall, ...(hole ? { openings: [{ wall, offset: 0, ...hole }] } : {}), ...(second ? { tint: 0x225599 } : {}), ...(profile ? { profile } : {}),
        ...(kind.turned ? { frame: { angle: 300, x: x0 + 4000, z: z0 + 3000 } } : {}), ...more } as Room;
    };
    blocks.push(room(false, 4600, 0, kind.a, cut?.[0]), room(true, size, shift + (4600 - size) / 2, kind.b, cut?.[1]));
  }));
  return normalize({ seed: 21, boundsMm: DEFAULTS.boundsMm, terrain: { preset: "rolling-hills", baseMm: -50, heightMm: 0 }, edits: [], studio: { ...studio(), blocks } } as never);
}
/** The doors to other worlds, as volumes.ts frames them: a wooden one, a thin one, and the two with a picture of the other side. */
export async function worldDoors(): Promise<Thing[]> {
  const { Volumes } = await import("./src/volumes.js"), group = new T.Group(), v = new Volumes(group, {} as never, { onSignal() {} } as never), out: Thing[] = [];
  v.apply((["door", "door", "bitportal", "portal"] as const).map((kind, i) => ({ id: "d" + i, kind, channel: 1, x: i * 3000, y: 0, z: 0, w: 1200, h: 2200, d: i === 1 ? 100 : 200, yaw: 0 })) as never);
  group.updateMatrixWorld(true);
  const m = new T.Matrix4(), color = new T.Color();
  for (const o of group.children) {
    if (o instanceof T.InstancedMesh) for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m); o.getColorAt(i, color);
      out.push({ name: "frame piece " + i, look: color.getHexString(), solid: true, triangles: triangles(o.geometry, m) });
    } else if (o instanceof T.Mesh) out.push({ name: o.name, look: o.name, solid: o.geometry.type === "BoxGeometry", twoSided: o.material.side === T.DoubleSide, triangles: triangles(o.geometry, o.matrixWorld) });
  }
  return out;
}

export const rifleFile = () => readFileSync(new URL("./rifle-trial/rifle.forge-model.json", import.meta.url), "utf8");
/** The furniture and small things, the bunker's own models and the rifle, by name. */
export async function allModels(): Promise<[string, Model][]> {
  const { furnitureModels } = await import("./src/furniture-models.js"), { bunker } = await import("./src/bunker.js"), { readModel } = await import("./src/studio-file.js");
  const own = (bunker(true).studio!.models ?? []).map((a): [string, Model] => ["bunker " + a.model.parts[0]!.name.toLowerCase(), a.model]);
  const { onItsSide } = await import("./src/guard-dressing.js"), rifle = readModel(rifleFile()).model;
  return [...Object.entries(furnitureModels).map(([name, make]): [string, Model] => [name, make()]), ...own, ["rifle", rifle], ["rifle on its side", onItsSide(rifle)]];
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()!)) {
  const { clashes, safeGap } = await import("./same-plane.js"), asked = process.argv.slice(2).filter((a) => !a.startsWith("--")), most = Number(process.argv.find((a) => a.startsWith("--most="))?.slice(7) ?? 40);
  const want = (name: string) => !asked.length || asked.includes(name) || asked.some((a) => name.startsWith(a + ":"));
  const tell = (name: string, list: ReturnType<typeof clashes>, ms: number) => {
    console.log(`${name}: ${list.length} spots, ${(list.reduce((n, c) => n + c.area, 0) / 100).toFixed(1)} cm² (${(ms / 1000).toFixed(1)} s)`);
    for (const c of list.slice(0, most)) console.log(`  ${c.a}  |  ${c.b}: ${(c.area / 100).toFixed(1)} cm², ${c.size.join(" x ")} mm at ${c.at.join(", ")}, facing ${c.normal.join(",")}, ${c.gap} mm apart`);
  };
  for (const id of roomNames) {
    if (!want(id)) continue;
    const { things, hidden } = await tourRoom(id), began = performance.now();
    tell(`${id} (${things.length} things)`, clashes(things, { gap: safeGap(sight.room), hidden, least: 25 }), performance.now() - began);
  }
  if (!asked.length || asked.some((a) => a.startsWith("rifle") || a.startsWith("models"))) for (const [name, model] of await allModels()) {
    if (!want("models:" + name) && !asked.includes("models") && !(name.startsWith("rifle") && asked.includes("rifle"))) continue;
    const began = performance.now(), list = clashes(await modelThings(model), { gap: safeGap(sight.model), hidden: standing(name), least: 1 });
    if (list.length) tell(name, list, performance.now() - began); else console.log(`${name}: 0`);
  }
}
