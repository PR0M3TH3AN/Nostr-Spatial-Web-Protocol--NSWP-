import { readFileSync } from "node:fs";
import { expect, it, test } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import { BufferAttribute, Color, Group, type Material, Matrix4, MeshBasicMaterial, Scene, Vector3, type InstancedMesh, type Mesh } from "three";
import { appearance, baseColor } from "../src/appearance-tools.js";
import { Blockout } from "../src/blockout.js";
import { original } from "../src/catalog.js";
import { deleteWall, restoreWall } from "../src/delete-chosen.js";
import type { Forge } from "../src/forge.js";
import { pull } from "../src/handles.js";
import { restyle } from "../src/kits.js";
import { materialUsers } from "../src/material-links.js";
import { wallMaterials } from "../src/new-kinds.js";
import { kindOf, skinVertex, slotGLSL } from "../src/skin-draw.js";
import { skinTools } from "../src/skin-tools.js";
import { architecture, extendRoom, validateClearance } from "../src/voxel/architecture.js";
import { bay, clipCorner, pullEdge } from "../src/voxel/face-edit.js";
import { rotate, translate } from "../src/voxel/frame.js";
import { resize } from "../src/voxel/joints.js";
import type { Host } from "../src/voxel/openings.js";
import { FORMAT, normalize, newRecipe, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { beside, ends, lineUp, onFace, ownSkin, patternAt, putSkin, skinOf, wallSlots, worldBasis, type Flat, type Side, type Skin } from "../src/voxel/skins.js";
import { knots, reshape, type Point } from "../src/voxel/sketch.js";
import { layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 1000, y: 1000, z: 2000, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", ...more });
const skin = (on: Host | Flat, side?: Side, more: Partial<Skin> = {}): Skin => ({ on, ...(side ? { side } : {}), finish: "rock", ...more });
const placed = { x: 130, y: -70, turn: 30, scale: 150 };
const world = (...blocks: Block[]): Recipe => ({ ...newRecipe(1), studio: { ...studio(), blocks } });
const build = (...blocks: Block[]) => layout({ ...studio(), blocks });
const all = (more: Partial<Skin> = placed) => (["-Z", "+X", "+Z", "-X"] as const).flatMap((w) => [skin(w, "out", more), skin(w, "in", more)]);
/** What the pattern shows at a place in the world, by the saved numbers. */
const shows = (b: Block, on: Host | Flat, side: Side | undefined, at: [number, number, number]) => patternAt(skinOf(b, on, side)!, onFace(worldBasis(b, on, side), at));
const close = (a: readonly number[], b: readonly number[], digits = 2) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, digits));

// ---------------------------------------------------------------- the saved form
test("a world without such a wall is written as before; one with it asks for format 22 and opens the same", () => {
  const plain = normalize(world(room({ gone: ["+X"] })));
  expect(plain.format).toBe(20);
  expect(recipeText(plain)).not.toContain("skins");
  const own = normalize(world(room({ skins: [skin("ceiling"), skin("+X", "in", { tint: 0, cladding: "stone" }), skin("+X", "out", { x: 0, y: -0, turn: 0, scale: 100 }), skin("-Z", "out", placed)] })));
  expect([own.format, FORMAT >= 22]).toEqual([22, true]);
  // One order, and nothing written that equals the default.
  expect(own.studio!.blocks[0]!.skins).toEqual([skin("-Z", "out", placed), skin("+X", "out"), skin("+X", "in", { cladding: "stone", tint: 0 }), skin("ceiling")]);
  const text = recipeText(own);
  expect(recipeText(normalize(JSON.parse(text)))).toBe(text);
});

test("an old world keeps every byte", () => {
  const text = readFileSync(new URL("../lantern-tarn.json", import.meta.url), "utf8"), old = normalize(JSON.parse(text));
  expect(JSON.parse(recipeText(old))).toEqual(JSON.parse(text));
  expect(recipeText(normalize(JSON.parse(recipeText(old))))).toBe(recipeText(old));
});

