import { afterEach, expect, it, vi } from "vitest";
import { BlossomTiles } from "../src/blossom-tiles.js";
import { checkArrival } from "../src/entities.js";
import { isLow } from "../src/flora.js";
import { Landscape } from "../src/landscape.js";
import { checked, thumbnail } from "../src/library.js";
import { palmBay } from "../src/palm-bay.js";
import { branches, split } from "../src/release-codec.js";
import { releaseOf } from "../src/release.js";
import { publicSampleUrl } from "../src/stress-share.js";
import { testMapAt, testMaps } from "../src/test-maps.js";
import { fieldReader } from "../src/voxel/field.js";
import { formatNeeded, stateRoot } from "../src/voxel/recipe.js";
import { openSea } from "../src/water-geometry.js";

afterEach(() => vi.unstubAllGlobals());
const r = palmBay(), s = r.studio!, stops = testMaps.palmbay640.stops;

it("is the same map in every build, so two results can be compared", async () => {
  // A change here needs a new route name, or both devices measured again.
  expect(await stateRoot(checked(r))).toMatchInlineSnapshot(`"9e6e69c091dbf729410253674125511249cb6e7ed07db134b8c1e76296cf9db1"`);
  expect(formatNeeded(s, r.edits, r.terrain, 320000)).toBe(14); // what the Forge we would go back to reads
});

it("has the new sea all round, every new plant, and woods of real-size trees", () => {
  const plan = new Landscape(2560), plants = plan.compile(s, s.plants!, () => true), kinds = new Set(plants.map((p) => p.kind));
  expect(openSea(plan, true)).toBe(4000);
  expect(s.paint!.waterFX!.surf).toBe(60);
  for (const kind of ["coconut", "treefern", "banana", "bamboo", "swordfern", "longgrass", "elephantear", "oak", "pine"] as const) expect(kinds).toContain(kind);
  // The old small ferns and grass never stand among the new ones.
  expect(kinds).not.toContain("fern");
  expect(kinds).not.toContain("grass");
  expect(s.marks!.filter((m) => m.kind === "forest").every((m) => m.real)).toBe(true);
  // Nobody is put down inside a trunk.
  for (const [name, x, z] of stops) {
    const near = Math.min(...plants.filter((p) => !isLow(p.kind)).map((p) => Math.hypot(p.x / 1000 - x, p.z / 1000 - z)));
    expect(near, name).toBeGreaterThan(2.5);
  }
});

it("starts on dry sand and walks nine views from the water's edge to the top", () => {
  const { top } = fieldReader(r), at = Object.fromEntries(stops.map(([name, x, z]) => [name, top(x * 1000, z * 1000)]));
  expect(stops.map(([name]) => name)).toEqual(["beach", "surf", "reef", "palms", "jungle", "clearing", "ridge", "summit", "return"]);
  expect(stops[8].slice(1)).toEqual(stops[0].slice(1));
  expect(s.entities).toEqual([testMaps.palmbay640.entrance]);
  // All eight places of an arrival are level enough, dry and clear: with one that isn't, Forge puts everyone in the crater.
  const trunks = s.plants!.filter((p) => !isLow(p.kind));
  expect(checkArrival(s.entities![0], { height: top, water: () => 4000, clear: (x, _y, z) => !trunks.some((p) => Math.hypot(p.x - x, p.z - z) < 900) }, 320000, -128000, 384000)).toMatchObject({ ok: true, count: 8 });
  expect(at.beach).toBeGreaterThan(4200);
  expect(at.surf).toBeGreaterThan(3700);
  expect(at.surf).toBeLessThan(4000);
  expect(at.summit).toBeGreaterThan(40000);
});

it("loads from its own folder on the site, a part at a time", async () => {
  const info = { name: "Palm Bay", count: r.edits.length, world: "7".repeat(24), parent: null, seed: r.seed, date: 0, thumb: thumbnail([], r), root: await stateRoot(r) };
  const packed = await split({ info, recipe: r }, true), url = (hash: string) => "https://files.example.org/" + hash;
  const parts = packed.map(({ body, ...p }) => ({ ...p, url: url(p.hash) })), folders = await branches(parts);
  const index = releaseOf({ info, recipe: r }, parts.concat(folders.map(({ body, ...p }) => ({ ...p, url: url(p.hash) }))));
  const files = new Map([...packed, ...folders].map((p) => ["/palmbay640/" + p.hash, p.body])), asked: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (path: string) => { asked.push(path); return files.has(path) ? new Response(files.get(path)) : new Response(null, { status: 404 }); }));
  const { stream } = await BlossomTiles.start(index, "palmbay640");
  expect(stream.bundled).toBe(true);
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.every((path) => path.startsWith("/palmbay640/"))).toBe(true);
  for (const [, x, z] of stops) {
    const stage = await stream.stage({ x, z });
    if (stage) stream.commit(stage);
    expect(stream.covered(x, z)).toBe(true);
  }
  expect(await stream.editable()).toEqual(r);
});

it("opens at one address, and only that one may send its result", () => {
  expect(testMapAt({ pathname: "/", search: "?example=palmbay640" })).toBe("palmbay640");
  expect(testMapAt({ pathname: "/", search: "?example=stress640" })).toBe("bellwater640");
  expect(testMapAt({ pathname: "/", search: "?example=stress" })).toBeUndefined();
  expect(testMapAt({ pathname: "/grove", search: "?example=palmbay640" })).toBeUndefined();
  expect(publicSampleUrl("https://forge.bitblocks.network/?example=palmbay640", "palmbay640", true)).toBe(true);
  expect(publicSampleUrl("https://forge.bitblocks.network/?example=stress640", "palmbay640", true)).toBe(false);
});
