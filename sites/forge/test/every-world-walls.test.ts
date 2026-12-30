// Every wall of every world shows its material from arm's length: no world asks for it, so none can go without (docs/forge-standard.md).
import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { slots } from "../src/environment.js";
import type { Paint } from "../src/catalog.js";
import { closeSheets, fineSheets, sheetBytes } from "../src/close-tiles.js";

/** Answers with sheets at once, as the page's worker does after a while. */
class Sheets {
  onmessage?: (e: { data: Uint8Array }) => void;
  postMessage() { queueMicrotask(() => this.onmessage?.({ data: new Uint8Array((fineSheets + closeSheets.length) * sheetBytes) })); }
  terminate() {}
}

afterEach(() => { vi.unstubAllGlobals(); });

/** What the walls of a world are drawn with, once its colors and materials are on them. */
async function walls(paint: Paint, agent?: string) {
  vi.stubGlobal("__roomFittings", true);
  vi.stubGlobal("document", { baseURI: "https://example.invalid/" });
  vi.stubGlobal("Worker", Sheets);
  if (agent) vi.stubGlobal("navigator", { userAgent: agent });
  const { Blockout } = await import("../src/blockout.js"), { openThings } = await import("../src/things-choice.js");
  const b = new Blockout(new T.Scene(), new T.Group(), new T.MeshBasicMaterial()), fine = b.coatings.fine!;
  openThings(fine);
  fine.apply(paint);
  fine.set(true);
  await vi.waitFor(() => expect(fine.on).toBe(true), { timeout: 5000 });
  return { fine, key: (b as unknown as { boxes: T.Mesh<T.BufferGeometry, T.Material> }).boxes.material.customProgramCacheKey() };
}
/** Our own worlds as the build writes them, the shapes somebody starts from today, and worlds that were saved before any of this. */
async function worlds(): Promise<Record<string, Paint>> {
  const [{ pumpHouse }, { orchard }, { grove }, { splitFalls }, { woodland }, { ravine }, { ferryTrial }, { newRecipe }, { newLandscape }] = await Promise.all([
    import("../src/pump.js"), import("../orchard.mjs"), import("../grove.mjs"), import("../split-falls.mjs"), import("../woodland.mjs"), import("../ravine.mjs"),
    import("../src/ferry-trial.js"), import("../src/voxel/recipe.js"), import("../src/new-landscape.js")]);
  const made = { "pump house": pumpHouse(), "pump house at dusk": pumpHouse(true), orchard: orchard(), grove: grove(), "split falls": splitFalls(), woodland: woodland(), ravine: ravine(), ferry: ferryTrial(),
    "a new world": newRecipe(1), "new land": newLandscape(73, 320, "alpine", 100, 75, { erosion: 0, rivers: true, vegetation: true, sea: null }) } as Record<string, { studio?: { paint?: Paint } }>;
  return { ...Object.fromEntries(Object.entries(made).map(([name, r]) => [name, r.studio?.paint ?? {}])),
    "saved without a material": {}, "saved with colors alone": { finishes: { gray: { color: 0x998877 } } } as Paint };
}

const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
it.each([["a computer", undefined, false, 1], ["a headset", QUEST, true, .75]] as const)("draws the closest layer on the walls of every world on %s", async (_, agent, cheap, reach) => {
  const all = Object.entries(await worlds());
  expect(all.length).toBeGreaterThan(11);
  for (const [name, paint] of all) {
    const { fine, key } = await walls(paint, agent), { close } = fine;
    expect([name, close.on, key.endsWith("-fine-close"), close.uniforms.closeParts.value, close.uniforms.closeCheap.value, fine.things]).toEqual([name, true, true, [1, 1, 1], cheap, true]);
    expect(close.reach).toBeCloseTo(reach);
    // A wall that names no material is no concrete, and gets no holes of formwork.
    const bare = !paint.effects?.assign?.gray;
    if (bare) expect([name, fine.uniforms.plasterSlot.value[slots.indexOf("gray")]]).toEqual([name, 0]);
  }
}, 60_000);