test("only a face that is there takes a material, once, in whole numbers", () => {
  const no = (b: Block) => expect(() => normalize(world(b)));
  no(room({ skins: [] })).toThrow("Only a room");
  no({ ...room({ skins: [skin("+X", "out")] }), type: "wall" }).toThrow("Only a room");
  no(room({ skins: [skin("+X")] })).toThrow("Unknown wall");
  no(room({ skins: [skin("floor", "in")] })).toThrow("Unknown wall");
  no(room({ skins: [skin(0, "in")] })).toThrow("Unknown wall");
  no(room({ skins: [skin("+X", "out"), skin("+X", "out")] })).toThrow("One material");
  no(room({ gone: ["+X"], skins: [skin("+X", "out")] })).toThrow("gone");
  no(room({ skins: [skin("+X", "out", { finish: "water" as never })] })).toThrow("Unknown material");
  no(room({ skins: [skin("+X", "out", { cladding: "gold" as never })] })).toThrow("Unknown cladding");
  no(room({ skins: [{ ...skin("+X", "out"), note: 1 } as never] })).toThrow("Invalid");
  for (const bad of [{ x: 0.5 }, { x: 1_000_001 }, { y: NaN }, { turn: 360 }, { turn: -1 }, { scale: 9 }, { scale: 1001 }, { tint: -1 }])
    no(room({ skins: [skin("+X", "out", bad)] })).toThrow("limits");
});

// ---------------------------------------------------------------- what other tools do to the room
test("a pattern stays where it is while any wall is pulled, in a turned building too", () => {
  for (const frame of [undefined, { angle: 3000, x: 4000, z: 4500 }]) for (const side of ["+X", "-X", "+Z", "-Z", "up"] as const) {
    const b = room({ skins: [...all(), skin("floor", undefined, placed), skin("ceiling", undefined, placed)], ...(frame ? { frame } : {}) }), text = JSON.stringify(b);
    const next = pull(b, side, side.startsWith("-") ? -1500 : 1500);
    expect(next).not.toEqual(b);
    for (const k of b.skins!) for (const at of [[3000, 1500, 4000], [2500, 2000, 6100]] as [number, number, number][])
      close(shows(next, k.on, k.side, at), shows(b, k.on, k.side, at), 5);
    expect(JSON.stringify(b)).toBe(text);
    layout({ ...studio(), blocks: [next] });
  }
});

test("moved or turned as a whole, the pattern goes along: nothing in the list changes", () => {
  const s = build(room({ skins: all() })), before = s.blocks[0]!;
  translate(s, 0, 1250, -500); rotate(s, 0, 4500);
  expect(s.blocks[0]!.skins).toEqual(before.skins);
  expect(s.blocks[0]!.frame?.angle).toBe(4500);
});

test("a new style, new windows and exact sizes leave it alone", () => {
  const s = build(room({ skins: all() })), skins = s.blocks[0]!.skins;
  restyle(s, 0, "timber", false);
  resize(s, 0, { ...s.blocks[0]!, w: 7000 });
  Object.assign(s.blocks[0]!, { roof: true, windows: true, trim: true, cladding: "stone", finish: "orange", openings: [{ wall: "+X", offset: 0, width: 1200, sill: 900, height: 1200 }] });
  expect(layout(s).blocks[0]!.skins).toEqual(skins);
});

test("pulling a shared wall keeps the pattern of the room next door in place", () => {
  const s = build(room(), room({ x: 7000, skins: all() })), other = s.blocks[1]!;
  s.joints = [[0, 1]];
  resize(s, 0, { ...s.blocks[0]!, w: 7000 });
  expect(s.blocks[1]).toMatchObject({ x: 8000, w: 5000 });
  close(shows(s.blocks[1]!, "+Z", "out", [9000, 1500, 7000]), shows(other, "+Z", "out", [9000, 1500, 7000]), 5);
});

