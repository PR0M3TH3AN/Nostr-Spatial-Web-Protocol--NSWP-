import { expect, it } from "vitest";
import { Group, InstancedMesh, Material, Mesh, Scene } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { RoomSkins, SkinRows } from "../src/skin-draw.js";
import { FORMAT, formatNeeded, needsNewer, newRecipe, normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { knots, solids, trace, worldPoint, type Point } from "../src/voxel/sketch.js";
import { studio, layout, type Block, type Studio } from "../src/voxel/studio.js";
import { ownSkin, patterns, type Look } from "../src/voxel/skins.js";

const wall = (x: number, more: Partial<Block> = {}): Block => ({ type: "wall", x, y: 4000, z: 0, w: 4000, h: 3000, d: 200, thickness: 200, finish: "orange", ...more }) as Block;
const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 10000, y: 4000, z: 1000, w: 6000, h: 3000, d: 5000, thickness: 200, finish: "gray", ...more }) as Block;
const path = (points: Point[], more: Partial<Block> = {}): Block => ({ ...trace("path", points, 4000, 3000, 200, "orange", 2000), ...more });
const world = (...blocks: Block[]): Recipe => ({ ...newRecipe(1), studio: { ...studio(), blocks } }) as Recipe;
const brick: Look = { pattern: "brick", joint: 0xd8d0c4, turn: 30, scale: 80, x: 120, y: -40 };
/** What the graphics card works out for a corner: metres of the pattern to the right and up. */
const at = (rows: SkinRows, row: number, [x, y, z]: number[]) => [0, 4].map((i) => rows.data.slice(row * 12 + i, row * 12 + i + 4).reduce((n, v, j) => n + v * [x, y, z, 1][j], 0));

it("keeps a pattern of its own on every kind of piece and on one face of a room, in one order and as format 47", () => {
  const r = normalize(world(
    wall(0, { look: brick, tint: 0x8a4b32 }), path([[-20000, 9000], [-8000, 12000], [4000, 9000]], { look: { pattern: "planks" } }), room({ look: { pattern: "cells", turn: 0, scale: 100 } as Look }),
    room({ x: 20000, skins: [{ on: "+Z", side: "out", finish: "orange", pattern: "brick", joint: 0, tint: 0x8a4b32, x: 5 }] }), wall(-9000),
  ));
  expect([FORMAT >= 47, r.format, formatNeeded(r.studio)]).toEqual([true, 47, 47]);
  const b = r.studio!.blocks;
  expect(b[0].look).toEqual(brick);
  expect(b[2].look).toEqual({ pattern: "cells" });
  expect(b[3].skins![0]).toMatchObject({ pattern: "brick", joint: 0, tint: 0x8a4b32, x: 5 });
  expect(b[4].look).toBeUndefined();
  expect(recipeText(normalize(JSON.parse(recipeText(r))))).toBe(recipeText(r));
  // Without them nothing about a world changes, its number neither.
  expect(normalize(world(wall(0, { tint: 5 }))).format).toBeUndefined();
  expect(needsNewer({ format: 45 })).toBe(true);
  for (const look of [{ pattern: "image" }, { pattern: "tartan" }, { joint: 3 }, { pattern: "brick", joint: -1 }, { pattern: "brick", scale: 5 }, { pattern: "brick", lay: "curve" }, [], 3])
    expect(() => normalize(world(wall(0, { look: look as Look })))).toThrow();
  expect(() => normalize(world(wall(0, { look: brick, cladding: "stone" })))).toThrow("Choose a cladding or a pattern");
  expect(patterns).toHaveLength(12);
});

