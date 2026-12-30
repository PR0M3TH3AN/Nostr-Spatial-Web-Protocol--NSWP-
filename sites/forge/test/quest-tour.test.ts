import { afterEach, expect, it, vi } from "vitest";
import { buildArrivalUrl } from "@nswp/core";
import { catalogue, tour, tourAt, tourPath, travelRows } from "../src/quest-tour.js";
import { doorRows } from "../src/dev-list.js";
import { devDoors } from "../dev-doors.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { open } from "./worlds-page.js";

const json = (file: string) => JSON.parse(readFileSync(join(__dirname, "..", file), "utf8"));
/** As the build makes it (dev-page.mjs), with this build's stops alone. */
const list = json("dev-doors.json"), ours = new Set(tour.map(({ id }) => id));
const made = devDoors({ sites: json("../sites.json"), stops: tour, list: {
  ...list, lines: Object.fromEntries(Object.entries(list.lines).filter(([id]) => ours.has(id))),
} });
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
  const visit = travelRows(example, go, doorRows(made.halls, made.doors, go, () => {}, { section: "my-worlds" }), stops);
  const trip = (id: string) => visit.find(row => row.id === id)!;
  expect(trip("dev-door-orchard").hidden?.()).toBe(true);
  trip("fg-tour-all").act();
  expect(trip("dev-door-orchard").hidden?.()).toBe(false);
  trip("dev-find").act("ravine");
  expect([trip("dev-door-orchard").hidden?.(), trip("dev-door-ravine").hidden?.()]).toEqual([true, false]);
  trip("fg-tour-all").act();
  expect(trip("dev-door-ravine").hidden?.()).toBe(true);
  expect(go).not.toHaveBeenCalled();
  for (const [i, stop] of stops.entries()) {
    expect(tourAt(new URL(tourPath(stop), origin), stops)).toBe(stop);
    const travel = travelRows(stop, go, [], stops);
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
  vi.stubGlobal("__devWorld", made);
  // My Worlds has one row for all of it. It opens a page: the halls, and every door as a row.
  const plain = await open(flat, true);
  expect(await plain.until(() => plain.label("fg-dev"))).toBe(true);
  expect(plain.label("fg-dev")).toBe("Dev Worlds");
  // Never under a long list of worlds.
  const order = plain.order(), at = order.indexOf("fg-dev");
  for (const id of ["fg-count", "fg-tile-0", "fg-flat", "fg-prev"]) expect(order.indexOf(id), id).toBeGreaterThan(at);
  for (const id of ["fg-tour", "dev-door-orchard", "fg-dev-halls", "dev-test-share", "fg-tests", "fg-test-share", "fg-test-palmbay640", "fg-test-rooms"]) expect(plain.label(id), id).toBe("");
  await plain.press("fg-dev");
  expect([plain.label("fg-dev"), plain.label("fg-dev-halls"), plain.label("dev-test-share")]).toEqual(["", "Walk through the halls", "Share test results"]);
  await plain.press("fg-tour-back");
  expect([plain.label("fg-dev"), plain.label("fg-dev-halls")]).toEqual(["Dev Worlds", ""]);
  // Its address opens the same page.
  const page = await open(flat, true, false, "?tour=worlds");
  expect(await page.until(() => page.label("fg-tour-back"))).toBe(true);
  expect(page.label("fg-dev")).toBe("");
  await page.draw(drawing);
  const assign = vi.fn();
  Object.assign(location, { assign });
  page.f.inXR = true;
  for (const door of made.doors) expect(page.label("dev-door-" + door.id), door.id).toBe(door.name);
  await page.press("dev-find", "ravine");
  expect([page.label("dev-door-orchard"), page.label("dev-door-ravine"), page.label("dev-test-share")]).toEqual(["", "Ravine", ""]);
  await page.press("dev-all");
  expect(page.label("dev-door-orchard")).toBe("Orchard");
  expect(page.label("fg-flat")).toBe("");
  page.f.pen.unsaved = true;
  await page.press("dev-door-orchard");
  expect(await page.until(() => page.line().includes("comment"))).toBe(true);
  page.f.pen.unsaved = false;
  page.f.stream = { editing: true, draftKey: () => "stream:", overlay: [{ id: 4 }] };
  await page.press("dev-door-orchard");
  expect(await page.until(() => page.line().includes("full copy"))).toBe(true);
  page.f.stream = undefined;
  expect(assign).not.toHaveBeenCalled();
  await page.press("dev-door-orchard");
  expect(await page.until(() => assign.mock.calls.length, 2000), page.line()).toBe(true);
  expect(assign).toHaveBeenCalledWith(buildArrivalUrl(origin + "/?tour=orchard", { immersive: true }));
  const back = await open(flat, true, true, "?tour=return");
  expect(await back.until(() => back.root() === page.root(), 2000), back.line()).toBe(true);
  expect(back.f.recipe()).toEqual(drawing);
  expect(await back.until(() => !tab.raw.has("forge:tour-back-to"), 2000)).toBe(true);
  // To the halls: the same drawing is remembered, and one begins at the entrance.
  Object.assign(location, { assign });
  back.f.inXR = true;
  tab.store.setItem("forge:dev-door", "ravine");
  expect(await back.until(() => back.label("fg-dev"))).toBe(true);
  await back.press("fg-dev");
  await back.press("fg-dev-halls");
  expect(await back.until(() => assign.mock.calls.length === 2, 2000), back.line()).toBe(true);
  expect(assign).toHaveBeenLastCalledWith(buildArrivalUrl(origin + "/dev/", { immersive: true }));
  expect(tab.raw.has("forge:tour-back-to")).toBe(true);
  expect(tab.raw.has("forge:dev-door")).toBe(false);

  // A test's door carries the test along, and "Back to the dev world" will stand beside it. Another world opens as any door does.
  const tests = await open(flat, true, true, "?tour=worlds");
  Object.assign(location, { assign });
  tests.f.inXR = true;
  const takeDoor = tests.kit.takeDoor = vi.fn();
  expect(await tests.until(() => tests.label("dev-door-costs"))).toBe(true);
  await tests.press("dev-door-costs");
  expect(await tests.until(() => assign.mock.calls.length === 3, 2000), tests.line()).toBe(true);
  expect(assign).toHaveBeenLastCalledWith(buildArrivalUrl(origin + "/?example=stress640", { immersive: true }));
  expect(tab.store.getItem("forge:quest-test")).toMatch(/^costs \d+$/);
  expect(tab.store.getItem("forge:dev-door")).toBe("costs");
  await tests.press("dev-door-arcade");
  expect(await tests.until(() => takeDoor.mock.calls.length, 2000), tests.line()).toBe(true);
  expect(takeDoor).toHaveBeenCalledWith(expect.objectContaining({ label: "The Arcade", destination: made.doors.find((d: { id: string }) => d.id === "arcade")!.to }));
  await tests.press("dev-door-forge");
  expect([tests.label("fg-dev"), assign.mock.calls.length]).toEqual(["Dev Worlds", 3]);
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

it("opens the guard room without its extras by the address, and no other stop", () => {
  const stops = [{ ...tour[0]!, id: "guard" }, { ...tour[0]!, id: "cabin" }], at = (search: string) => tourAt({ pathname: "/", search }, stops);
  expect(at("?tour=guard&extras=off")).toBe(stops[0]);
  for (const how of ["1", "short"]) expect(at("?tour=guard&costs=" + how)).toBe(stops[0]);
  expect([at("?tour=guard&costs=2"), at("?tour=cabin&costs=1")]).toEqual([undefined, undefined]);
  expect(at("?tour=guard&extras=on")).toBeUndefined();
  // With all of the world outside drawn (room-view.ts), every stop is the one it was.
  for (const how of ["", "&extras=off", "&costs=1", "&light=old"]) expect(at("?tour=guard" + how + "&outside=all")).toBe(stops[0]);
  expect(at("?tour=cabin&outside=all")).toBe(stops[1]);
  expect(at("?tour=cabin&extras=off")).toBeUndefined();
});