test("a cut corner, a pulled edge and a moved corner take the pattern along under the wall's new number", () => {
  const b = room({ skins: all() }), named = { "-Z": 0, "+X": 1, "+Z": 2, "-X": 3 } as const;
  const at = { "-Z": [3000, 1500, 2000], "+X": [7000, 1500, 4000], "+Z": [3000, 1500, 7000], "-X": [1000, 1500, 4000] } as Record<string, [number, number, number]>;
  for (const corner of [0, 1, 2, 3]) {
    const cut = clipCorner(b, corner, 1000), [read] = build(cut).blocks;
    expect(read!.skins).toHaveLength(8);
    for (const w of ["-Z", "+X", "+Z", "-X"] as const) for (const side of ["in", "out"] as const)
      close(shows(cut, named[w] + Number(named[w] >= corner), side, at[w]!), shows(b, w, side, at[w]!), 2);
    // Its own new face shows the room's material.
    expect(skinOf(cut, corner, "out")).toBeUndefined();
    const pulled = pullEdge(cut, 1, 300, 300, 50);
    for (const k of cut.skins!) { const p = knots(cut)[k.on as number]!; close(shows(pulled, k.on, k.side, [p[0], 1500, p[1]]), shows(cut, k.on, k.side, [p[0], 1500, p[1]]), 2); }
  }
});

test("a bay leaves the rest of its wall covered and goes on round its corners", () => {
  const b = room({ skins: [skin("+Z", "out", placed), skin("+Z", "in", placed), skin("-X", "out")] });
  for (const depth of [1000, -1000]) {
    const next = bay(b, 2, 2000, depth), read = build(next).blocks[0]!;
    expect(read.skins!.filter((k) => k.side === "out").map((k) => k.on)).toEqual([2, 3, 4, 5, 6, 7]);
    for (const on of [2, 4, 6]) close(shows(next, on, "out", [6000, 1500, 7000]), shows(b, "+Z", "out", [6000, 1500, 7000]), 2);
    for (const side of ["out", "in"] as const) for (const [from, to] of [[2, 3], [6, 5]] as const) {
      const [p, q] = [ends(next, from, side), ends(next, to, side)], hit = Math.hypot(p[1][0] - q[0][0], p[1][1] - q[0][1]) < 1 ? [p[1], q[0]] : [p[0], q[1]];
      close(shows(next, from, side, [hit[0]![0], 1700, hit[0]![1]]), shows(next, to, side, [hit[1]![0], 1700, hit[1]![1]]), 2);
    }
  }
});

test("a wall that is taken out takes its materials with it, and a new wing starts plain", () => {
  const s = build(room({ skins: [...all(), skin("floor")] })), first = structuredClone(s);
  extendRoom(s, 0, "+X", 4000);
  expect([s.blocks[1]!.skins, s.blocks[0]!.skins!.length]).toEqual([undefined, 9]);
  const one = structuredClone(first);
  deleteWall(one, 0, "+X");
  expect(one.blocks[0]!.skins!.map((k) => k.on)).not.toContain("+X");
  expect(layout(one).blocks[0]!.skins).toHaveLength(7);
  restoreWall(one, 0, "+X");
  expect(skinOf(one.blocks[0]!, "+X", "out")).toBeUndefined();
});

test("a new material is no reason to look at the stairs again", () => {
  const s = build(room({ steps: 900, y: 3000 }), room({ x: 1000, z: 7000, y: 2000, w: 6000, d: 3000 })), next = structuredClone(s);
  next.blocks[0]!.skins = [skin("+X", "out")];
  expect(() => validateClearance(s)).toThrow("clear");
  expect(() => validateClearance(next, s)).not.toThrow();
});

// ---------------------------------------------------------------- lining up
test("the pattern goes on round every corner of a room and at any turn and size", () => {
  const order = ["+Z", "+X", "-Z", "-X"] as const; // to the right, seen from outside
  for (const how of [{}, placed, { x: -4321, turn: 200, scale: 35 }]) for (const side of ["out", "in"] as const) for (const [i, from] of order.entries()) {
    const to = order[(i + (side === "out" ? 1 : 3)) % 4]!, s = build(room({ skins: [skin(from, side, how)] })), b = s.blocks[0]!;
    const [next] = beside(s, 0, to, side);
    expect(next!.skin.on).toBe(from);
    putSkin(b, to, side, { ...skin(to, side), ...next!.placing });
    const edge = ends(b, from, side)[1], same = ends(b, to, side)[0];
    close(edge, same, 6);
    for (const y of [1000, 2345, 4000]) close(shows(b, from, side, [edge[0], y, edge[1]]), shows(b, to, side, [edge[0], y, edge[1]]), 9);
  }
});

