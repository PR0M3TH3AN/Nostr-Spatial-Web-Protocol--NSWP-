import { afterEach, expect, it, vi } from "vitest";

async function page(open = true) {
  vi.resetModules();
  const { faceCuts, freeShapes } = await import("../src/new-kinds.js");
  faceCuts.open = true; freeShapes.open = open;
  return (await import("./workshop-page.js")).made();
}
const place = (set: object) => ({ do: "place", kind: "shape", set: { x: 0, z: 0, y: 6, w: 4, d: 2, h: 3, ...set } });
// Each test reads the page anew.
vi.setConfig({ testTimeout: 30000 });
afterEach(() => vi.resetModules());

it("an agent stands up all four in one Undo, and what look says can be given back as it is", async () => {
  const t = await page();
  const { ok, error, pieces } = await t.build("four", [
    place({ shape: "block", lean: [0, 20], turn: 30, color: "#aabbcc" }), place({ shape: "wedge", x: 8, finish: "orange" }),
    place({ shape: "cylinder", x: 16, w: 1, d: 1, sides: 12, column: { foot: .2, head: .3, shaft: 60 } }),
    place({ shape: "arch", x: 24, opening: [2, 2.5], top: "pointed", filled: false, surfaces: [{ on: "in", finish: "cobble", pattern: "plain" }] }),
  ]);
  expect(ok, error).toBe(true);
  const was = JSON.stringify(t.state().blocks), seen = (await t.run("look", { x: 12, z: 0, within: 40, kinds: ["shape"] })).pieces as Record<string, unknown>[];
  expect(t.state().blocks.map((b) => b.shape!.kind)).toEqual(["block", "wedge", "cylinder", "arch"]);
  expect(seen.find((p) => p.shape === "block")).toMatchObject({ kind: "shape", x: 0, z: 0, y: 6, w: 4, d: 2, h: 3, turn: 30, lean: [0, 20], color: "#aabbcc" });
  const again = seen.map(({ piece, kind: _, away: __, ...set }) => ({ do: "change", piece, set }));
  expect((await t.build("again", again)).error).toBeUndefined();
  expect(JSON.stringify(t.state().blocks)).toBe(was);
  t.undo(); t.undo();
  expect(pieces).toHaveLength(4); expect(t.state().blocks).toHaveLength(0);
});
it("cuts, takes a cut back, lays on a face and copies, each in one Undo", async () => {
  const t = await page(), { pieces: [piece] } = await t.build("block", [place({ shape: "block" })]);
  const change = async (set: object) => { const r = await t.build("work", [{ do: "change", piece, set }]); expect(r.ok, r.error).toBe(true); return t.state().blocks[0]; };
  expect((await change({ cut: { at: [1, 7.5, 0], way: [1, 0, 0] } })).shape!.cuts).toEqual([{ at: [1000, 0, 0], way: [1000, 0, 0] }]);
  expect((await change({ lastCut: "other" })).shape!.cuts).toEqual([{ at: [1000, 0, 0], way: [-1000, 0, 0] }]);
  expect((await change({ lastCut: "remove" })).shape).not.toHaveProperty("cuts");
  const laid = await change({ layOn: { at: [0, 8, 5], normal: [0, 0, 1] } });
  expect(laid.shape!.lean).toEqual([9000, 0]);
  expect(laid.z + laid.d / 2).toBe(6500);
  t.undo();
  expect(t.state().blocks[0].shape).not.toHaveProperty("lean");
  const two = await t.build("copy", [{ do: "copy", piece }, { do: "copy", piece, set: { x: 0, z: 8, turn: 90 } }]);
  expect(two.ok, two.error).toBe(true);
  expect(t.state().blocks.map((b) => [b.x + b.w / 2, b.z + b.d / 2, b.frame?.angle])).toEqual([[0, 0, undefined], [4200, 0, undefined], [0, 8000, 9000]]);
  t.undo();
  expect(t.state().blocks).toHaveLength(1);
});
it("says in plain words what doesn't fit, and changes nothing", async () => {
  const t = await page(), { pieces: [piece] } = await t.build("block", [place({ shape: "block" })]), was = JSON.stringify(t.state().blocks);
  for (const [set, words] of [
    [{ opening: [1, 1] }, /A block has no opening/], [{ door: "+Z" }, /A shape has no door/], [{ lastCut: "remove" }, /no cut/], [{ surfaces: [{ on: "north" }] }, /side of a shape/],
    [{ cut: { at: [9, 7, 0], way: [1, 0, 0] } }, /grazes/], [{ layOn: { at: [0, 0, 0], normal: [0, 0, 0] } }, /which way/],
  ] as const) { const r = await t.build("no", [{ do: "change", piece, set }]); expect(r.ok).toBe(false); expect(r.error).toMatch(words); }
  expect(JSON.stringify(t.state().blocks)).toBe(was);
});
it("tells the limits the editor really has", async () => {
  const t = await page(), { limits } = await import("../src/workshop.js");
  for (const [field, [least, most]] of Object.entries(limits.shape!)) {
    const ok = async (v: number) => (await t.run("build", { job: "a", try: true, steps: [place({ shape: "block", w: 1, d: 1, h: 1, [field]: v })] })).ok;
    expect([field, await ok(least), await ok(least - .001), await ok(field === "h" ? 17 : most), await ok(most + .001)]).toEqual([field, true, false, true, false]);
  }
});
it("switched off, an agent hears nothing of shapes, and a copy isn't known", async () => {
  const t = await page(false), { commands } = await import("../src/workshop.js"), text = JSON.stringify(commands);
  expect(text).not.toMatch(/"thing","shape"|under an arch\) or cut|layOn|lastCut|copy needs/);
  expect((await t.build("no", [place({ shape: "block" })])).ok).toBe(false);
});
