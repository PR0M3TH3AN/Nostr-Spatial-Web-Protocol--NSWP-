import { beforeEach, expect, it } from "vitest";
import { Group, MeshBasicMaterial, Scene, Vector3 } from "three";
import { Blockout } from "../src/blockout.js";
import { faceCuts, roundShapes } from "../src/new-kinds.js";
import { finishCut } from "../src/room-material.js";
import { layout, studio } from "../src/voxel/studio.js";
import type { FaceCut, OutlineCut, RoundCut } from "../src/voxel/face-cuts.js";
import type { Mode } from "../src/face-pen.js";

beforeEach(() => { faceCuts.open = roundShapes.open = true; });
const state = (cuts?: FaceCut[]) => layout({ ...studio(), blocks: [{ type: "room", x: -4000, y: 0, z: -3000, w: 8000, d: 6000, h: 4000, thickness: 200, finish: "gray", door: "+Z", ...(cuts ? { cuts } : {}) }] });
/** Somebody stands in the room and works on the north wall. Places are mm along it and up. */
function wall(mode?: Mode, cuts?: FaceCut[]) {
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial());
  b.apply(state(cuts));
  b.tool = "select";
  const eye = new Vector3(0, 1.65, 1.5);
  const aim = (u: number, v: number) => b.aim(eye, new Vector3(-4 + u / 1000, v / 1000, -2.8).sub(eye).normalize(), null, false)!;
  b.begin(aim(4000, 3600)); b.cancel();
  b.pick = { index: 0, light: false }; b.highlight();
  if (mode) b.penFace.arm(mode);
  const go = (...way: [number, number][]) => {
    const did = b.begin(aim(...way[0]!));
    for (const p of way.slice(1)) b.move(aim(...p));
    const next = b.finishDrag();
    if (next !== b.state) b.apply(next);
    return did;
  };
  const cut = <T extends FaceCut = FaceCut>(i = -1) => b.state.blocks[0]!.cuts?.at(i) as T;
  return { b, pen: b.penFace, aim, go, cut };
}

