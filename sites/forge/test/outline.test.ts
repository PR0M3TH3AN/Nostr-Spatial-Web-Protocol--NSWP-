import { expect, it } from "vitest";
import { Group } from "three";
import { original } from "../src/catalog.js";
import { evergreenAtlas } from "../src/evergreen.js";
import { isGrown, tallness } from "../src/flora.js";
import type { Growth } from "../src/growth.js";
import { oakAtlas } from "../src/oak.js";
import { facing, sides, turnsAt } from "../src/plant-card.js";
import { pictures } from "../src/plant-card-worker.js";
import { frondAtlas } from "../src/plant-recipe.js";
import { oakNear, Planting, template, treeNear } from "../src/planting.js";
import { buildPlant } from "../src/tree-worker.js";
import type { Plant } from "../src/voxel/studio.js";
import { Wind } from "../src/wind.js";

/** Left, bottom, right and top. */
type Edges = [number, number, number, number];
const none = (): Edges => [9, 9, -9, -9];
const reach = (b: Edges, [x, y]: number[]) => { b[0] = Math.min(b[0], x!); b[1] = Math.min(b[1], y!); b[2] = Math.max(b[2], x!); b[3] = Math.max(b[3], y!); };
/** Where a point stands in the sight of eyes that look level toward a plant's middle, from the side `a`. */
const sight = (eye: number[], a: number) => (x: number, y: number, z: number) => {
  const dx = x - eye[0]!, dz = z - eye[2]!, deep = -dx * Math.cos(a) - dz * Math.sin(a);
  return [(dx * Math.sin(a) - dz * Math.cos(a)) / deep, (y - eye[1]!) / deep];
};
/** The outline of the full plant, with the holes that are cut out of its leaves. */
function full(kind: Plant["kind"], form: Growth | undefined, see: ReturnType<typeof sight>) {
  const g = template(kind, form, 2), p = g.getAttribute("position").array, uv = g.getAttribute("uv")?.array, index = g.index!.array, b = none();
  const atlas = (isGrown(kind) ? frondAtlas() : kind === "pine" ? evergreenAtlas() : form?.style === 3 ? oakAtlas() : undefined)?.image as unknown as { data: Uint8Array; width: number; height: number } | undefined;
  const n = atlas && uv ? 7 : 1, cut = 255 * (kind === "pine" ? .43 : .44);
  for (let t = 0; t < index.length; t += 3) for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
    const of = [1 - u / n - v / n, u / n, v / n], mix = (list: ArrayLike<number>, size: number, i: number) => of.reduce((sum, w, k) => sum + w * list[index[t + k]! * size + i]!, 0);
    if (atlas && uv) {
      const s = mix(uv, 2, 0), r = mix(uv, 2, 1), at = (w: number, m: number) => Math.min(m - 1, Math.max(0, Math.floor(w * m)));
      if (atlas.data[(at(s, atlas.width) + at(r > 1 ? r % 1 : r, atlas.height) * atlas.width) * 4 + 3]! < cut) continue;
    }
    reach(b, see(mix(p, 3, 0), mix(p, 3, 1), mix(p, 3, 2)));
  }
  return b;
}
/** The outline of its picture, on the card as the vertex program stands it up. */
function picture(card: ReturnType<typeof pictures>, side: number, see: ReturnType<typeof sight>) {
  const { right, up } = facing(side, 0), [l, low, r, t] = card.boxes[0]!, [x0, y0, w, h] = card.rows[0]!, b = none();
  const wide = Math.round(w * card.width), tall = Math.round(h * card.height), left = Math.round(x0 * card.width) + (side % turnsAt(0)) * wide, foot = Math.round(y0 * card.height);
  for (let v = 0; v < tall; v++) for (let u = 0; u < wide; u++) {
    if (card.data[((foot + v) * card.width + left + u) * 4 + 3]! < 102) continue;
    const x = (l + (u + .5) / wide * (r - l)) * card.radius, y = (low + (v + .5) / tall * (t - low)) * card.radius;
    reach(b, see(card.centre[0] + right[0]! * x + up[0]! * y, card.centre[1] + up[1]! * y, card.centre[2] + right[2]! * x + up[2]! * y));
  }
  return b;
}
// The two widest crowns reach so far toward the visitor that one picture can't be right from close by for every side of them.
it.each<[Plant["kind"], Growth | undefined, number]>([["oak", undefined, .03], ["oak", { style: 1 }, .03], ["oak", { style: 2 }, .03], ["oak", { style: 3 }, .03], ["pine", undefined, .03],
  ["coconut", undefined, .03], ["banana", undefined, .03], ["treefern", undefined, .045], ["bamboo", undefined, .065]])("shows a visitor the picture of a tree as tall as the tree itself where one blends into the other: %s %o", (kind, form, most) => {
  const card = pictures({ kind, form }, 128), away = .9 * (kind === "oak" ? oakNear : treeNear) * tallness(kind);
  for (const size of [1, 2]) for (let side = 0; side < sides; side++) {
    const a = side * 2 * Math.PI / sides, see = sight([card.centre[0] + away * Math.cos(a), 1.6 / size, card.centre[2] + away * Math.sin(a)], a);
    const tree = full(kind, form, see), flat = picture(card, side, see), tall = tree[3] - tree[1];
    expect.soft(Math.abs(flat[3] - tree[3]) / tall, `${kind} top, side ${side}, size ${size}`).toBeLessThan(most);
    expect.soft(Math.abs(flat[1] - tree[1]) / tall, `${kind} foot, side ${side}, size ${size}`).toBeLessThan(.03);
  }
}, 60000);

const box = (p: ArrayLike<number>) => { const b = [9, 9, 9, -9, -9, -9]; for (let i = 0; i < p.length; i++) { b[i % 3] = Math.min(b[i % 3]!, p[i]!); b[3 + i % 3] = Math.max(b[3 + i % 3]!, p[i]!); } return b; };
const apart = (is: ArrayLike<number>, to: ArrayLike<number>) => { const a = box(is), b = box(to); return Math.max(...a.map((v, i) => Math.abs(v - b[i]!) / (b[3 + i % 3]! - b[i % 3]!))); };
it.each(["fern", "grass", "swordfern", "longgrass", "elephantear"] as const)("draws the simpler shapes of a low plant inside the outline of its full one: %s", (kind) => {
  for (const seed of [7, 99, 359]) {
    const p = new Planting(new Group(), new Wind()), seen = new Map<number, ArrayLike<number>>();
    p.apply([{ kind, x: 0, z: 0, form: { seed } }] as Plant[], () => 0, original, () => true);
    for (const z of [1, 9, 40]) { p.viewer(0, z, false); for (const m of p.batches.values()) if (m.visible) seen.set(m.userData.detail, m.geometry.getAttribute("position").array); }
    expect([...seen.keys()].sort()).toEqual([0, 1, 2]);
    for (const detail of [0, 1]) expect(apart(seen.get(detail)!, seen.get(2)!), `${kind} ${seed} ${detail}`).toBeLessThan(.03);
  }
});
it.each([["treeA", 3], ["treeA", 37], ["plantA", 392]] as const)("makes the middle shape of a maker's own %s %i as tall and as wide as the full one", (kind, model) => {
  const { shape, middle } = buildPlant({ kind, key: "x", form: { model } });
  expect(apart(middle!.position, shape.position)).toBeLessThan(.03);
}, 30000);
