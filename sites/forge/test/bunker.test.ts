import { expect, it } from "vitest";
import { Group, InstancedMesh, Mesh, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { bunker, rooms, spots, ways, type Room } from "../src/bunker.js";
import { designs, offered } from "../src/decal-data.js";
import { checkArrival } from "../src/entities.js";
import { Forge } from "../src/forge.js";
import { Landscape, waterHeight } from "../src/landscape.js";
import { checked, pack, sculptBudget, unpack } from "../src/library.js";
import { opening } from "../src/opening.js";
import { modelTriangles } from "../src/studio-assets.js";
import { Parts } from "../src/studio-mesh.js";
import { Motion } from "../src/timeline.js";
import { architecture, validateClearance } from "../src/voxel/architecture.js";
import { BasinCache } from "../src/voxel/basins.js";
import { canonical } from "../src/voxel/canonical.js";
import { candidateChunks, chunkField, fieldReader } from "../src/voxel/field.js";
import { studio } from "../src/voxel/studio.js";
import { sockets } from "../src/voxel/joints.js";
import { meshChunk } from "../src/voxel/mc.js";
import { FORMAT, newRecipe, normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { waterGeometry } from "../src/water-geometry.js";
import { bounds } from "../src/zones.js";

const world = bunker(), s = world.studio!, field = fieldReader(world);
const block = (name: Room) => s.blocks[rooms.indexOf(name)]!;

it("asks for a newer Forge by name where it has marks that older ones refuse", () => {
  const with_ = (kind: (typeof designs)[number]) => normalize({ ...newRecipe(1), studio: { ...studio(), decals: [{ ...s.decals![0]!, kind }] } }).format ?? 0;
  expect([with_("Ash"), with_("Split"), with_("Hairline"), with_("Settling")]).toEqual([0, 22, 22, 22]);
});

it("is a valid world, always the same one, and opens as it was saved", async () => {
  expect(world.format ?? 0).toBeLessThanOrEqual(FORMAT);
  expect(recipeText(bunker())).toBe(recipeText(world));
  const again = normalize(JSON.parse(recipeText(world)));
  expect(recipeText(again)).toBe(recipeText(world));
  expect(await stateRoot(again)).toBe(await stateRoot(world));
  // As My Worlds keeps it, and reads it back.
  const kept = await pack(new TextEncoder().encode(recipeText(world)));
  const opened = checked(JSON.parse(new TextDecoder().decode(await unpack(kept))));
  expect(await stateRoot(opened)).toBe(await stateRoot(world));
  expect(sculptBudget(world)).toBeLessThan(600_000_000);
  // What the editor asks when a room is placed: nothing stands in a passage or over a step.
  expect(() => validateClearance(s)).not.toThrow();
});

it("opens by its address, with room for eight to arrive", async () => {
  const o = await opening(new URL("https://forge.test/?example=bunker"));
  expect([o.from, o.refused, recipeText(o.recipe) === recipeText(world)]).toEqual(["recipe", undefined, true]);
  const f = visitor([]);
  expect(checkArrival(s.entities![0]!, { height: (x, z) => field.top(x, z), water: () => -Infinity, clear: (x, _y, z) => f.canStand(x / 1000, z / 1000) }).message).toBe("8/8 clear");
});

it("has rock over every room and none in one", () => {
  const poking: string[] = [], open: string[] = [];
  for (const name of rooms) {
    const { x, y, z, w, d, h, thickness: t } = block(name);
    for (let u = x + t; u <= x + w - t; u += 200) for (let v = z + t; v <= z + d - t; v += 200) {
      for (let e = y + 100; e <= y + h; e += 200) if (field(u, e, v) <= 0) poking.push([name, u, e, v].join());
      // The yard is cut into the hill as far as a metre over the two rooms at the front. Their roofs close them there.
      if ((name === "entrance" || name === "guard") && v > 7000) continue;
      if (field.top(u, v) < y + h + 180 + 400) open.push([name, u, v, field.top(u, v)].join());
    }
  }
  expect(poking).toEqual([]);
  expect(open).toEqual([]);
});

/** The Forge's own questions about where somebody may stand, on the bunker, with these doors open. */
function visitor(opened: number[]) {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.soil = b.terrain = field.top;
  b.apply(s);
  const gates = s.effects!.filter((e) => e.kind === "Gate").map((e) => {
    const m = new Motion(e, new Vector3(e.x, e.y, e.z).multiplyScalar(0.001));
    if (opened.includes(e.channel)) m.update(0, true, 1);
    return m;
  });
  const solid = s.zones!.filter((z) => z.kind === "boundary").map(bounds);
  return Object.assign(Object.create(Forge.prototype) as Forge, {
    recipe: () => world, view: { active: false }, blockout: b, readers: new WeakMap(), readerBeds: new BasinCache(), lastHead: new Vector3(0, 1.65, 0), groundOffset: 0, published: true, built: true,
    fx: { platform: (_x: number, _z: number, _from: number, floor: number | null) => floor, clear: (x: number, y: number, z: number, h: number) => gates.every((g) => g.clear(x, y, z, h)) },
    volumes: { clear: (x: number, y: number, z: number, h: number) => !solid.some((inside) => inside(x, y, z, h, 0.25)) },
    displays: { clear: () => true },
  });
}
/** Every place that can be walked to from a spot in steps of 20 cm: the floor under each, by its place. */
function walk(from: keyof typeof spots, opened: number[]) {
  const f = visitor(opened), [x, floor, z] = spots[from], STEP = 0.2, seen = new Set<string>(), key = (i: number, j: number, y: number) => i + "," + j + "," + Math.round(y * 5);
  const start = { i: Math.round(x / 1000 / STEP), j: Math.round(z / 1000 / STEP), y: floor / 1000 }, todo = [start];
  f.groundOffset = start.y;
  expect(f.canStand(start.i * STEP, start.j * STEP), "stand at " + from).toBe(true);
  seen.add(key(start.i, start.j, start.y));
  while (todo.length) {
    const at = todo.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const i = at.i + di, j = at.j + dj, u = i * STEP, v = j * STEP;
      // Not round the hill: only the yard and the cutting at the way out, so that what is reached is reached through the bunker.
      if (v > 8 ? u < -4 || u > 9 || v > 21 : u > 16.7 && (u > 25 || Math.abs(v + 13.5) > 2)) continue;
      f.groundOffset = at.y;
      f.lastHead!.set(at.i * STEP, 1.65, at.j * STEP);
      if (!f.canStand(u, v)) continue;
      const y = f.footing(world, u, v, at.y + 1.2, at.y + 0.501)!, k = key(i, j, y);
      // Nor over it, nor down from a height: a way goes both ways, or it isn't one.
      if (y > 0.6 || Math.abs(y - at.y) > 0.5 || seen.has(k)) continue;
      seen.add(k);
      todo.push({ i, j, y });
    }
  }
  return (name: keyof typeof spots) => { const [a, y, c] = spots[name]; return seen.has(key(Math.round(a / 1000 / STEP), Math.round(c / 1000 / STEP), y / 1000)); };
}
const inside = Object.keys(spots).filter((n) => n !== "outside" && n !== "way out") as (keyof typeof spots)[];

it("can be walked from the yard through every room to the second way out, and back", () => {
  const all = [1, 2, 3, 4];
  const there = walk("outside", all), back = walk("way out", all);
  expect(inside.filter((n) => !there(n))).toEqual([]);
  expect(there("way out")).toBe(true);
  expect(inside.filter((n) => !back(n))).toEqual([]);
  expect(back("outside")).toBe(true);
}, 60_000);

it("is closed by its doors, each of them", () => {
  const reach = (from: keyof typeof spots, opened: number[]) => { const to = walk(from, opened); return inside.filter(to); };
  expect(reach("outside", [])).toEqual([]);
  expect(reach("outside", [1])).toEqual(["entrance", "guard", "corridor", "control", "plant", "store", "stairs"]);
  expect(reach("outside", [1, 3])).toEqual(["entrance", "guard", "corridor", "control", "plant", "store", "lab", "clean room", "stairs"]);
  // With the lower door open and the way out shut there is still a way to the lobby, but none past it.
  expect(walk("corridor", [2])("escape lobby")).toBe(true);
  expect(walk("corridor", [2])("way out")).toBe(false);
  expect(walk("outside", [1, 3, 4])("way out")).toBe(false);
  expect(reach("way out", [4])).toEqual(["flooded", "pumps", "vault", "escape stairs", "escape lobby"]);
  expect(ways.flatMap(([, , channel]) => channel ?? [])).toEqual([1, 3, 2, 4]);
}, 60_000);

const cuts = sockets(s.blocks, s.joints ?? []);
const boxes = s.blocks.flatMap((b, i) => architecture(b, cuts[i] ?? {}));
const filled = (x: number, y: number, z: number) => boxes.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h && z > b.z && z < b.z + b.d);