test("it goes on along a straight wall of the room beside it, on another height, and between turned floors", () => {
  const s = build(room({ skins: [skin("+Z", "out", placed), skin("+Z", "in", placed)] }), room({ x: 7000, y: 1400 }));
  for (const side of ["out", "in"] as const) {
    const [k] = beside(s, 1, "+Z", side);
    putSkin(s.blocks[1]!, "+Z", side, { ...skin("+Z", side), ...k!.placing });
    for (const at of [[7000, 2000, 7000], [8000, 3000, 7000]] as [number, number, number][])
      close(shows(s.blocks[0]!, "+Z", side, at), shows(s.blocks[1]!, "+Z", side, at), 9);
  }
  // The third room is turned: its floor turns the pattern back.
  const f = build(room({ skins: [skin("floor", undefined, placed)] }), room({ x: 7100, frame: { angle: 9000, x: 9600, z: 4500 } })), [k] = beside(f, 1, "floor");
  putSkin(f.blocks[1]!, "floor", undefined, { ...skin("floor"), ...k!.placing });
  for (const at of [[7100, 1000, 3000], [8000, 1000, 5000]] as [number, number, number][]) close(shows(f.blocks[0]!, "floor", undefined, at), shows(f.blocks[1]!, "floor", undefined, at), 3);
  expect(beside(build(room(), room({ x: 7000 })), 0, "+Z", "out")).toEqual([]);
});

test("lining up is one point and one angle", () => {
  expect(lineUp({ x: 100, y: 20, turn: 10, scale: 200 }, [6000, 0], [0, 0])).toEqual({ x: -5900, y: 20, turn: 10, scale: 200 });
  expect(lineUp({ turn: 350 }, [1000, 0], [0, 0], 90)).toEqual({ y: -1000, turn: 80 });
  close(patternAt({ x: 100, turn: 90, scale: 200 }, [100, 1000]), [0.5, 0], 9);
});

// ---------------------------------------------------------------- what reaches the graphics card
/** The vertex shader's sums, by hand. */
function drawn(b: Blockout, row: number, x: number, y: number, z: number) {
  const rows = b.skins.uniforms.skinRows.value.image.data as Float32Array, at = (row % 64) * 12 + Math.floor(row / 64) * 768, v = [x, y, z, 1];
  const dot = (i: number) => v.reduce((sum, n, k) => sum + n * rows[at + i + k]!, 0);
  return { uv: [dot(0), dot(4)] as Point, color: [...rows.slice(at + 8, at + 11)], kind: rows[at + 11]! };
}
function blockout(...blocks: Block[]) {
  const group = new Group(), b = new Blockout(new Scene(), group, new MeshBasicMaterial());
  b.apply(layout({ ...studio(), blocks }));
  const boxes = group.children.find((m) => (m as InstancedMesh).isInstancedMesh && m.visible && (m as Mesh).geometry.hasAttribute("planCenter")) as InstancedMesh;
  return { b, boxes };
}
type Face = { at: [number, number, number]; normal: [number, number, number]; row: number; area: number };
/** The middle of every face with a material, in the building's own plan and in metres. */
function facesOf(boxes: InstancedMesh): Face[] {
  const out: Face[] = [], m = new Matrix4(), size = new Vector3();
  for (let i = 0; i < boxes.count; i++) {
    boxes.getMatrixAt(i, m); size.setFromMatrixScale(m);
    const c = [boxes.geometry.attributes.planCenter!.getX(i), m.elements[13]!, boxes.geometry.attributes.planCenter!.getY(i)];
    for (const s of [1, -1]) for (const axis of [0, 1, 2]) {
      const row = (boxes.geometry.getAttribute(s > 0 ? "skinUp" : "skinDown") as BufferAttribute).getComponent(i, axis);
      if (!row || !size.x) continue;
      const at = [...c] as Face["at"], normal: Face["normal"] = [0, 0, 0];
      at[axis] = at[axis]! + (s * size.getComponent(axis)) / 2; normal[axis] = s;
      out.push({ at, normal, row, area: size.getComponent((axis + 1) % 3) * size.getComponent((axis + 2) % 3) });
    }
  }
  return out;
}

