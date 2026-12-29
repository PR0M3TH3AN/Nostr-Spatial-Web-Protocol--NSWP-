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
  expect(rows.filter(row => row.id === "fg-group-rooms")).toHaveLength(1);
  const visible = (id: string) => rows.some(row => row.id === "fg-visit-" + id && !row.hidden?.());
  rows.find(row => row.id === "fg-filter-tests")!.act();
  expect(visible("empty-room") && visible("crowded-1")).toBe(true);
  expect(visible(example.id)).toBe(false);
  rows.find(row => row.id === "fg-filter-all")!.act();
  expect(visible(example.id)).toBe(true);
  const visit = travelRows(example, go, stops);
  const trip = (id: string) => visit.find(row => row.id === "fg-" + id)!;
  expect(trip("filter-rooms").hidden?.()).toBe(true);
  trip("tour-all").act();
  trip("filter-rooms").act();
  expect(trip("visit-orchard").hidden?.()).toBe(false);
  expect(trip("visit-ravine").hidden?.()).toBe(true);
  trip("tour-all").act();
  expect(trip("visit-orchard").hidden?.()).toBe(true);
  expect(go).not.toHaveBeenCalled();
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
    travel.find(row => row.id === "fg-tour-dev")!.act();
    expect(go.mock.lastCall![0]).toBe("/dev/");
  }
  expect(load).not.toHaveBeenCalled();

  const tab = memory(), large = largeStore();
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", tab.store);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  vi.stubGlobal("indexedDB", large.indexedDB);
  // My Worlds has one row for all of it: the dev world. The tour's own list opens at its address, as ever.
  const plain = await open(flat, true);
  expect(await plain.until(() => plain.label("fg-dev"))).toBe(true);
  expect(plain.label("fg-dev")).toBe("Dev world");
  expect(plain.label("fg-tour")).toBe("");
  expect(plain.label("fg-visit-orchard")).toBe("");
  const page = await open(flat, true, false, "?tour=worlds");
  expect(await page.until(() => page.label("fg-tour-back"))).toBe(true);
  expect(page.label("fg-dev")).toBe("");
  await page.draw(drawing);
  const assign = vi.fn();
  Object.assign(location, { assign });
  page.f.inXR = true;
  expect(page.label("fg-visit-orchard")).toBe("Orchard");
  await page.press("fg-filter-landscapes");
  expect(page.label("fg-visit-orchard")).toBe("");
  expect(page.label("fg-visit-ravine")).toBe("Ravine");
  await page.press("fg-filter-all");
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
  // The row itself: the same drawing is remembered on the way to the dev world.
  Object.assign(location, { assign });
  back.f.inXR = true;
  tab.store.setItem("forge:dev-door", "ravine");
  expect(await back.until(() => back.label("fg-dev"))).toBe(true);
  await back.press("fg-dev");
  expect(await back.until(() => assign.mock.calls.length === 2, 2000), back.line()).toBe(true);
  expect(assign).toHaveBeenLastCalledWith(buildArrivalUrl(origin + "/dev/", { immersive: true }));
  expect(tab.raw.has("forge:tour-back-to")).toBe(true);
  expect(tab.raw.has("forge:dev-door")).toBe(false);
}, 15000);

it("arrives on the crowded map's open ground, with the test map itself unchanged", async () => {
  const { crowded } = await import("../src/crowded.js");
  const { entities } = await import("../src/entities.js");
  const bundled = crowded(), stop = tour.find(({ id }) => id === "crowded-1")!;
  const address = new URL("http://localhost/crowded-1.json");
  vi.stubGlobal("location", new URL("http://localhost/?tour=crowded-1"));
  const read = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    expect(new URL(String(input instanceof Request ? input.url : input), "http://localhost").pathname).toBe(address.pathname);
    return Response.json(bundled);
  });
  try {
    const { recipe } = await stop.load();
    // The page checks an entrance strictly: an angle outside 0 to 359 leaves the visitor without ground.
    expect(entities(recipe.studio!.entities)).toEqual([stop.spawn]);
    expect({ ...recipe, studio: { ...recipe.studio, entities: undefined } }).toEqual({ ...bundled, studio: { ...bundled.studio, entities: undefined } });
    expect(bundled.studio!.entities).toBeUndefined();
  } finally { read.mockRestore(); vi.unstubAllGlobals(); }
});