it("has its marks and signs flat on something, and no copy stuck in a wall", () => {
  const wrong: unknown[] = [];
  for (const { x, y, z, size, normal } of s.decals!) {
    const [a, b, c] = normal.map((v) => v / 1000) as [number, number, number], r = size * 0.35;
    const reach = [[0, 0, 0], ...[r, -r].flatMap((v) => [[v, 0, 0], [0, v, 0], [0, 0, v]])].filter(([i, j, k]) => !(i! * a + j! * b + k! * c));
    if (filled(x + a * 15, y + b * 15, z + c * 15) || reach.some(([i, j, k]) => !filled(x - a * 15 + i!, y - b * 15 + j!, z - c * 15 + k!))) wrong.push(["mark", x, y, z]);
  }
  for (const g of s.signs!) {
    const a = (g.yaw * Math.PI) / 180, nx = Math.sin(a), nz = Math.cos(a);
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const x = g.x + (nz * u * g.width) / 2, y = g.y + (v * g.width) / 4, z = g.z - (nx * u * g.width) / 2;
      if (!filled(x - nx * 30, y, z - nz * 30) || filled(x + nx * 30, y, z + nz * 30)) wrong.push(["sign", g.text, u, v]);
    }
  }
  for (const { model, poses } of s.models!) for (const p of poses) {
    const k = p.scale / 100, turned = p.yaw % 180 !== 0, back = p.yaw === 180 || p.yaw === 270 ? -1 : 1, y = p.y + (p.liftMm ?? 0);
    for (const q of model.parts) {
      // The water is one sheet through all the lower rooms, and runs on through their walls.
      if (q.name === "Water") continue;
      // Quarter turns only: x and z change places, and one of the two its sign.
      const u = turned ? q.z * back : q.x * back, v = turned ? -q.x * back : q.z * back, w = turned ? q.depth : q.width, d = turned ? q.width : q.depth;
      const lo = [p.x + (u - w / 2) * k, y + (q.y - q.height / 2) * k, p.z + (v - d / 2) * k], hi = [p.x + (u + w / 2) * k, y + (q.y + q.height / 2) * k, p.z + (v + d / 2) * k];
      if (boxes.some((b) => lo[0]! < b.x + b.w - 15 && hi[0]! > b.x + 15 && lo[1]! < b.y + b.h - 15 && hi[1]! > b.y + 15 && lo[2]! < b.z + b.d - 15 && hi[2]! > b.z + 15)) wrong.push(["copy", q.name, p]);
    }
  }
  expect(wrong).toEqual([]);
});