test("a world without such a wall keeps its program and has no new data at all", () => {
  const { b, boxes } = blockout(room(), clipCorner(room({ x: 12000 }), 0, 1000));
  const programs = () => [boxes.material, b.sketches.mesh.material].map((m) => (m as Material).customProgramCacheKey());
  expect([b.skins.on, ...programs()]).toEqual([false, "building-grid", "trace-grid"]);
  const own = blockout(room({ skins: [skin("floor")] })), kept = own.boxes.material as Material, was = kept.version;
  expect([own.b.skins.on, kept.customProgramCacheKey()]).toEqual([true, "building-grid-skins"]);
  own.b.apply(build(room()));
  expect([own.b.skins.on, kept.customProgramCacheKey(), kept.version]).toEqual([false, "building-grid", was + 1]);
  expect(["skinUp", "skinDown"].map((n) => boxes.geometry.hasAttribute(n))).toEqual([false, false]);
  expect(b.sketches.mesh.geometry.hasAttribute("skinRow")).toBe(false);
  // The pixel's choice of a material gives an old world's sixteen kinds the same two as before.
  for (let kind = 0; kind < 16; kind++) { let slot = Math.trunc(kind * 0.125 + 0.0625) + 7; if (slot > 13) slot -= 14; expect(slot).toBe(kind >= 8 ? 8 : 7); }
  expect(slotGLSL).toContain("+7;");
  for (const finish of wallSlots) for (const cladding of [undefined, "panels"] as const) {
    const kind = kindOf(skin("floor", undefined, { finish, ...(cladding ? { cladding } : {}) }));
    let slot = Math.trunc(kind * 0.125 + 0.0625) + 7; if (slot > 13) slot -= 14;
    expect([wallSlots[slot], kind % 8 >= 2.5]).toEqual([finish, !!cladding]);
  }
  expect(skinVertex(true) + skinVertex(false)).not.toContain("texture2D");
});

for (const dress of [{}, { door: "+X" }, { roof: true, windows: true, trim: true, profile: "timber" }, { roof: true, windows: true, openings: [{ wall: "-X", offset: 0, width: 1200, sill: 900, height: 1200 }] },
  { d: 9000, h: 6000, roof: true, windows: true, loft: { rise: 3000, side: "left", bay: 1200 } }] as Partial<Block>[])
  test("each face of the boxes gets the numbers of its wall: " + JSON.stringify(dress).slice(0, 40), () => {
    const paint = structuredClone(original), skins = [...all(), skin("floor", undefined, placed), skin("ceiling", undefined, placed)];
    const block = room({ ...dress, skins }), { b, boxes } = blockout(block), read = b.state.blocks[0]!;
    const seen = new Set<string>(), X = [read.x, read.x + read.w], Z = [read.z, read.z + read.d];
    for (const { at, normal, row } of facesOf(boxes)) {
      const mm = at.map((v) => v * 1000) as [number, number, number], got = drawn(b, row, ...at);
      expect(got.kind).toBe(kindOf(skins[0]!));
      close(got.color, new Color(baseColor(paint, "rock")).toArray(), 6);
      const name = normal[1] ? undefined : ((normal[0] ? (normal[0] > 0 ? "+X" : "-X") : normal[2] > 0 ? "+Z" : "-Z") as "+X");
      const near = (a: number, c: number) => Math.abs(a - c) < 0.5, [far, lines, v] = normal[0] ? [Number(normal[0] > 0), X, mm[0]] : [Number(normal[2] > 0), Z, mm[2]];
      const opposite = { "+X": "-X", "-X": "+X", "+Z": "-Z", "-Z": "+Z" } as const;
      const face: [Host | Flat, Side?] | undefined = name ? (near(v, lines[far]!) ? [name, "out"] : near(v, lines[1 - far]! + (far ? 200 : -200)) ? [opposite[name], "in"] : undefined)
        : near(mm[1], read.y) && normal[1] > 0 ? ["floor"] : near(mm[1], read.y + read.h - 10) ? ["ceiling"] : undefined;
      if (!face) { seen.add("reveal"); continue; }
      seen.add(face.join(" "));
      close(got.uv, shows(read, face[0], face[1], mm), 3);
    }
    for (const w of ["+X", "-X", "+Z", "-Z"]) expect([...seen]).toEqual(expect.arrayContaining([w + " out", w + " in", "floor"]));
    expect(seen.has("ceiling")).toBe(!!dress.roof);
    // The end of a wall that shows in the next one's front belongs to that front, so every front is whole.
    for (const [axis, line] of [[0, X[0]], [0, X[1]], [2, Z[0]], [2, Z[1]]] as const) {
      const [from, long, deep] = axis ? (["z", "d", "w"] as const) : (["x", "w", "d"] as const), s = line === (axis ? Z : X)[1] ? 1 : -1;
      const front = architecture(read).filter((p) => !p.detail && !p.support && p.y >= read.y && p.y < read.y + read.h && p[from] + (s > 0 ? p[long] : 0) === line);
      const covered = facesOf(boxes).filter((f) => f.normal[axis] === s && Math.abs(f.at[axis] * 1000 - line!) < 0.5);
      expect(covered.reduce((sum, f) => sum + f.area, 0)).toBeCloseTo(front.reduce((sum, p) => sum + p[deep] * p.h * 1e-6, 0), 3);
    }
  });

