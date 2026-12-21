import { expect, it, vi, afterEach } from "vitest";
import { BlossomTiles } from "../src/blossom-tiles.js";
import { stressWorld640 } from "../src/stress640.js";
import { checked, thumbnail } from "../src/library.js";
import { tilePlan } from "../src/voxel/residency.js";
import { Landscape } from "../src/landscape.js";
import { split, assemble, branches, LAYERED, treeLeaves } from "../src/release-codec.js";
import { releaseOf } from "../src/release.js";
import { stateRoot } from "../src/voxel/recipe.js";

afterEach(() => vi.unstubAllGlobals());

it("extends Bellwater with editable eastern landmarks and streaming terrain within budget", async () => {
  const r = checked(stressWorld640()),
    s = r.studio!;
  expect(r.boundsMm).toEqual([-320000, -8000, -320000, 320000, 24000, 320000]);
  expect(await stateRoot(r)).toBe(await stateRoot(stressWorld640()));
  const info = {
    name: "Eastern Bellwater",
    count: r.edits.length,
    world: "b".repeat(24),
    parent: null,
    seed: r.seed,
    date: 0,
    thumb: thumbnail([], r),
    root: await stateRoot(r),
  };
  const packed = await split({ info, recipe: r }, true);
  const parts = packed.map(({ body, ...p }) => ({ ...p, url: "https://files.example.org/" + p.hash }));
  const folders=await branches(parts);
  const index=releaseOf({info,recipe:r},parts.concat(folders.map(({body,...p})=>({...p,url:"https://files.example.org/"+p.hash}))));
  expect(index.format).toBe(LAYERED);
  const local = new Map([...packed,...folders].map((p) => ["/bellwater640/" + p.hash, p.body]));
  const bodies=index.parts.map(p=>local.get("/bellwater640/"+p.hash)!);
  const leaves=await treeLeaves(index,bodies);
  const restored=await assemble(index,[...bodies,...leaves.map(p=>local.get("/bellwater640/"+p.hash)!)]);
  expect(restored.recipe).toEqual(r);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string) =>
      local.has(path) ? new Response(local.get(path)) : new Response(null, { status: 404 }),
    ),
  );
  const { stream } = await BlossomTiles.start(index, true);
  const start = stream.stats;
  expect(start.resident).toBeLessThan(start.total);
  for (const [x, z] of [
    [128, 0],
    [192, -15],
    [260, -4],
    [296, 12],
  ]) {
    const stage = await stream.stage({ x, z });
    if (stage) stream.commit(stage);
    expect(stream.covered(x, z)).toBe(true);
    expect(stream.stats.resident).toBeLessThan(start.total);
  }
  expect(stream.stats.reads).toBeGreaterThan(start.reads);
  expect(stream.stats.resident).toBeLessThan(stream.stats.reads);
  expect(await stream.editable()).toEqual(r);
  expect(new Set(leaves.map(p=>p.region!.cell)).size).toBe(25);
  expect(leaves).toHaveLength(54);
  expect(new Set(leaves.map(p=>p.region!.layer)).size).toBe(9);
  expect(start.systems).toEqual(["gameplay","physics","triggers"]);
  expect(stream.horizon?.entries.length).toBeGreaterThan(500);
  expect(parts).toHaveLength(60); // Scene, model, horizon, three resident systems, 54 independent spatial pages.
  expect(parts.reduce((n, p) => n + p.decoded, 0)).toBeLessThan(160000);
  const jobs = [0, 128, 192, 260, 296].map((x) => tilePlan(r, [{ x, z: 0 }]).size);
  expect(Math.max(...jobs)).toBeLessThan(1000);
  expect(s.models![0].poses).toHaveLength(8);
  expect(s.blocks.length).toBeGreaterThan(256);
  expect(s.lights.length).toBeGreaterThan(4);
  expect(s.lights.some((l) => l.x > 256000)).toBe(true);
  expect(s.blocks.filter((b) => b.type === "room" && b.x > 160000).length).toBeGreaterThan(8);
  expect(r.edits.some((e) => e.profile && e.radiusMm >= 16000)).toBe(true);
  expect(s.marks!.some((m) => m.kind === "river" && m.points[0][0] < 256000 && m.points.at(-1)![0] > 256000)).toBe(
    true,
  );
});
it("scatters vegetation on both sides and keeps the outer cascade connected", () => {
  const r = stressWorld640(),
    s = r.studio!,
    plan = new Landscape(2560);
  const plants = plan.compile(s, s.plants!, () => true);
  expect(plants.length).toBeGreaterThan(10000);
  expect(plants.filter((p) => p.kind === "oak" || p.kind === "pine").length).toBeGreaterThan(2000);
  expect(plan.pages.maskBytes).toBeLessThan(8 * 1024 * 1024);
  expect(plants.some((p) => p.x < -200000)).toBe(true);
  expect(plants.some((p) => p.x > 250000)).toBe(true);
  expect(plan.level(256000, -46000)).toBeGreaterThan(3500);
  expect(plan.level(260000, -36400)).toBe(3540);
});