it("shows no mark twice in one room, unless far apart, turned and at another size", () => {
  const alike: string[] = [], marks = s.decals!.filter((d) => d.kind !== "Hazard");
  const inRoom = (d: { x: number; y: number; z: number; normal: number[] }) => {
    // Half a metre off its surface, so on the inner side of its wall.
    const [x, y, z] = [d.x + d.normal[0]! / 2, d.y + d.normal[1]! / 2, d.z + d.normal[2]! / 2];
    return rooms.findLast((n) => { const b = block(n); return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h && z > b.z && z < b.z + b.d; }) ?? "outside";
  };
  for (const [i, a] of marks.entries()) for (const b of marks.slice(i + 1)) {
    if (a.kind !== b.kind || inRoom(a) !== inRoom(b)) continue;
    const turn = Math.abs(((a.angle - b.angle + 540) % 360) - 180), size = Math.max(a.size, b.size) / Math.min(a.size, b.size);
    if (a.kind === "Damp" || turn < 40 || size < 1.5 || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 4000) alike.push([a.kind, inRoom(a), a.x, a.z, b.x, b.z].join());
  }
  expect(alike).toEqual([]);
});

it("shows each picture of a crack once on a level, so no two rooms there have the same", () => {
  const cracks = s.decals!.filter((d) => ["Crack", "Split", "Hairline", "Settling"].includes(d.kind)), upper = cracks.filter((d) => d.y > -500), lower = cracks.filter((d) => d.y <= -500);
  for (const level of [upper, lower]) expect(new Set(level.map((d) => d.kind)).size).toBe(level.length);
});

