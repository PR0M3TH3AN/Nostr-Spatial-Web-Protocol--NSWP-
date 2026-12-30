import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { MapLabel, mapLabel, ourMaps } from "../src/map-label.js";

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, "info").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const make = () => {
  const phases: string[] = [], titles: string[] = [];
  return { phases, titles, label: new MapLabel({ phase: (n) => void phases.push(n) }, () => "1597b58f", (t) => void titles.push(t)) };
};

it("names each of Forge's own maps, in order, with the build", () => {
  const { phases, titles, label } = make();
  label.open(); label.open(ourMaps["woodland-dive"]);
  label.open(); label.open(ourMaps.bellwater640);
  vi.advanceTimersByTime(5000);
  expect(phases).toEqual(["Woodland Dive", "Bellwater 640 m"]);
  expect(titles.at(-1)).toBe("Bellwater 640 m · The Forge · build 1597b58f");
  expect(label.text()).toBe("Woodland Dive > Bellwater 640 m · build 1597b58f");
  expect(console.info).toHaveBeenLastCalledWith("FORGE-MAP Bellwater 640 m · build 1597b58f");
});

it("says only own world for a visitor's world and for an edited example", () => {
  const { phases, titles, label } = make();
  label.open(ourMaps.highlands);
  label.open(); label.open(); // two edits
  vi.advanceTimersByTime(1000);
  expect(phases).toEqual(["Bellwater Pass 320 m", "own world"]);
  expect(titles.at(-1)).toBe("own world · The Forge · build 1597b58f");
  label.open(); vi.advanceTimersByTime(1000);
  expect(phases).toHaveLength(2);
});

it("keeps the latest few maps of a long visit", () => {
  const { label } = make();
  for (const n of ["a", "b", "c", "d", "e"]) label.open(n);
  expect(label.text()).toBe("… > b > c > d > e · build 1597b58f");
});

it("changes nothing in a browser with no test log", () => {
  vi.stubGlobal("document", { title: "The Forge · Alpha" });
  expect(mapLabel(() => "1597b58f")).toBeNull();
  expect(document.title).toBe("The Forge · Alpha");
  expect(console.info).not.toHaveBeenCalled();
});

it("has a name for every bundled map the menus open", () => {
  const worlds = readFileSync(new URL("../src/worlds.ts", import.meta.url), "utf8");
  const asked = [...worlds.matchAll(/false,(?:false|true),(?:undefined,)?"([a-z0-9-]+)"\)/g)].map((m) => m[1]!);
  const opened = [...worlds.matchAll(/new URL\("\/\?(?:recipe=\/(?:examples\/)?|example=)([a-z0-9-]+)/g)].map((m) => m[1]!);
  for (const slug of opened) expect(asked).toContain(slug);
  // These two go through one function that opens a map by its key and names it by the same key.
  const byKey = [...worlds.matchAll(/openOurs\("([a-z0-9-]+)"/g)].map((m) => m[1]!);
  expect(worlds).toMatch(/new URL\("\/\?recipe=\/"\+key\+"\.json"[\s\S]{0,250}false,false,undefined,key[,)]/);
  expect([...new Set([...opened, ...byKey])].sort()).toEqual(["crowded-1", "fern-falls", "lantern-tarn", "oak-grove", "pump-house", "split-falls", "woodland-dive"]);
  for (const slug of [...asked, ...byKey]) expect(ourMaps[slug], slug).toBeTruthy();
});
