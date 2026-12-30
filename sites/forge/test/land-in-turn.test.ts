import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Forge } from "../src/forge.js";

// A finished stroke comes in over two or three pictures. The editor's real waiting, with made-up pictures.
type Inside = { betweenPictures(): Promise<void>; clearPreviews(past?: object): void; mayWait: boolean; breathing: (() => void)[] } & Record<string, unknown>;
let f: Inside, restored: number;
beforeEach(() => {
  vi.useFakeTimers();
  restored = 0;
  f = Object.assign(Object.create(Forge.prototype), {
    renderer: {}, stream: undefined, commitQueued: false, requested: 3, breathing: [],
    previews: new Map(), finished: new Map(), made: new Map(), over: new Map(), meshes: new Map(),
    blockout: { planting: { restore: () => restored++ }, followSoil() {} },
  }) as Inside;
  Object.defineProperties(f, { playing: { value: false, writable: true }, strokes: { value: 3 } });
});
afterEach(() => { vi.useRealTimers(); });
const waits = async () => {
  let gone = false;
  void f.betweenPictures().then(() => (gone = true));
  await vi.advanceTimersByTimeAsync(0);
  return () => gone;
};

it("goes on once a picture was drawn, and not within the picture's own work", async () => {
  const gone = await waits();
  await vi.advanceTimersByTimeAsync(50);
  expect(gone()).toBe(false);
  f.breathing.shift()!();
  await Promise.resolve();
  expect(gone()).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(gone()).toBe(true);
});
it("doesn't hang where no picture comes", async () => {
  const gone = await waits();
  await vi.advanceTimersByTimeAsync(101);
  expect(gone()).toBe(true);
  // The picture that comes after all does nothing more.
  f.breathing.shift()!();
  await vi.advanceTimersByTimeAsync(10);
});
it.each([["another stroke waits", { commitQueued: true }], ["an Undo waits", { requested: 2 }], ["it is a published world in pieces", { stream: {} }], ["nothing is drawn at all", { renderer: undefined }]])("waits for no picture where %s", async (_, now) => {
  Object.assign(f, now);
  expect((await waits())()).toBe(true);
  expect(f.breathing).toHaveLength(0);
});
it("draws a picture in between while they walk in the world, too: somebody else's stroke may come then", async () => {
  Object.assign(f, { playing: true });
  const gone = await waits();
  expect(gone()).toBe(false);
  expect(f.breathing).toHaveLength(1);
});
it("leaves the plants where the hand put them until they are planted, and only then", () => {
  f.clearPreviews({ edits: [], plants: true });
  expect(restored).toBe(0);
  f.clearPreviews({ edits: [], plants: false });
  f.clearPreviews();
  expect(restored).toBe(2);
});