it("adds its new cracks after the marks that saved worlds have, and offers them in no menu yet", () => {
  expect(designs).toEqual(["Crack", "Splatter", "Damp", "Scuff", "Impact", "Lath", "Pothole", "Hazard", "Ash", "Split", "Hairline", "Settling"]);
  expect(offered).toEqual(designs.slice(0, 9));
});

it("shows the drafting grid nowhere, with one finish for all concrete and one for all steel", () => {
  // The grid is drawn on a piece without cladding.
  expect(s.blocks.filter((b) => !b.cladding)).toEqual([]);
  expect(Object.keys(s.paint!.finishes!)).toEqual(["gray", "orange", "water", "deep"]);
  expect(new Set(s.models!.flatMap((m) => (m.model.glaze ? JSON.stringify(m.model.glaze) : []))).size).toBe(3);
  // Paint and linings lie under the marks, which are drawn 3 mm out. Ceilings hide the roofs, which take no material.
  for (const name of rooms) { const b = block(name); expect(filled(b.x + b.w / 2, b.y + b.h - 1, b.z + b.d / 2), name).toBe(true); expect(filled(b.x + b.w / 2, b.y + b.h - 3, b.z + b.d / 2), name).toBe(false); }
});

it("hangs no light so close to a wall or a ceiling that it burns out", () => {
  const close: string[] = [];
  for (const l of s.lights) {
    // The brightest spot of a surface is the one nearest to the point: power over the square of the distance, in metres.
    const d = Math.min(...boxes.map((b) => Math.hypot(Math.max(b.x - l.x, 0, l.x - b.x - b.w), Math.max(b.y - l.y, 0, l.y - b.y - b.h), Math.max(b.z - l.z, 0, l.z - b.z - b.d)) / 1000));
    if (l.power / d ** 2 > 14) close.push([l.x, l.y, l.z, l.power, d.toFixed(2)].join());
  }
  expect(close).toEqual([]);
});

it("lights the room one stands in, and what one should walk towards, with the four lamps that shine", () => {
  // As the Forge chooses: the least distance for its range, from eye height. One that shines already counts as a bit nearer, so a lamp must win even if all others do.
  const wins = (x: number, floor: number, z: number) => { const far = s.lights.map((l) => ((l.x - x) ** 2 + (l.y - floor - 1600) ** 2 + (l.z - z) ** 2) / l.range! ** 2); return s.lights.filter((_, i) => far.filter((d, j) => j !== i && d * 0.82 < far[i]!).length < 4); };
  const shines = (x: number, floor: number, z: number, lx: number, lz: number) => wins(x, floor, z).some((l) => l.x === lx && l.z === lz);
  const within = (l: { x: number; y: number; z: number }, name: Room) => { const b = s.blocks[rooms.indexOf(name)]!; return l.x > b.x && l.x < b.x + b.w && l.y > b.y && l.y < b.y + b.h && l.z > b.z && l.z < b.z + b.d; };
  expect(rooms.filter((name) => !wins(...spots[name]).some((l) => within(l, name)))).toEqual([]);
  // The foot of the stairs from their top, the far end of the passage, the clean room behind the lab's dark half; down the corridor, into control, and back out of it; the way out's stairs from the lobby; over the door, and the guard's window, from the yard.
  expect([shines(0, 0, -14200, 0, -22750), shines(2200, -3000, -22500, 11400, -22500), shines(2400, 0, -5300, 11200, -8300),
    shines(0, 0, 2600, 0, -4200), shines(0, 0, 2600, 4500, 0), shines(6800, 0, 1800, 0, 1000), shines(15000, 0, -12000, 15000, -17500), shines(1500, -50, 18000, 0, 8980), shines(1500, -50, 18000, 4200, 6000)]).toEqual(Array(9).fill(true));
});