test("inside a window the pattern is folded in from the outside, without a jump at the edge", () => {
  const opening = { wall: "+Z" as const, offset: 0, width: 1200, sill: 900, height: 1200 };
  const { b, boxes } = blockout(room({ door: "-Z", openings: [opening], skins: [skin("+Z", "out", placed)] })), read = b.state.blocks[0]!;
  const reveals = facesOf(boxes).filter((f) => f.at[2] * 1000 > 6800 && f.at[2] * 1000 < 7000 && Math.abs(f.at[0] - 4) < 0.7 && f.at[1] > 1.5 && f.at[1] < 3.5);
  expect(reveals).toHaveLength(4);
  for (const f of reveals) {
    const front = drawn(b, f.row, f.at[0], f.at[1], 7).uv, wall = shows(read, "+Z", "out", [f.at[0] * 1000, f.at[1] * 1000, 7000]);
    close(front, wall, 4);
    // 20 cm in is 20 cm of pattern, away from the front's own edge.
    const back = drawn(b, f.row, f.at[0], f.at[1], 6.8).uv;
    expect(Math.hypot(back[0] - front[0], back[1] - front[1])).toBeCloseTo(0.2 / 1.5, 4);
    const inward = shows(read, "+Z", "out", [(f.at[0] + f.normal[0] * 0.2) * 1000, (f.at[1] + f.normal[1] * 0.2) * 1000, 7000]);
    close(back, inward, 4);
  }
});

test("a traced room's walls, floor and ceiling get the numbers of their own direction", () => {
  const cut = clipCorner(room({ roof: true, windows: true, frame: { angle: 2000, x: 0, z: 0 } }), 1, 1500), n = knots(cut).length;
  const skins = Array.from({ length: n }, (_, i) => [skin(i, "out", placed), skin(i, "in", placed)]).flat();
  const { b } = blockout({ ...cut, skins: [...skins, skin("floor", undefined, placed), skin("ceiling")] }), g = b.sketches.mesh.geometry, read = b.state.blocks[0]!;
  const seen = new Set<string>();
  for (let i = 0; i < b.sketches.mesh.geometry.index!.count && i < g.drawRange.count; i++) {
    const v = g.index!.getX(i), row = g.attributes.skinRow!.getX(v);
    if (!row) continue;
    const at = [g.attributes.position!.getX(v), g.attributes.position!.getY(v), g.attributes.position!.getZ(v)] as const, mm = at.map((k) => k * 1000) as [number, number, number];
    const normal = [g.attributes.normal!.getX(v), g.attributes.normal!.getY(v), g.attributes.normal!.getZ(v)];
    if (normal[1]! > 0.9 && Math.abs(mm[1] - read.y) < 1) { seen.add("floor"); close(drawn(b, row, ...at).uv, shows(read, "floor", undefined, mm), 3); }
    if (normal[1]! < -0.9 && Math.abs(mm[1] - read.y - read.h) < 1 && drawn(b, row, ...at).uv.every((k, j) => Math.abs(k - shows(read, "ceiling", undefined, mm)[j]!) < 1e-3)) seen.add("ceiling");
    if (Math.abs(normal[1]!) > 0.1) continue;
    for (let w = 0; w < n; w++) for (const side of ["out", "in"] as const) {
      const k = worldBasis(read, w, side), s = side === "out" ? 1 : -1, off = (mm[0] - k.origin[0]) * k.out[0] + (mm[2] - k.origin[2]) * k.out[1];
      if (s * (normal[0]! * k.out[0] + normal[2]! * k.out[1]) < 0.999 || Math.abs(off - s * 100) > 1) continue;
      seen.add(w + side);
      close(drawn(b, row, ...at).uv, shows(read, w, side, mm), 3);
    }
  }
  expect(seen.size).toBe(2 * n + 2);
});

