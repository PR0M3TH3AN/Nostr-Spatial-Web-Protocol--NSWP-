import { afterEach, expect, it, vi } from "vitest";
import { LeafPictures, paint, painted, pictureOf, picturesFor, type LeafPicture } from "../src/leaf-pictures.js";
import { checked } from "../src/library.js";
import { prepareCover } from "../src/region-cover.js";
import { isGrown } from "../src/flora.js";
import { stressWorld640 } from "../src/stress640.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

afterEach(() => vi.unstubAllGlobals());
const names = Object.keys(paint) as LeafPicture[];

it.each(names)("%s: the same picture from the worker as painted on the page", (name) => {
  const here = paint[name](), sent = pictureOf(structuredClone(painted(name)));
  const bytes = (t: typeof here) => [t.image.data, ...t.mipmaps.map((m) => (m as unknown as { data: Uint8Array }).data)].map((d) => Buffer.from(d as Uint8Array));
  expect(bytes(sent).length).toBe(bytes(here).length);
  bytes(here).forEach((b, i) => expect(b.equals(bytes(sent)[i]!)).toBe(true));
  for (const k of ["wrapS", "wrapT", "minFilter", "magFilter", "anisotropy", "generateMipmaps", "flipY", "colorSpace", "premultiplyAlpha", "unpackAlignment", "format", "type"] as const) expect([k, sent[k]]).toEqual([k, here[k]]);
  expect([sent.version > 0, sent.image.width, sent.image.height]).toEqual([true, here.image.width, here.image.height]);
});

it("a world asks for every picture its plants are drawn with", () => {
  const r = checked(stressWorld640()), want = picturesFor(r.studio);
  for (const { kind } of prepareCover(r).roots!.designs) {
    const name = isGrown(kind) ? "fronds" : kind === "pine" ? "needles" : kind === "oak" ? "oak" : undefined;
    if (name) expect(want).toContain(name);
  }
  expect(picturesFor(studio())).toEqual([]);
  expect(picturesFor({ ...studio(), plants: [{ kind: "coconut", x: 0, z: 0 }] })).toEqual(["fronds"]);
  // Painted woods of one kind of tree.
  for (const [mix, name, kind] of [[[100, 0, 0, 0], "oak", "oak"], [[0, 100, 0, 0], "needles", "pine"]] as const) {
    const wood = normalize({ ...newRecipe(3), studio: { ...studio(), marks: [{ kind: "forest", radius: 9000, points: [[0, 0, 0]], mix: [...mix] }] } });
    expect([...new Set(prepareCover(wood).plants.map((p) => p.kind))]).toEqual([kind]);
    expect(picturesFor(wood.studio)).toEqual([name]);
  }
});

const workers = (answer: (w: { onmessage?: (e: unknown) => void; onerror?: (e: unknown) => void }, name: LeafPicture) => void) => {
  const made: { ended: boolean }[] = [];
  vi.stubGlobal("document", { baseURI: "https://forge.example/" });
  vi.stubGlobal("Worker", class { ended = false; constructor() { made.push(this); } postMessage({ paint }: { paint: LeafPicture }) { queueMicrotask(() => answer(this, paint)); } terminate() { this.ended = true; } });
  return made;
};
it("each is painted once, and the worker ends", async () => {
  const asked: LeafPicture[] = [], made = workers((w, name) => { asked.push(name); w.onmessage!({ data: { name, picture: painted(name) } }); });
  const all = new LeafPictures();
  await all.prepare(["oak", "fronds"]);
  expect([asked, all.waiting.length, made.map((w) => w.ended)]).toEqual([["oak", "fronds"], 2, [true]]);
  const [oak] = all.waiting;
  expect(all.take("oak")).toBe(oak);
  await all.prepare(["oak", "fronds"]);
  expect([made.length, all.waiting.length]).toEqual([1, 1]);
});
it("a worker that fails holds nothing up: it is painted on the page", async () => {
  const made = workers((w) => w.onerror!({ preventDefault() {} }));
  const all = new LeafPictures();
  await all.prepare(["oak"]);
  expect([all.waiting.length, made[0]!.ended]).toEqual([0, true]);
  expect(all.take("oak").image.width).toBe(512);
});