it("one drag over the wall is a real arch, right through it", () => {
  const { pen, go, cut, b } = wall("Arch");
  expect(go([2500, 90], [4000, 1500], [5000, 2600])).toBe(true);
  expect(cut()).toEqual({ on: "-Z", kind: "arch", at: [2500, 0], size: [2500, 2600], sides: 24, depth: -200, v: 1, top: "round", rise: 1250 });
  // It stays chosen, with its dots, and the tool stays in hand.
  expect(pen.selected?.index).toBe(0);
  expect(pen.mode).toBe("Arch");
  expect(pen.dots.visible).toBe(true);
  expect(b.dimensions).toBe("2.5 × 2.6 m, goes through a 0.2 m wall");
  const odd = structuredClone(b.state);
  pen.put(odd, { ...cut<RoundCut>(), size: [2193, 2606] }); b.apply(layout(odd)); b.highlight();
  expect(b.dimensions).toBe("2.19 × 2.61 m, goes through a 0.2 m wall");
  b.apply(layout({ ...b.state, blocks: [{ ...b.state.blocks[0]!, cuts: [{ ...cut<RoundCut>(), size: [2500, 2600] }] }] }));
  b.pick = { index: 0, light: false }; b.penFace.select(b.state.blocks[0]!, 0, 0); b.highlight();
  const state = structuredClone(b.state);
  pen.put(state, { ...cut<RoundCut>(), depth: -100 }); b.apply(layout(state)); b.highlight();
  expect(b.dimensions).toBe("2.5 × 2.6 m, 0.1 m deep");
  const next = structuredClone(b.state);
  pen.put(next, { ...cut<RoundCut>(), depth: 250 }); b.apply(layout(next)); b.highlight();
  expect(b.dimensions).toBe("2.5 × 2.6 m, 0.25 m out");
});
it("a second one needs no second press on the tool, and both can be told apart", () => {
  const { pen, go, cut } = wall("Arch");
  go([1000, 0], [3000, 2600]);
  go([4500, 0], [6500, 2600]);
  expect(cut<RoundCut>(0).at).toEqual([1000, 0]);
  expect(cut<RoundCut>(1).at).toEqual([4500, 0]);
  expect(pen.selected?.index).toBe(1);
  // A press on the first one chooses that, and draws nothing.
  go([2000, 1000]);
  expect(pen.selected?.index).toBe(0);
  expect(pen.mode).toBe("Arch");
  expect(cut(2)).toBeUndefined();
});
it("its dots change width, height and where the curve begins", () => {
  const { pen, go, cut } = wall("Arch");
  go([2500, 0], [4500, 2600]);
  go([4500, 800], [5000, 900]);
  expect(cut<RoundCut>()).toMatchObject({ at: [2500, 0], size: [2500, 2600], rise: 1250 });
  go([3750, 2600], [3800, 3000]);
  expect(cut<RoundCut>()).toMatchObject({ size: [2500, 3000], rise: 1250 });
  go([3750, 1750], [3750, 2500]);
  expect(cut<RoundCut>()).toMatchObject({ size: [2500, 3000], rise: 500 });
  expect(pen.selected?.index).toBe(0);
});
it("a press on a dot alone changes nothing, and the middle moves the arch along the floor", () => {
  const { b, go, cut } = wall("Arch");
  go([2500, 0], [4500, 2600]);
  const was = b.state;
  go([4500, 805]);
  expect(b.state).toBe(was);
  go([3500, 700], [4100, 790]);
  expect(cut<RoundCut>().at).toEqual([3100, 0]);
});
it("begins on the floor before the wall as well, and forgives a slip past an edge", () => {
  const { b, aim, cut } = wall("Arch");
  // The floor half a hand before the wall.
  const eye = new Vector3(0, 1.65, 1.5), floor = b.aim(eye, new Vector3(-1.5, 0, -2.6).sub(eye).normalize(), null, false)!;
  expect(floor.y).toBeCloseTo(.0, 1);
  expect(b.begin(floor)).toBe(true);
  b.move(aim(4500, 2600));
  b.apply(b.finishDrag());
  expect(cut<RoundCut>()).toMatchObject({ on: "-Z", at: [2500, 0], size: [2000, 2600] });
  b.begin(aim(5000, 2600)); b.move(aim(6500, -200));
  b.apply(b.finishDrag());
  expect(cut<RoundCut>()).toMatchObject({ at: [5000, 0], size: [1500, 2600] });
});
it("draws a true circle", () => {
  const { go, cut } = wall("Circle");
  go([3000, 1000], [4500, 1400]);
  expect(cut()).toEqual({ on: "-Z", kind: "circle", at: [3000, 1000], size: [1500, 1500], sides: 48, depth: -200, v: 1 });
});
it("an outline goes corner by corner, may slant, and closes on its first corner", () => {
  const { b, pen, go, cut } = wall("Outline");
  go([2000, 1000]); go([4000, 1000]); go([4500, 2000]);
  expect(pen.unclosed).toBe(3);
  expect(b.state.blocks[0]!.cuts).toBeUndefined();
  go([2000, 1000]);
  expect(pen.unclosed).toBe(0);
  expect(pen.drawn).toMatchObject({ v: 1, points: [[2000, 1000], [4000, 1000], [4500, 2000]] });
  const next = structuredClone(b.state);
  pen.put(next, { ...pen.drawn!, depth: pen.depthOf("in") });
  b.apply(layout(next));
  expect(cut()).toMatchObject({ depth: -100, v: 1 });
  expect(pen.selected?.index).toBe(0);
  expect(pen.mode).toBe("Outline");
});
it("a line is drawn edge by edge too, and Shift holds it straight", () => {
  const { pen, go } = wall("Outline");
  go([2000, 1000], [4000, 1080]);
  // Nearly level is level.
  expect(pen.unclosed).toBe(2);
  pen.even = true;
  go([4000, 1000], [4900, 2000]);
  pen.even = false;
  expect(pen.close()).toBe(true);
  const [, , p] = (pen.drawn as OutlineCut).points;
  expect(p![0] - 4000).toBe(p![1] - 1000);
});
it("takes back the last corner, and the pen after the first", () => {
  const { pen, go } = wall("Outline");
  go([2000, 1000]); go([4000, 1000]);
  expect(pen.back()).toBe(true);
  expect(pen.unclosed).toBe(1);
  pen.back();
  expect(pen.unclosed).toBe(0);
  expect(pen.mode).toBe("Outline");
  expect(pen.close()).toBe(false);
});
it("a whole line drawn by hand closes when the hand lets go", () => {
  const { pen, go } = wall("Outline");
  go([2000, 1000], [2700, 1010], [4000, 1000], [4000, 1500], [4010, 2000], [3500, 2500], [3000, 3000], [2500, 2500], [2000, 2000]);
  expect(pen.unclosed).toBe(0);
  expect((pen.drawn as OutlineCut).points).toEqual([[2000, 1000], [4000, 1000], [4000, 2000], [3000, 3000], [2000, 2000]]);
});
it("the middle of an edge is pulled into a curve, and a corner is moved", () => {
  const { go, cut } = wall(undefined, [{ on: "-Z", v: 1, points: [[2000, 1000], [4000, 1000], [4000, 2000], [3000, 2500], [2000, 2000]], depth: -100 }]);
  go([3000, 1500]);
  go([4000, 1500], [4400, 1500]);
  expect(cut<OutlineCut>().bends).toEqual([[1, 400]]);
  go([3000, 2500], [3000, 3000]);
  expect(cut<OutlineCut>()).toMatchObject({ points: [[2000, 1000], [4000, 1000], [4000, 2000], [3000, 3000], [2000, 2000]], bends: [[1, 400]] });
});
/** What the owner drew: an arch in steps of 25 cm. */
const stepped: FaceCut = { on: "-Z", depth: -200, points: [[2000, 0], [2000, 1750], [2250, 1750], [2250, 2250], [2500, 2250], [2500, 2500], [3000, 2500], [3000, 2750], [4000, 2750], [4000, 2500], [4500, 2500], [4500, 2250], [4750, 2250], [4750, 1750], [5000, 1750], [5000, 0]] };
it("an arch in steps is offered as a real one, once it is chosen", () => {
  const { b, pen, go, cut } = wall(undefined, [stepped]);
  expect(pen.meant).toBeUndefined();
  go([3500, 1000]);
  expect(pen.meant).toMatchObject({ kind: "arch", top: "round", at: [2000, 0], size: [3000, 2750], depth: -200 });
  const next = structuredClone(b.state);
  pen.put(next, pen.meant!);
  b.apply(layout(next));
  expect(cut<RoundCut>().kind).toBe("arch");
  expect(pen.selected?.index).toBe(0);
  expect(pen.meant).toBeUndefined();
});
it("after Undo the tool is still in hand, to draw it again", () => {
  const { b, pen, go, cut } = wall("Arch");
  const before = b.state;
  go([2500, 0], [4500, 2600]);
  const made = cut();
  b.apply(before); b.highlight();
  expect(pen.selected).toBeUndefined();
  expect(pen.mode).toBe("Arch");
  go([2500, 0], [4500, 2600]);
  expect(cut()).toEqual(made);
  // Not with a room that is gone.
  b.pick = null; b.highlight();
  expect(pen.mode).toBeUndefined();
});
it("a refused arch leaves the wall as it was and the tool in hand", () => {
  const { b, pen, go, aim } = wall("Arch");
  go([2500, 0], [4500, 2600]);
  const was = b.state;
  b.begin(aim(1000, 0)); b.move(aim(3500, 2600));
  expect(() => b.finishDrag()).toThrow(/apart/);
  expect(b.state).toBe(was);
  expect(pen.mode).toBe("Arch");
  // A press without a way draws nothing and says so.
  b.begin(aim(1000, 500));
  expect(() => b.finishDrag()).toThrow(/Nothing was drawn/);
  expect(pen.mode).toBe("Arch");
});
it("a change that was refused keeps what is drawn", () => {
  const { b, pen, go } = wall("Outline");
  go([2000, 1000]); go([4000, 1000]); go([3000, 2000]); pen.close();
  const next = structuredClone(b.state);
  pen.put(next, { ...pen.drawn!, depth: -200 });
  b.highlight();
  expect(pen.drawn).toBeDefined();
});
it("the top of the next arch and of a chosen one", () => {
  const { pen, go } = wall("Arch");
  expect(pen.topped("pointed")).toBeUndefined();
  go([2500, 0], [4500, 2600]);
  expect(pen.selected?.cut).toMatchObject({ top: "pointed", rise: 1732 });
  expect(pen.topped("round")).toMatchObject({ top: "round", rise: 1000 });
  expect(pen.way).toBe("through");
});
it("with the switch closed there are no dots and an outline goes in steps", () => {
  roundShapes.open = false;
  const { pen, go } = wall(undefined, [stepped]);
  go([3500, 1000]);
  expect(pen.selected?.index).toBe(0);
  expect(pen.dots.visible).toBe(false);
  expect(pen.meant).toBeUndefined();
});

it("a shape shows its own material in a room without any other, and stays chosen as it gets one", () => {
  const { b, pen, go, cut } = wall("Arch");
  go([2500, 90], [4000, 1500], [5000, 2600]);
  const drawn = () => (b as unknown as { skins: { on: boolean } }).skins.on;
  expect(drawn()).toBe(false);
  for (const [finish, tint] of [["cobble", 0xa45c46], ["orange", 0x334455]] as const) {
    const next = structuredClone(b.state);
    pen.put(next, finishCut(next.blocks[0]!, cut(), "sides", { finish, tint, pattern: "stone" }));
    b.apply(layout(next)); b.highlight();
    expect(cut().skins).toHaveLength(1);
    expect(drawn()).toBe(true);
    expect(pen.selected?.index).toBe(0);
  }
});
