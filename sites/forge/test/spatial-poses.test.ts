import { original } from "../src/catalog.js";
import { expect, it } from "vitest";
import { compose, footprint, partition, readScene, type Row } from "../src/spatial-pages.js";
import { type Pin } from "../src/release-codec.js";
import { assetId, type Asset } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { lift } from "../src/timeline.js";
import { site, looseProp, preset, type Site } from "../src/fx-data.js";

function model(name: string): Asset {
  const model = lantern();
  model.parts[0].name = name;
  return {
    hash: assetId(model),
    model,
    poses: [245000, -220000, 14000].map((x) => ({ x, y: 4100, z: 1000, scale: 95, yaw: 0 })),
  };
}
function world(models?: Asset[], effects?: Site[]) {
  return normalize({ ...newRecipe(9, 640), studio: { ...studio(), models, effects } });
}
function fixture(r: ReturnType<typeof world>) {
  const { scene, pages } = partition(r);
  const local = readScene(JSON.parse(JSON.stringify(scene)), r.seed);
  const regions = new Map<Pin, Row[]>();
  for (const { cell, part, rows } of pages.toReversed()) {
    const pin: Pin = {
      slot: "tile",
      hash: "",
      url: "",
      bytes: 0,
      decoded: 0,
      region: { cell, part, bounds: footprint(rows), count: 0 },
    };
    regions.set(pin, structuredClone(rows));
  }
  return { local, regions };
}
it("streams each placement separately and preserves copy and version indices for linked and animated assets", () => {
  const a = model("Dawn"),
    b = model("Dusk"),
    c = model("Noon"),
    d = model("Night");
  b.poses[1].track = lift;
  const r = world([a, b, c, d], [looseProp(c.hash, 1)]);
  const { local, regions } = fixture(r);
  expect(local.assets?.map((a) => a.slot)).toEqual([0, 3]);
  expect(local.base.studio!.models?.map((a) => a.hash)).toEqual([b.hash, c.hash]);
  expect(regions.size).toBe(3);
  for (const [pin, rows] of regions) {
    expect(rows.map((row) => row[0])).toEqual(["poses", "poses"]);
    expect(JSON.stringify(rows)).not.toContain("parts");
    const near = compose(local, new Map([[pin, rows]])).studio!;
    expect(near.models!.map((a) => a.poses.length)).toEqual([1, 3, 3, 1]);
    expect(near.effects).toEqual(r.studio!.effects);
  }
  expect(compose(local, regions, true)).toEqual(r);
});
it("rejects model tampering, global budget overflow, missing, duplicate and moving placements", () => {
  const r = world([model("Test")]),
    { local, regions } = fixture(r);
  const corrupt = structuredClone(local);
  corrupt.assets![0].model.parts[0].name = "Invalid";
  expect(() => readScene(corrupt, 9)).toThrow(/version/);
  const heavy = structuredClone(local);
  heavy.assets![0].count = 64;
  expect(() => readScene(heavy, 9)).toThrow(/geometry/);
  const [[pin, rows]] = [...regions];
  expect(() => compose(local, new Map([[pin, rows]]), true)).toThrow();
  expect(() => compose(local, new Map([[pin, [...rows, ...rows]]]))).toThrow();
  const pose = rows[0];
  if (pose[0] !== "poses") throw Error("Expected a placement");
  pose[2].track = lift;
  expect(() => compose(local, regions)).toThrow();
});
const smoke: Site = { ...site("Emitter"), burst: "Smoke", x: 220000 };
it("streams silent looping emitters and checks every incoming site", () => {
  const r = world(undefined, [smoke, { ...smoke, x: -210000 }]);
  const { local, regions } = fixture(r);
  expect(local.base.studio?.effects).toBeUndefined();
  expect(regions.size).toBe(2);
  expect(compose(local, regions, true)).toEqual(r);
  const [[pin, rows]] = [...regions];
  expect(compose(local, new Map([[pin, rows]])).studio?.effects).toHaveLength(1);
  expect(() => compose(local, new Map([[pin, rows]]), true)).toThrow();
  const row = rows[0];
  if (row[0] !== "effects") throw Error("Expected an emitter");
  row[2].channel = 1;
  expect(() => compose(local, regions)).toThrow();
});
it("keeps all effects resident if even one needs state, audio, masks or gameplay", () => {
  const linked: Site[] = [
    site("Crate"),
    site("Mask"),
    site("Gust"),
    site("Emitter"),
    { ...smoke, burst: "Sparks" },
    { ...smoke, track: lift },
    { ...smoke, damage: 5 },
    { ...smoke, mode: "Burst" },
    { ...smoke, channel: 1 },
  ];
  for (const e of linked) {
    const r = world(undefined, [smoke, e]);
    const { local, regions } = fixture(r);
    expect(regions.size).toBe(0);
    expect(compose(local, regions, true)).toEqual(r);
  }
});

it("pins every copy of a painted version and honors custom emitter stains", () => {
  const a = model("Painted");
  const painted = { ...site("Paint"), studioFace: { hash: a.hash, copy: 2, part: 1 } };
  const x = world([a], [painted]);
  expect(partition(x).scene.base.studio!.models).toEqual(x.studio!.models);
  const y = world(undefined, [smoke]);
  y.studio!.paint = { ...original, effects: { recipes: { Smoke: { ...preset("Smoke"), stain: "Ash" } } } };
  expect(partition(y).scene.base.studio!.effects).toEqual([smoke]);
});

it("reads pre-catalog whole-version rows without interpreting them as pose references", () => {
  const a = model("Legacy");
  const r = world([a]);
  const base = world();
  const rows: Row[] = [["models", 0, a]];
  const pin: Pin = {
    slot: "tile",
    hash: "",
    url: "",
    bytes: 0,
    decoded: 0,
    region: { cell: "2,2", part: 0, bounds: footprint(rows), count: 0 },
  };
  const scene = readScene({ base, next: 1 }, r.seed);
  expect(compose(scene, new Map([[pin, rows]]), true)).toEqual(r);
});
