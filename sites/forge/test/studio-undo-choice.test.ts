// Undo and Redo in Studio keep the parts that are chosen, by their own number, and choose none in place of one that is gone.
import { expect, it } from "vitest";
import { Draft } from "../src/studio-model.js";

/** The lantern and three boxes, a step each. */
function three() {
  const d = new Draft(), id = () => d.part.id, boxes = [0, 1, 2].map(() => { d.add("Box"); return id(); });
  const choose = (n: number) => { d.index = d.model.parts.findIndex((p) => p.id === n); };
  return { d, id, boxes, choose, wide: (n: number) => d.model.parts.find((p) => p.id === n)!.width };
}

it("the chosen part stays chosen while a step of another one is taken back and put there again", () => {
  const { d, id, boxes: [a, b, c], choose, wide } = three();
  choose(a); d.change((_, p) => { p.width = 90; });
  choose(c);
  d.history();
  expect([id(), wide(a)]).toEqual([c, 60]);
  d.history(true);
  expect([id(), wide(a)]).toEqual([c, 90]);
  // An earlier part goes and comes back: the places move, the choice doesn't.
  choose(a); d.remove(); choose(b);
  d.history();
  expect([id(), d.model.parts.some((p) => p.id === a)]).toEqual([b, true]);
  d.history(true);
  expect([id(), d.model.parts.some((p) => p.id === a)]).toEqual([b, false]);
});
it("a part that was deleted is the chosen one again once it is back, and so is what was chosen in its place after Redo", () => {
  const { d, id, boxes: [a, b], choose } = three();
  choose(b); d.remove();
  const next = id();
  expect(next).toBe(a);
  d.history();
  expect(id()).toBe(b);
  d.history(true);
  expect(id()).toBe(next);
});
it("several chosen parts stay chosen, but for one that is gone", () => {
  const { d, id, boxes: [a, b, c], choose, wide } = three();
  choose(a); d.change((_, p) => { p.width = 90; });
  choose(b); d.selection.extra = [a, c]; d.selection.marked = [c];
  d.history();
  expect([id(), wide(a), d.members.map((p) => p.id), d.selection.marked]).toEqual([b, 60, [a, b, c], [c]]);
  // The third box is taken back.
  d.history();
  expect([id(), d.members.map((p) => p.id), d.selection.marked]).toEqual([b, [a, b], []]);
});
it("where the chosen part itself is taken back, what was chosen before it is chosen, alone", () => {
  const { d, id, boxes: [a, b, c], choose } = three();
  choose(c); d.selection.extra = [a];
  d.history();
  expect([id(), d.members.map((p) => p.id)]).toEqual([b, [b]]);
});
it("a choice in one model is never taken for a part of another", () => {
  const { d, id, boxes: [a, b], choose } = three(), other = JSON.stringify({ ...d.model, parts: d.model.parts.map((p) => ({ ...p, x: 0 })) });
  choose(a);
  d.restore(other);
  expect(d.line).toBe(1);
  choose(b); d.selection.depth = 9; d.selection.extra = [a]; d.selection.marked = [a];
  d.history();
  expect([id(), d.selection.extra, d.selection.marked]).toEqual([a, [], []]);
});
