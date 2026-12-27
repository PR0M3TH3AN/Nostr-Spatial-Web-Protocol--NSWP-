import { afterEach, expect, it, vi } from "vitest";
import { buildArrivalUrl } from "@nswp/core";
import { catalogue, directory, tour, tourAt, tourPath, travelRows } from "../src/quest-tour.js";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { open } from "./worlds-page.js";

afterEach(() => vi.unstubAllGlobals());

it("lists only built stops, keeps the draft before VR travel and reopens it once on return", async () => {
  const origin = "https://forge.bitblocks.network";
  const { normalize, newRecipe } = await import("../src/voxel/recipe.js");
  const flat = newRecipe(1);
  flat.terrain.heightMm = 0;
  const drawing = normalize({ ...newRecipe(5), edits: [
    { id: 1, op: "dig", pointsMm: [[1000, 0, 0]], radiusMm: 1500 },
  ] });
  const load = vi.fn(async () => ({ recipe: drawing }));
  const example = { ...tour[0], id: "sample-van", load };
  const stops = catalogue([example]), go = vi.fn();
  expect(() => catalogue([{ ...example, id: "return" }])).toThrow();
  expect(() => catalogue([example, example])).toThrow();
  expect(tourAt(new URL("/?tour=sample-van&recipe=/other.json", origin), stops)).toBeUndefined();
  const rows = directory(go, undefined, stops);
  for (const [i, stop] of stops.entries()) {
    rows.find(row => row.id === "fg-visit-" + stop.id)!.act();
    expect(tourAt(new URL(go.mock.lastCall![0], origin), stops)).toBe(stop);
    const travel = travelRows(stop, go, stops);
    for (const [id, offset] of [["next", 1], ["previous", -1]] as const) {
      travel.find(row => row.id === "fg-tour-" + id)!.act();
      expect(go.mock.lastCall![0]).toBe(tourPath(stops[(i + offset + stops.length) % stops.length]));
    }
    travel.find(row => row.id === "fg-tour-return")!.act();
    expect(go.mock.lastCall![0]).toBe("/?tour=return");
  }
  expect(load).not.toHaveBeenCalled();

  const tab = memory(), large = largeStore();
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", tab.store);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  vi.stubGlobal("indexedDB", large.indexedDB);
  const page = await open(flat, true);
  expect(await page.until(() => page.label("fg-tour"))).toBe(true);
  await page.draw(drawing);
  const assign = vi.fn();
  Object.assign(location, { assign });
  page.f.inXR = true;
  await page.press("fg-tour");
  expect(page.label("fg-visit-orchard")).toBe("Orchard");
  expect(page.label("fg-flat")).toBe("");
  page.f.pen.unsaved = true;
  await page.press("fg-visit-orchard");
  expect(await page.until(() => page.line().includes("comment"))).toBe(true);
  page.f.pen.unsaved = false;
  page.f.stream = { editing: true, draftKey: () => "stream:", overlay: [{ id: 4 }] };
  await page.press("fg-visit-orchard");
  expect(await page.until(() => page.line().includes("full copy"))).toBe(true);
  page.f.stream = undefined;
  expect(assign).not.toHaveBeenCalled();
  await page.press("fg-visit-orchard");
  expect(await page.until(() => assign.mock.calls.length, 2000), page.line()).toBe(true);
  expect(assign).toHaveBeenCalledWith(buildArrivalUrl(origin + "/?tour=orchard", { immersive: true }));
  const back = await open(flat, true, true, "?tour=return");
  expect(await back.until(() => back.root() === page.root(), 2000), back.line()).toBe(true);
  expect(back.f.recipe()).toEqual(drawing);
  expect(tab.raw.has("forge:tour-back-to")).toBe(false);
}, 15000);