it("lays the pattern the same way round, runs it on over the pieces of a path and follows a bent wall", () => {
  // From outside, right is right and up is up, on all six ways a box faces.
  const rows = new SkinRows(), b = wall(0, { look: { pattern: "brick" } }), six = new RoomSkins(b, rows).box({ x: 0, y: 4000, z: 0, w: 4000, h: 3000, d: 200 }, [0, 0, 0, 0, 0, 0]);
  expect(six.every((n) => n > 0)).toBe(true);
  expect(at(rows, six[2], [1, 5, 0.2]).map((v) => +v.toFixed(6))).toEqual([1, 5]);
  expect(at(rows, six[5], [1, 5, 0]).map((v) => +v.toFixed(6))).toEqual([-1, 5]);
  expect(at(rows, six[1], [1, 7, 0.1]).map((v) => +v.toFixed(6))).toEqual([1, -0.1]);
  // Two pieces of one path: the same place at the joint.
  const one = path([[0, 0], [5000, 1000], [9000, 1000]], { look: brick }), two = path([[9000, 1000], [13000, 1000], [15000, 4000]], { look: brick }), more = new SkinRows();
  const tops = [one, two].map((p) => new RoomSkins(p, more).cap(solids(p)[0], true));
  expect(at(more, tops[0], [9, 4, 1])).toEqual(at(more, tops[1], [9, 4, 1]));
  // Turned with its piece: the corner of the piece shows the same place before and after.
  const turned = { ...one, frame: { angle: 3000, x: 4000, z: 2000 } } as Block, p = knots(one)[1], q = worldPoint(turned, p), last = new SkinRows();
  const flat = new RoomSkins(one, last).cap(solids(one)[0], true), round = new RoomSkins(turned, last).cap(solids(turned)[0], true);
  at(last, round, [q[0] / 1000, 4, q[1] / 1000]).forEach((v, i) => expect(v).toBeCloseTo(at(last, flat, [p[0] / 1000, 4, p[1] / 1000])[i], 6));
  // A bent wall: no jump from one straight part to the next, on both sides.
  const bent = trace("wall", Array.from({ length: 12 }, (_, i): Point => [Math.round(9000 * Math.sin(i / 8)), Math.round(9000 * Math.cos(i / 8))]), 4000, 3000, 200, "orange", 0);
  bent.look = { pattern: "brick" };
  const parts = solids(bent), all = new SkinRows(), dressed = new RoomSkins(bent, all), sides = new Map<string, number[]>();
  for (const s of parts) s.rim.forEach((a, i) => {
    const c = s.rim[(i + 1) % s.rim.length], long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (long < 230) return;
    const turn = s.rim.reduce((n, v, j) => { const w = s.rim[(j + 1) % s.rim.length]; return n + v[0] * w[1] - v[1] * w[0]; }, 0) < 0 ? -1 : 1;
    const row = dressed.side(s, (turn * (c[1] - a[1])) / long, (turn * (a[0] - c[0])) / long, a, c);
    for (const e of [a, c]) { const key = e.map(Math.round).join(); sides.set(key, [...(sides.get(key) ?? []), at(all, row, [e[0] / 1000, 5, e[1] / 1000])[0]]); }
  });
  const met = [...sides.values()].filter((v) => v.length > 1);
  expect(met.length).toBeGreaterThan(15);
  for (const [u, v] of met) expect(Math.abs(u - v)).toBeLessThan(0.002);
});

it("draws such a world with a program of its own, without a further picture, and leaves every other world's alone", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial()), boxes = (b as unknown as { boxes: InstancedMesh }).boxes;
  const show = (...blocks: Block[]) => {
    b.apply(layout({ ...studio(), blocks } as Studio));
    return [boxes.material as Material, b.sketches.mesh.material as Material].map((m) => {
      const shader = { uniforms: {}, vertexShader: "#include <begin_vertex>", fragmentShader: "#include <color_fragment>\n#include <alphamap_fragment>\n#include <normal_fragment_maps>\n#include <opaque_fragment>" } as unknown as Parameters<Material["onBeforeCompile"]>[0];
      m.onBeforeCompile(shader, undefined as never);
      return { key: m.customProgramCacheKey(), code: shader.vertexShader + shader.fragmentShader };
    });
  };
  const curve: Point[] = [[-9000, 9000], [-4000, 12000], [4000, 9000]], samplers = (code: string) => code.match(/uniform[^;]*sampler[^;]*;/g)!.length;
  const plain = show(wall(0), path(curve)), skinned = show(wall(0), path(curve), room({ skins: [{ on: "+Z", side: "out", finish: "orange" }] })), own = show(wall(0, { look: brick }), path(curve, { look: brick }));
  for (const i of [0, 1]) {
    expect(plain[i].code).not.toContain("ownLook");
    expect(skinned[i].code).not.toContain("ownLook");
    expect(new Set([plain[i].key, skinned[i].key, own[i].key]).size).toBe(3);
    expect(own[i].code).toContain("ownOne");
    expect(samplers(own[i].code)).toBe(samplers(skinned[i].code));
  }
  // The plain one comes back as it was.
  expect(show(wall(0), path(curve))).toEqual(plain);
  expect((b.sketches.mesh as Mesh).geometry.getAttribute("skinRow")).toBeTruthy();
});

it("shows one face what the whole room has, at the same place in the pattern", () => {
  const b = room({ look: { pattern: "brick", x: 300, y: 70, scale: 150 }, tint: 0x8a4b32 }), rows = new SkinRows(), dressed = new RoomSkins(b, rows);
  for (const [side, spot, n] of [["out", [12, 5, 6], 2], ["in", [12, 5, 5.8], 5]] as const) {
    const whole = dressed.box({ x: 10000, y: 4000, z: 5800, w: 6000, h: 3000, d: 200 }, [0, 0, 0, 0, 0, 0])[n];
    const face = new RoomSkins({ ...b, look: undefined, skins: [ownSkin(b, "+Z", side)] }, rows).face("+Z", side);
    at(rows, face, [...spot]).forEach((v, i) => expect(v).toBeCloseTo(at(rows, whole, [...spot])[i], 6));
  }
});