test("far away the one box keeps the outside, and near again all is as before; the ceiling goes with the roof", () => {
  const { b, boxes } = blockout(room({ roof: true, windows: true, trim: true, skins: [...all(), skin("ceiling")] }));
  const rows = () => facesOf(boxes).map((f) => JSON.stringify([f.at.map((v) => Math.round(v * 1000)), f.normal, f.row])).sort(), near = rows();
  b.viewer(new Vector3(500, 2, 0));
  expect(b.distantRooms).toBe(1);
  const far = facesOf(boxes).filter((f) => !f.normal[1]);
  expect(far.map((f) => f.normal.join()).sort()).toEqual(["-1,0,0", "0,0,-1", "0,0,1", "1,0,0"]);
  for (const f of far) close(drawn(b, f.row, ...f.at).uv, shows(b.state.blocks[0]!, f.normal[0] ? (f.normal[0] > 0 ? "+X" : "-X") : f.normal[2] > 0 ? "+Z" : "-Z", "out", f.at.map((v) => v * 1000) as [number, number, number]), 3);
  b.viewer(new Vector3(4, 2, 4));
  expect(rows()).toEqual(near);
  b.cutaway(true);
  expect(rows()).toHaveLength(near.length - 1);
  b.cutaway(false);
  expect(rows()).toEqual(near);
  // Undo to a world without: its own program again.
  b.apply(build(room()));
  expect(b.skins.on).toBe(false);
});

test("built ahead in steps, the data are the same as built at once", () => {
  const blocks = [room({ roof: true, skins: [...all(), skin("ceiling")] }), room({ x: 9000 })], { b, boxes } = blockout(...blocks), want = facesOf(boxes);
  const other = blockout(room({ x: 20000 })), step = other.b.stageStructures(b.state);
  let now = step.next();
  while (!now.done) now = step.next();
  other.b.apply(b.state, false, undefined, now.value as never);
  expect(facesOf(other.boxes)).toEqual(want);
  expect([...other.b.skins.uniforms.skinRows.value.image.data!.slice(0, 768)]).toEqual([...b.skins.uniforms.skinRows.value.image.data!.slice(0, 768)]);
});

// ---------------------------------------------------------------- the rows
function tools(state: Studio, target?: Host) {
  const rows = new Map<string, UiAction>(), changes: Studio[] = [];
  const blockout = { state, tool: "select", pick: { index: 0, light: false }, get selectedBlock() { return this.state.blocks[0]; }, wallTarget: target && { index: 0, wall: target, cut: -1 } };
  const f = { blockout, panel: "build", inXR: false, wrist: { open() {} } } as unknown as Forge, said: string[] = [];
  const change = async (edit: (s: Studio) => void) => {
    try { const s = structuredClone(blockout.state); edit(s); const next = layout(s); changes.push(blockout.state); blockout.state = next; } catch (e) { said.push((e as Error).message); }
  };
  const add = (a: UiAction) => void rows.set(a.id, a);
  skinTools(f, { add, change, environment: appearance(f, add, change, () => {}), wall: () => target ?? "+Z", gone: () => !!blockout.state.blocks[0]!.gone?.includes(target ?? "+Z"), hidden: () => false, refresh() {} });
  const row = (id: string) => rows.get("fg-skin-" + id)!, label = (id: string) => { const l = row(id).label; return typeof l === "function" ? l() : l; };
  return { blockout, changes, said, row, label, rows, shown: () => [...rows.values()].filter((r) => !r.hidden?.()).map((r) => r.id) };
}
it("offers nothing while the switch is off", () => {
  expect(wallMaterials.open).toBe(false);
  expect(tools(build(room())).shown()).toEqual([]);
});