it("has water 15 cm deep on the lower floor, and none above", () => {
  const plan = new Landscape(256);
  plan.compile(s, [], () => true);
  const [x, floor, z] = spots.flooded;
  expect(waterHeight(plan, x, z) - floor).toBe(150);
  expect(waterHeight(plan, 0, 6000)).toBeLessThan(-300);
});

it("uses what the note says", async () => {
  const copies = s.models!.reduce((n, a) => n + a.poses.length, 0), crates = s.effects!.filter((e) => e.kind === "Crate").length;
  const used = new Set([...[...s.zones!.filter((z) => z.kind !== "boundary"), ...s.signs!.filter((g) => g.action !== "none"), ...s.effects!].map((e) => e.channel), ...s.rules!.map((r) => r.channel)].filter(Boolean));
  expect({ pieces: s.blocks.length, models: s.models!.length, copies, lights: s.lights.length, marks: s.decals!.length, signs: s.signs!.length, signals: used.size,
    rules: s.rules!.length, crates, effects: s.effects!.length, volumes: s.zones!.length, strokes: world.edits.length })
    .toEqual({ pieces: 157, models: 8, copies: 64, lights: 24, marks: 37, signs: 16, signals: 14, rules: 8, crates: 8, effects: 24, volumes: 21, strokes: 19 });
});

it("costs what the note says, counted from what builds the shapes", async () => {
  const tri = (m: Mesh) => (m.geometry.index?.count ?? m.geometry.attributes.position?.count ?? 0) / 3;
  const group = new Group(), b = new Blockout(new Scene(), group, groundMaterial());
  b.soil = b.terrain = field.top;
  b.apply(s);
  const building = { draws: 0, triangles: 0 }, terrain = { draws: 0, triangles: 0 }, copies = { draws: 0, triangles: 0 };
  group.traverseVisible((m) => { if (m instanceof InstancedMesh && m.count) { building.draws++; building.triangles += tri(m) * m.count; } });
  for (const key of candidateChunks(world)) {
    const n = meshChunk(chunkField(world, key), world.grid.cellMm).indices.length / 3;
    if (n) { terrain.draws++; terrain.triangles += n; }
  }
  for (const { model, poses } of s.models!) {
    const parts = new Parts();
    parts.draw(model);
    expect(parts.triangles).toBe(modelTriangles(model));
    copies.draws += parts.compact(2).children.length;
    copies.triangles += parts.triangles * poses.length;
  }
  const plan = new Landscape(256);
  plan.compile(s, [], () => true);
  const water = tri(new Mesh(waterGeometry(plan)));
  // Packed as a saved world is, with and without each list.
  const size = async (r: unknown) => (await pack(new TextEncoder().encode(canonical(r)))).length, whole = await size(world), bytes: Record<string, number> = { whole };
  for (const k of ["blocks", "models", "lights", "decals", "signs", "zones", "rules", "effects"] as const) {
    const r = structuredClone(world);
    delete (r.studio as unknown as Record<string, unknown>)[k];
    bytes[k] = whole - (await size(r));
  }
  const without = async (change: (r: typeof world) => void) => { const r = structuredClone(world); change(r); return whole - (await size(r)); };
  bytes.poses = await without((r) => { for (const a of r.studio!.models!) a.poses.length = 1; });
  bytes.crates = await without((r) => { r.studio!.effects = r.studio!.effects!.filter((e) => e.kind !== "Crate"); });
  bytes.edits = await without((r) => { r.edits = []; });
  bytes.paint = await without((r) => { r.studio!.paint!.finishes = {}; delete r.studio!.paint!.tile; });
  expect({ building, terrain, copies, water }).toEqual({ building: { draws: 2, triangles: 3840 }, terrain: { draws: 93, triangles: 248416 }, copies: { draws: 16, triangles: 14140 }, water: 512 });
  // Another zlib packs a little differently, so to the nearest few per cent only.
  const note = { whole: 13932, blocks: 2872, models: 5432, poses: 552, lights: 416, decals: 800, signs: 628, zones: 452, rules: 204, effects: 836, crates: 160, edits: 592, paint: 608 };
  for (const [k, n] of Object.entries(note)) expect(Math.abs(bytes[k]! - n), k + " " + bytes[k]).toBeLessThan(40 + n * 0.05);
}, 60_000);
