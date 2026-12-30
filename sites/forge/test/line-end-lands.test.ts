import { beforeEach, expect, it } from "vitest";
import { Forge } from "../src/forge.js";
import { StrokeClock } from "../src/stroke-clock.js";
import { newRecipe, type Recipe, type Stroke } from "../src/voxel/recipe.js";

// The real `preview`, `end`, `undo` and `clearPreviews` of the editor. The helpers, the scene and the finished ground are made up.
type Inside = {
  stroke: object | null; playing: boolean; switching: boolean; previewBusy: boolean; previewWanted: Stroke[]; pending: Promise<void> | null;
  preview(segment?: Stroke): void; end(): Promise<void>; undo(): Promise<void>; redo(): Promise<void>; cancel(): void; clearPreviews(): void;
  replace(r: Recipe, history: Stroke[], keys: string[], kind: string): Promise<boolean>;
};
const line = (id: number): Stroke => ({ id, op: "add", radiusMm: 2000, pointsMm: [[0, 0, 0], [1000, 0, 0]], profile: { curve: "round", core: 10, height: 400, noise: 0, scale: 2000 } });
const settle = () => new Promise<void>((go) => setImmediate(go));

let f: Inside, seen: number[], answers: (() => void)[], finish: () => void, crossing: boolean, light: string[];
beforeEach(() => {
  const r = newRecipe(24, 32), clock = new StrokeClock(), previews = new Map<string, null>();
  let shown: Recipe = r;
  seen = []; answers = []; finish = () => {}; crossing = false; light = [];
  f = Object.assign(Object.create(Forge.prototype), {
    displayed: { r, history: [] }, recipe: () => shown, strokeClock: clock, previews, made: new Map(), finished: new Map(), over: new Map(), meshes: new Map(), previewWanted: [], previewBusy: false, previewField: null,
    stats: { previewMs: [] }, view: { active: true }, elevation: { cancel() {} }, pen: { enabled: false, cancel() {} }, fx: {}, building: null, stroke: null, pending: null, requested: 0, historyLength: 0,
    drainHistory: [], commitQueued: false, changes: [], kept: [], entering: 0, worlds: 0, others: 0, cursor: 0, refused: { n: 0 }, built: true, switching: false, readers: new WeakMap(), lightLines: true,
    fresh: { landed: (s: Stroke) => light.push("on " + s.pointsMm.length), release: () => light.push("goes out"), clear() {} },
    kit: { crossingActive: () => crossing, controls: { say() {}, add() {} } }, note() {}, refuse(why: string) { throw Error(why); },
    blockout: { penFace: { back: () => false }, planting: { preview() {}, restore() {} }, soil: () => 0, followSoil() {}, halfExtent: 16000 },
    draw(_: unknown, preview: boolean) { if (preview) { previews.set("0,0,0", null); seen.push(clock.batches.length + 1); } },
    jobs: { preview: () => new Promise<object[]>((go) => answers.push(() => go([{ key: "0,0,0", fieldMs: 1, meshMs: 1 }]))) },
    replace: (next: Recipe, history: Stroke[]) => new Promise<boolean>((go) => (finish = () => {
      shown = next; (f as unknown as { displayed: object }).displayed = { r: next, history }; f.clearPreviews(); go(true);
    })),
  }) as Inside;
  Object.defineProperties(f, { playing: { value: false, writable: true }, strokes: { get: () => shown.edits.length }, inXR: { value: true } });
});
/** Draws a line, with one preview still at the helpers, and lets go. */
const letGo = async (id = 1) => {
  f.stroke = { s: line(id), remaining: 1 };
  f.preview(line(id));
  const asked = answers.length;
  void f.end();
  await settle();
  return asked;
};

it("shows the end of the line that was still at the helpers as the hand let go, and its light goes out again", async () => {
  expect(await letGo()).toBe(1);
  answers[0]!(); await settle();
  expect(seen).toHaveLength(1);
  expect(light).toEqual(["goes out", "on 2", "goes out"]);
  // It asks the helpers for nothing more, and the next line's previews aren't held up.
  expect([answers.length, f.previewBusy]).toEqual([1, false]);
  finish(); await settle();
  expect(f.pending).toBe(null);
});
it("never over the finished ground", async () => {
  await letGo(); finish(); await settle();
  answers[0]!(); await settle();
  expect(seen).toHaveLength(0);
});
it("never once a new line has begun, and the new line's own still come", async () => {
  await letGo();
  f.stroke = { s: line(2), remaining: 1 };
  answers[0]!(); await settle();
  expect(seen).toHaveLength(0);
  f.preview(line(2)); answers[1]!(); await settle();
  expect(seen).toHaveLength(1);
});
it("never once a new line was drawn and let go", async () => {
  await letGo();
  f.stroke = { s: line(2), remaining: 1 };
  void f.end(); await settle();
  answers[0]!(); await settle();
  expect(seen).toHaveLength(0);
});
it("never after undo or redo", async () => {
  let id = 0;
  for (const press of ["undo", "redo"] as const) {
    await letGo(++id); expect(f.pending).not.toBe(null); void f[press](); answers.at(-1)!(); await settle();
    expect(seen, press).toHaveLength(0);
    finish(); await settle(); finish(); await settle();
  }
});
it("never once another world or another change of the ground begins", async () => {
  await letGo();
  // From its first moment on, not only once something is cleared away for it.
  f.clearPreviews = () => {};
  await Promise.resolve(Forge.prototype["replace" as never] as unknown as Inside["replace"]).then((real) => real.call(f, newRecipe(24, 32), [], [], "load")).catch(() => false);
  answers[0]!(); await settle();
  expect(seen).toHaveLength(0);
});
it("never while leaving, playing or while another ground is being set down", async () => {
  let id = 0;
  for (const [what, leave] of [["a door", () => (crossing = true)], ["playing", () => (f.playing = true)], ["another ground", () => (f.switching = true)]] as const) {
    await letGo(++id); expect(f.pending).not.toBe(null); leave(); answers.at(-1)!(); await settle();
    expect(seen, what).toHaveLength(0);
    crossing = f.playing = f.switching = false; finish(); await settle();
  }
});
it("a line that was given up leaves nothing behind", async () => {
  f.stroke = { s: line(1), remaining: 1 }; f.preview(line(1)); f.cancel();
  answers[0]!(); await settle();
  expect(seen).toHaveLength(0);
});
