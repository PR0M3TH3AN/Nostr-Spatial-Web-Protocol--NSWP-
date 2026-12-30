// No hill, bank or rock stands inside a room of our own levels. Ground is graded under a room only where its maker
// asked for it (Ground blend), and rooms made in code never got the 1.5 m that one drawn by hand starts with.
import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { checked } from "../src/library.js";
import { faceCuts, roomFittings } from "../src/new-kinds.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { toPlan } from "../src/voxel/frame.js";
import { contains } from "../src/voxel/sketch.js";
import { newRecipe, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Block } from "../src/voxel/studio.js";

vi.hoisted(() => { (globalThis as { __questTour?: boolean }).__questTour = true; });
roomFittings.open = faceCuts.open = true;
const dir = new URL("../", import.meta.url), json = (path: string) => JSON.parse(readFileSync(new URL(path, dir), "utf8"));

/** Points of a room, 250 mm apart and clear of its walls, where ground stands between 20 mm and 2 m over the floor. */
function buried(r: Recipe, b: Block) {
  const rim = b.sketch?.points ?? [[0, 0], [b.w, 0], [b.w, b.d], [0, b.d]], ground = fieldReader(r), clear = b.thickness + 60, out: string[] = [];
  for (let u = clear; u <= b.w - clear; u += 250) for (let v = clear; v <= b.d - clear; v += 250) {
    if (!contains(rim as [number, number][], u, v) || rim.some((p, i) => {
      const q = rim[(i + 1) % rim.length]!, x = q[0]! - p[0]!, z = q[1]! - p[1]!, t = Math.max(0, Math.min(1, ((u - p[0]!) * x + (v - p[1]!) * z) / (x * x + z * z)));
      return Math.hypot(u - p[0]! - x * t, v - p[1]! - z * t) < clear;
    })) continue;
    const at = toPlan(b.frame, b.x + u, b.z + v), field = ground.column(at.x, at.z);
    for (let y = 20; y <= 2000; y += 60) if (field(b.y + y) < 0) { out.push([at.x, b.y + y, at.z].map((n) => Math.round(n)).join()); break; }
  }
  return out;
}
const rooms = (r: Recipe) => (adjustedStudio(r)?.blocks ?? []).flatMap((b, i) => b.type === "room" ? [{ b, i }] : []);
const found = (r: Recipe) => rooms(r).flatMap(({ b, i }) => { const n = buried(r, b); return n.length ? [`room ${i}: ${n.length} points, first ${n[0]}`] : []; });

const levels: [string, () => Promise<unknown> | unknown][] = [
  ["Ferry Inn", async () => (await import("../src/ferry-trial.js")).ferryTrial()],
  ["Bellwater Pass", async () => (await import("../src/highlands.js")).highlands()],
  ["Bellwater in snow", async () => (await import("../src/stress.js")).stressWorld()],
  ["Bellwater", async () => (await import("../src/stress640.js")).stressWorld640()],
  ["Palm Bay", async () => (await import("../src/palm-bay.js")).palmBay()],
  ["the Pump House", async () => (await import("../src/pump.js")).pumpHouse()],
  ["the Pump House at dusk", async () => (await import("../src/pump.js")).pumpHouse(true)],
  ["the Bunker", async () => (await import("../src/bunker.js")).bunker()],
  ["the lakeside cabin", async () => (await import("../src/lakeside.js")).lakeside()],
  ["the cabin with cut walls", async () => (await import("../src/cut-examples.js")).furnished((await import("../src/lakeside.js")).lakeside(), "cabin")],
  ["the Bunker with cut walls", async () => (await import("../src/cut-examples.js")).furnished((await import("../src/bunker.js")).bunker(true), "bunker")],
  ["the Orchard", async () => (await import("../orchard.mjs")).orchard()],
  ["the Wayfarer's Lantern", async () => (await import("../wayfarer.mjs")).wayfarer()],
  ["Lantern Tarn", () => json("lantern-tarn.json")],
  ["the crowded map", async () => (await import("../src/crowded.js")).crowded()],
];
it.each(levels)("has no ground inside a room of %s", async (_, load) => {
  expect(found(checked(await load()))).toEqual([]);
}, 30_000); // Each builds a whole level, which takes over 5 s on a busy machine.

// Signed, so what is in them changes only when they are signed again. Emberwick's hills were drawn through three of its houses:
// once it is published again without that, this list has to be emptied.
const signed: Record<string, number[]> = { emberwick: [12, 15, 21] };
it.each((json("door/catalog.json") as { slug: string; post: string }[]).map((r) => [r.slug, r.post] as const))("knows every room with ground inside in the published %s", (slug, post) => {
  const text = (json("door/posts/" + post + ".json").tags as string[][]).filter((t) => t[0] === "forge-v1").map((t) => t[1]).join("");
  const r = checked(JSON.parse(gunzipSync(Buffer.from(text, "base64")).toString()).recipe);
  expect(rooms(r).filter(({ b }) => buried(r, b).length).map(({ i }) => i)).toEqual(signed[slug] ?? []);
});

it("finds a hill inside a room, and none once the room grades its ground", () => {
  const world = (blend?: number) => {
    const r = newRecipe(7), s = studio();
    r.edits.push({ id: 1, op: "add", radiusMm: 3000, pointsMm: [[0, 2000, 0]] });
    s.blocks.push({ type: "room", x: -3000, y: 4450, z: -3000, w: 6000, d: 6000, h: 3000, thickness: 200, finish: "gray", steps: 450, ...(blend ? { blend } : {}) });
    return checked({ ...r, terrain: { ...r.terrain, heightMm: 0 }, studio: s });
  };
  expect(found(world())).toHaveLength(1);
  expect(found(world(1600))).toEqual([]);
});
