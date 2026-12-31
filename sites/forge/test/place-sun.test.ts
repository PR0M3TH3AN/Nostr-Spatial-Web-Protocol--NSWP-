import { readFileSync } from "node:fs";
import * as T from "three";
import { expect, it, vi, afterEach } from "vitest";
import { placeScene, levelPlace } from "../bake-place-scene.js";
import { levelRecipe, moodsOf } from "../place-levels.js";
import { gather, readPlace } from "../src/place-file.js";

// Match place-switches before any static import freezes the Studio limits.
vi.hoisted(() => {
  for (const key of ["__forgeLibrary", "__readSurveyVan", "__surveyVan"]) vi.stubGlobal(key, true);
});

afterEach(() => vi.unstubAllGlobals());
const file = (name: string) => readPlace(readFileSync(new URL(`../places/${name}.light`, import.meta.url))).then(p => gather(p));

it("leaves the finished light for live lamps if the sun turns, even after opening", async () => {
  const { b, models, model, studio } = await placeScene(await levelRecipe("orchard"));
  const rooms = b.coatings.shade.rooms, place = rooms.place;
  place.add(await file("orchard-built"), studio);
  place.show("built");
  const frame = () => rooms.render(b, { models, fixtures: new Map(), list: [] } as never, new T.Vector3(), model);
  // Following the visitor without turning is fine.
  b.roomSun.position.x += 30;
  b.roomSun.target.position.x += 30;
  frame();
  expect(place.ready).toBe(true);
  b.roomSun.position.z += 10;
  frame();
  expect(place.ready).toBe(false);
  expect(place.why).toMatch(/sun/i);
  expect(place.uniforms.fgPlaceOn.value).toBe(false);
  expect(b.roomLamps.every(l => l.decay === 2)).toBe(true);
});

it("opens both directions of the real window stop and changes the picture with the sun", async () => {
  expect(moodsOf("daylight")).toEqual(["built", "afternoon"]);
  const recipe = await levelRecipe("daylight"), { b, model, models } = await placeScene(recipe);
  const rooms = b.coatings.shade.rooms, place = rooms.place;
  const { openPlace } = await import("../src/place-open.js");
  const { RoomDaylightStop } = await import("../src/room-daylight-stop.js");
  vi.stubGlobal("__finishedPlaces", ["daylight"]);
  vi.stubGlobal("fetch", async (url: string) => new Response(readFileSync(new URL(".." + url, import.meta.url))));
  const stop = new RoomDaylightStop(b, 180);
  const suns = [];
  for (const mood of ["built", "afternoon"]) {
    const job = await levelPlace("daylight", recipe, mood);
    suns.push(job.lamps.find(l => l.sun)!.at);
  }
  expect(suns[0]![2]).toBeGreaterThan(0);
  expect(suns[1]![2]).toBeLessThan(0);
  expect(await openPlace("daylight", recipe, {} as never, { blockout: b } as never)).toBeUndefined();
  const views = [];
  for (const i of [0, 1, 0]) {
    stop.toggle();
    rooms.render(b, { models, fixtures: new Map(), list: [] } as never, new T.Vector3(), model);
    expect(stop.poll()).toBe("ready");
    expect(place.ready).toBe(true);
    expect(place.mood).toBe(i ? "afternoon" : "built");
    expect(b.roomSun.position.clone().sub(b.roomSun.target.position).normalize().toArray()).toEqual(suns[i]);
    views.push(place.uniforms.fgPlaceWalls.value);
  }
  expect(views[0]).not.toBe(views[1]);
  expect(views[0]).toBe(views[2]);
  stop.reset();
  expect(place.ready).toBe(false);
});

it("restores actual point lights in a finished-only world after a guard mood change", async () => {
  const { b, models, model, studio } = await placeScene(await levelRecipe("guard"));
  const rooms = b.coatings.shade.rooms, place = rooms.place;
  place.add(await file("guard-evening"), studio);
  b.placeLit = place.show("evening");
  b.apply(studio);
  expect(b.roomLamps).toHaveLength(0);
  const frame = () => rooms.render(b, { models, fixtures: new Map(), list: [] } as never, new T.Vector3(), model);
  frame();
  expect(place.ready).toBe(true);
  place.add(await file("guard-built"));
  place.show("built");
  frame();
  expect(place.ready).toBe(true);
  b.roomSun.position.x += 12;
  frame();
  expect(place.ready).toBe(false);
  expect(place.why).toMatch(/sun/i);
  expect(b.placeLit).toBe(false);
  expect(b.roomLamps.length).toBeGreaterThan(0);
  expect(b.roomLamps.some(l => l.intensity > 0)).toBe(true);
});

it("checks the Guard's separate loading path before suppressing its live lamps", async () => {
  const recipe = await levelRecipe("guard");
  const { joinedStops } = await import("../src/quest-stops.js");
  vi.stubGlobal("location", { pathname: "/", search: "?tour=guard&extras=off", href: "https://forge.invalid/?tour=guard&extras=off" });
  vi.stubGlobal("fetch", async (url: string) => url.endsWith(".json") ? Response.json(recipe) :
    new Response(readFileSync(new URL(".." + url, import.meta.url))));
  for (const turn of [false, true]) {
    if (turn) recipe.studio!.azimuth += 10;
    const scene = await joinedStops.find(s => s.id === "guard")!.load();
    const { b } = await placeScene(scene.recipe);
    await scene.beforeBuild!({} as never, { blockout: b, fx: {} } as never);
    expect(b.placeLit).toBe(!turn);
    const { place } = b.coatings.shade.rooms;
    if (turn) expect(place.why).toMatch(/sun/i);
    place.dispose();
  }
});
