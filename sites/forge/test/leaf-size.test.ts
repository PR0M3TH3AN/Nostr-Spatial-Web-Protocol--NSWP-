import { expect, it } from "vitest";
import { hasLength, leafLength } from "../src/leaf-lengths.js";
import { leafOnTwig } from "../src/leaf-on-twig.js";
import { leafAt, leafQuads, plainLeaves, unpackLeaf } from "../src/leaf-size.js";
import { toWood, footOf, treeAxes, tubesOf } from "../src/tree-wood.js";
import { models } from "../src/tree-design.js";
import { buildPlant, growPlant } from "../src/tree-worker.js";
import { filled } from "../src/plant-pictures.js";
import { packGrown, readGrown } from "../src/stand-pack.js";
import type { Growth } from "../src/growth.js";
// @ts-expect-error Unmodified upstream JS.
import { rules } from "../vendor/tree-gen/src/rules.js";

type Drawn = { position: Float32Array; uv: Float32Array; index: Uint16Array };
/** The length in metres of the leaf on every quad as it is drawn: how much of the plant one turn of the twig's picture covers, times the leaf's share of it. */
function drawn(mesh: Drawn, from: number, scale: number, share: number) {
  const out: number[] = [];
  for (let t = from; t < mesh.index.length; t += 6) {
    const at = [...new Set(mesh.index.slice(t, t + 6))].map((i) => ({ i, ...unpackLeaf(mesh.uv[2 * i], mesh.uv[2 * i + 1], scale) }));
    // One leaf alone on the quad, as it was before.
    const whole = at[0].field < 0 ? 1 : share;
    let best: number | undefined;
    for (const a of at) for (const b of at) if (best === undefined && Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) > .01)
      best = scale * Math.hypot(...[0, 1, 2].map((k) => mesh.position[3 * a.i + k] - mesh.position[3 * b.i + k])) / Math.abs(a.y - b.y) * (at[0].field < 0 ? .5 : 1);
    if (best) out.push(best * whole);
  }
  return out.sort((a, b) => a - b);
}
const kinds = ["English Oak", "Silver Birch", "Sugar Maple", "Indian Banyan", "European Beech", "Weeping Willow", "Norway Spruce", "Scots Pine"];
it("draws every leaf in its kind's true size: small tree or tall, placed small or large, near and at middle distance", () => {
  for (const name of kinds) {
    const model = models.findIndex((m) => m[0] === name), length = leafLength(name, name.endsWith("Pine"));
    for (const [height, scales] of [[40, [1]], [100, [.6, 1, 2]], [180, [1, 2.5]]] as const) {
      const ask = { key: name, kind: "treeA" as const, form: { model, height, spread: height } as Growth }, made = buildPlant(ask), twigs = growPlant(ask).twigs;
      const share = twigs ? length / twigs.twig : 1;
      for (const scale of scales) for (const [mesh, from] of [[made.shape, made.woodIndices], ...(made.middle ? [[made.middle, made.middle.wood]] : [])] as [Drawn, number][]) {
        const sizes = drawn(mesh, from, scale, share), where = `${name}, ${height / 10 * scale} m`;
        expect(sizes.length, where).toBeGreaterThan(50);
        for (const at of [.05, .5, .95]) {
          const size = sizes[Math.floor(sizes.length * at)] / length;
          expect(size, where).toBeGreaterThan(.72);
          expect(size, where).toBeLessThan(1.28);
        }
      }
    }
  }
}, 120000);
it("shows a leaf at the maker's own size where they chose one", () => {
  const ask = (blade: number) => growPlant({ key: "", kind: "treeA", form: { model: 0, blade } }).twigs!, share = (t: { twig: number }) => t.twig;
  // Another number of leaves may be on the picture, so compare what the picture stands for.
  expect(share(ask(200))).toBeGreaterThan(share(ask(100)) * 1.3);
}, 60000);
/** The stems on one quad, `a` twigs wide and `b` long: points of its plan, and which of them are reached from the foot along the stems. */
function stems(a: number, b: number) {
  const code = (n: number) => Math.round(n * 32), u = 2 * (1 + 1 + 4 * code(a)), v = -(.001 + 2 * code(b)), low = unpackLeaf(u, v), high = unpackLeaf(u + 1, v - 1);
  const fine = 48, w = Math.ceil((high.x - low.x) * fine), h = Math.ceil(high.y * fine), wood = new Uint8Array(w * h), leaves = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const hit = leafAt(low.x + (x + .5) / fine, (y + .5) / fine, low);
    if (!hit) continue;
    leaves[x + y * w] = 1;
    // Field 1 begins at .5. A twig's own stem runs up its middle.
    if (hit === "stem" || Math.abs((hit[0] - .5) * 2 - .5) < .06) wood[x + y * w] = 1;
  }
  const next: number[] = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < fine * .35; y++) if (wood[x + y * w] && Math.abs(x - w / 2) < fine * .3) { wood[x + y * w] = 2; next.push(x + y * w); }
  while (next.length) { const at = next.pop()!; for (const dx of [-2, -1, 0, 1, 2]) for (const dy of [-2, -1, 0, 1, 2]) { const x = at % w + dx, q = at + dx + dy * w; if (x >= 0 && x < w && wood[q] === 1) { wood[q] = 2; next.push(q); } } }
  const count = (list: Uint8Array, n: number) => list.reduce((sum, k) => sum + Number(k === n), 0);
  return { loose: count(wood, 1) / (count(wood, 1) + count(wood, 2)), full: count(leaves, 1) / (w * h) };
}
it("every twig on a quad grows from its foot: none hovers beside the branch", () => {
  for (const [a, b] of [[1, 1], [1.2, 3], [1.3, 1.3], [1.6, 2], [1.9, 2.7], [2.2, 2], [2.6, 5.6], [3.4, 3.6], [4.1, 5.5], [5.2, 9]]) {
    const { loose, full } = stems(a, b);
    expect(loose, `${a} x ${b} loose`).toBeLessThan(.02);
    // And there are enough of them: a crown stays a crown. A large piece has sky between uneven side shoots, or it shows its straight edges.
    expect(full, `${a} x ${b} full`).toBeGreaterThan(a > 3 ? .4 : .45);
  }
});
it("never cuts a twig across its leaves nor begins another at its tip, and unpacks a quad for other programs", () => {
  for (const k of [.76, .9, 1, 1.2, 1.49, 1.5, 1.9, 2.3, 7.4]) {
    // One shoot, twig after twig.
    const code = Math.round(k * 32), end = unpackLeaf(2 * (1 + 2 + 4 * 28) + 1, -(.001 + 2 * code + 1)), begin = unpackLeaf(2 * (1 + 2 + 4 * 28), -(.001 + 2 * code));
    expect(end.field).toBe(2);
    expect(end.y, String(k)).toBeCloseTo(Math.round(end.y), 6);
    expect(k / (end.y - begin.y)).toBeGreaterThan(.72); expect(k / (end.y - begin.y)).toBeLessThan(1.28);
    // What is left over is bare stem at its foot, so the twig still hangs on the branch.
    expect(begin.y).toBeGreaterThan(-.21);
    if (begin.y < -.01) { expect(leafAt(0, begin.y / 2, begin)).toBe("stem"); expect(leafAt(.2, begin.y / 2, begin)).toBeUndefined(); }
    // Its stem is in the quad's middle, and both its sides are on the quad.
    expect(begin.x + end.x).toBeCloseTo(0, 3); expect(end.x - begin.x).toBeCloseTo(1, 3);
  }
  const uv = Float32Array.from([2 * (1 + 3 + 4 * 80) + .25, -(.001 + 2 * 70 + .5)]);
  plainLeaves(uv);
  expect(uv[0]).toBeCloseTo(.625, 3); expect(uv[1]).toBeCloseTo(-.751, 3);
});
it("keeps the twig's size in a design the build made ready", () => {
  const grown = growPlant({ key: "", kind: "treeA", form: { model: 0 }, stand: { limit: 4700 } });
  expect(readGrown(packGrown(grown)).twigs).toEqual(grown.twigs);
  expect(leafOnTwig({ species: "English Oak", cardLeaves: 17 })).toBeGreaterThan(.15);
}, 60000);
it("knows the leaf of every tree we offer by name", () => {
  // Palms, tree ferns and rosettes have fronds, which are as long as the plant is large.
  const fronds = ["frond", "pleated", "sword", "succulent", "fern", "paddle"];
  const without = models.filter((m) => m[1] === "tree" && !hasLength(m[0]) && !fronds.includes(rules({ species: m[0] }).shape)).map((m) => m[0]);
  expect(without).toEqual([]);
});
it("gives a crown a lit side and a dark side, though every twig lies flat", () => {
  const { shape: s, woodIndices } = buildPlant({ key: "x", kind: "treeA", form: { model: models.findIndex((m) => m[0] === "English Oak") } });
  const sun: number[] = [];
  for (let t = woodIndices; t < s.index.length; t += 3) { const i = s.index[t] * 3; sun.push(s.normal[i] * .5 + s.normal[i + 1] * .75 + s.normal[i + 2] * .43); }
  sun.sort((a, b) => a - b);
  expect(sun[Math.floor(sun.length * .1)]).toBeLessThan(.1);
  expect(sun[Math.floor(sun.length * .9)]).toBeGreaterThan(.8);
});
it("lets no branch and no twig hover, near and at middle distance", () => {
  for (const name of ["Indian Banyan", "English Oak", "Norway Spruce"]) {
    const plant = buildPlant({ key: "x", kind: "treeA", form: { model: models.findIndex((m) => m[0] === name) } });
    for (const [s, end] of [[plant.shape, plant.woodIndices], [plant.middle!, plant.middle!.wood]] as const) {
      const wood = treeAxes(s.position, tubesOf(s.index, end));
      // A banyan's roots stand where they stood, away from the trunk.
      if (name === "Indian Banyan") expect(wood.filter((w) => w.at[0][1] < .3 && Math.hypot(w.at[0][0], w.at[0][2]) > 1.5 && w.at.at(-1)![1] > 1.5).length).toBeGreaterThan(10);
      // The limbs and hanging roots are still there further off.
      expect(wood.length, name).toBeGreaterThan(80);
      wood.forEach((piece, i) => { if (i) expect(Math.min(...[piece.at[0], piece.at.at(-1)!].map((end) => toWood(end, wood.slice(0, i)).gap)), name).toBeLessThan(.02); });
      leafQuads(s, end, (corners) => expect(toWood(footOf(s.position, s.uv, corners), wood).gap, name).toBeLessThan(.02));
    }
  }
});
it("the picture of a plant ends at its foot and its top, so that the person beside it has the right size", () => {
  const ask = { key: "x", kind: "treeA" as const, form: { model: 0, height: 60 }, preview: true };
  const card = buildPlant(ask, true).card, [u, v, w, h] = card.rows[0];
  const x0 = Math.round(u * card.width), y0 = Math.round(v * card.height), width = 8 * Math.round(w * card.width), height = Math.round(h * card.height);
  const shown = (y: number) => { for (let x = 0; x < width; x++) if (card.data[4 * (y * card.width + x0 + x) + 3] > 40) return true; return false; };
  const cut = filled(card.data, card.width, x0, y0, width, height);
  // This crown is wide: a sixth of the rows is empty.
  expect(cut.height).toBeLessThan(height * .9);
  expect([shown(cut.from), shown(cut.from + cut.height - 1), shown(cut.from - 1), shown(cut.from + cut.height)]).toEqual([true, true, false, false]);
  expect(filled(new Uint8Array(64), 4, 0, 0, 4, 4)).toEqual({ from: 0, height: 4 });
});
