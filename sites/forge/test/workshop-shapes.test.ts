import { afterEach, expect, it, vi } from "vitest";

const arch = { on: "-Z", kind: "arch", x: 1, y: 0, w: 2, h: 2.4 };
const room = (set: object) => ({ do: "place", kind: "room", set: { x: 0, z: 0, y: 5, w: 8, d: 6, h: 3.5, thickness: .2, ...set } });
async function page(open = true) {
  vi.resetModules();
  const { faceCuts, roundShapes } = await import("../src/new-kinds.js");
  faceCuts.open = true; roundShapes.open = open;
  return (await import("./workshop-page.js")).made();
}
// Each test reads the page anew.
vi.setConfig({ testTimeout: 30000 });
afterEach(() => vi.resetModules());

it("an agent cuts an arch as a person does, right through and with a stone inside, in one Undo", async () => {
  const t = await page();
  const result = await t.build("arch", [room({ cuts: [{ ...arch, surfaces: [{ on: "sides", finish: "cobble", color: "#778899" }] }] })]);
  expect(result.ok, result.error).toBe(true);
  expect(t.state().blocks[0].cuts).toEqual([{ on: "-Z", kind: "arch", at: [1000, 0], size: [2000, 2400], sides: 24, depth: -200, v: 1, top: "round", rise: 1000, skins: [{ on: "sides", finish: "cobble", tint: 0x778899 }] }]);
  t.undo();
  expect(t.state().blocks).toHaveLength(0);
});
it("what look says can be given back as it is", async () => {
  const t = await page();
  const cuts = [arch, { on: "-X", kind: "circle", x: 1, y: 1, w: 1.5, h: 1.5, depth: -.1 }, { on: "+X", points: [[1, 1], [3, 1], [3, 2], [1, 2.5]], bends: [[2, .2]], depth: -.2 }, { on: "-Z", kind: "arch", x: 4, y: 0, w: 2, h: 2.4, top: "pointed", rise: .8 }];
  const { pieces: [piece], ok, error } = await t.build("all", [room({ cuts, doorTop: "round", openings: [{ wall: "-X", offset: 1.5, w: 1, h: 1.2, sill: .8, top: "pointed" }] })]);
  expect(ok, error).toBe(true);
  const was = JSON.stringify(t.state().blocks[0]), [seen] = (await t.run("look", { x: 0, z: 0 })).pieces;
  expect(seen.doorTop).toBe("round");
  for (const [i, cut] of seen.cuts.entries()) expect((await t.build("again " + i, [{ do: "change", piece, set: { changeCut: i + 1, cuts: [cut] } }])).ok).toBe(true);
  expect((await t.build("openings", [{ do: "change", piece, set: { openings: seen.openings } }])).ok).toBe(true);
  expect(JSON.stringify(t.state().blocks[0])).toBe(was);
});
it("one press' worth: the top of an entrance, and flat again", async () => {
  const t = await page(), { pieces: [piece] } = await t.build("room", [room({})]);
  const top = (doorTop: string) => t.build(doorTop, [{ do: "change", piece, set: { doorTop } }]);
  expect((await top("pointed")).ok).toBe(true);
  expect(t.state().blocks[0].doorTop).toBe("pointed");
  expect((await top("flat")).ok).toBe(true);
  expect(t.state().blocks[0]).not.toHaveProperty("doorTop");
});
it("says what is missing", async () => {
  const t = await page();
  expect((await t.build("a", [room({ cuts: [{ on: "-Z", kind: "arch", w: 2, h: 2 }] })])).error).toMatch(/needs x, y, w and h/);
  expect((await t.build("b", [room({ cuts: [{ on: "-Z", depth: -.1 }] })])).error).toMatch(/needs points/);
  expect((await t.build("c", [room({ cuts: [{ ...arch, surfaces: [{ on: "front", finish: "cobble" }] }] })])).error).toMatch(/only its inner sides/);
});
it("knows none of it while the switch is closed", async () => {
  const t = await page(false);
  expect((await t.build("arch", [room({ cuts: [arch] })])).ok).toBe(false);
  expect((await t.build("door", [room({ doorTop: "round" })])).ok).toBe(false);
});