it("covers the chosen wall, places the pattern, lines it up and takes it off, one Undo each", async () => {
  wallMaterials.open = true;
  try {
    const t = tools(build(room({ tint: 0x112233 }), room({ x: 7000 })), "+X"), own = () => t.blockout.state.blocks[0]!.skins;
    expect(t.label("on")).toBe("Material on · wall +X");
    expect(t.shown()).not.toContain("fg-skin-reset");
    await t.row("use-cobble").act();
    expect(own()).toEqual([skin("+X", "out", { finish: "cobble" }), skin("+X", "in", { finish: "cobble" })]);
    t.row("side").act();
    expect(t.label("side")).toBe("Side · Outside");
    const slide = async (id: string, value: number) => { const s = t.row(id).slider!; await t.row(id).act(String(s.value() + value)); };
    await slide("x", 250); await slide("y", -100); await slide("turn", 45); await slide("scale", 100);
    expect(own()![0]).toEqual(skin("+X", "out", { finish: "cobble", x: 250, y: -100, turn: 45, scale: 200 }));
    expect(own()![1]).toEqual(skin("+X", "in", { finish: "cobble" }));
    await t.row("pattern").act();
    expect(own()![0]!.cladding).toBe("boards");
    expect(t.changes).toHaveLength(6);
    // Undo is the state before, untouched.
    expect(t.changes[1]!.blocks[0]!.skins).toHaveLength(2);
    expect(t.changes[0]!.blocks[0]!.skins).toBeUndefined();
    expect(materialUsers(t.blockout.state, "cobble")).toBe("Used by 2 single wall faces. Changes apply to all of them.");
    await t.row("reset").act();
    expect(own()).toEqual([skin("+X", "in", { finish: "cobble" })]);
    await t.row("line").act();
    expect(t.said.at(-1)).toContain("beside it");
    // The next wall takes material and placing of the one that has them, in one press.
    const next = tools(build(room({ skins: [skin("+Z", "out", { ...placed, cladding: "stone" })] })), "+X");
    await next.row("line").act();
    const made = skinOf(next.blockout.state.blocks[0]!, "+X", "out")!;
    expect(made).toMatchObject({ finish: "rock", cladding: "stone", turn: 30, scale: 150 });
    close(shows(next.blockout.state.blocks[0]!, "+X", "out", [7000, 2000, 7000]), shows(next.blockout.state.blocks[0]!, "+Z", "out", [7000, 2000, 7000]), 9);
    expect(next.changes).toHaveLength(1);
    // Moved first, a wall keeps what the room shows on it.
    const plain = tools(build(room({ tint: 0x112233, profile: "timber" }))), z = plain.row("x").slider!;
    await plain.row("x").act(String(z.value() + 100));
    expect(skinOf(plain.blockout.state.blocks[0]!, "+Z", "in")).toEqual({ on: "+Z", side: "in", finish: "gray", cladding: "boards", tint: 0x112233, x: 100 });
  } finally { wallMaterials.open = false; }
});

it("knows what a face shows before it has a material of its own", () => {
  expect(ownSkin(room({ finish: "orange", profile: "hull" }), "floor")).toEqual({ on: "floor", finish: "orange", cladding: "panels" });
  expect(ownSkin(room({ roof: true, tint: 5 }), "ceiling")).toEqual({ on: "ceiling", finish: "orange" });
  expect(reshape(clipCorner(room(), 0, 500), knots(clipCorner(room(), 0, 500))).skins).toBeUndefined();
});
