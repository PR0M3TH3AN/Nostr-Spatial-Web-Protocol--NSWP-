import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { BlossomTiles } from "../src/blossom-tiles.js";
import { thumbnail } from "../src/library.js";
import { split, branches } from "../src/release-codec.js";
import { releaseOf } from "../src/release.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { stressWorld640 } from "../src/stress640.js";
import { placeScene } from "../bake-place-scene.js";
import { gather, readPlace, placeSource } from "../src/place-file.js";
import { PlaceLight } from "../src/place-light.js";
import { openPlace } from "../src/place-open.js";

afterEach(() => vi.unstubAllGlobals());

it("recognizes a partial Bellwater arrival only for this build's unedited bundled world", async () => {
  const recipe = stressWorld640(), id = "bellwater640", root = await stateRoot(recipe);
  const info = { name: "Bellwater", count: recipe.edits.length, world: "6".repeat(24), parent: null,
    seed: recipe.seed, date: 0, thumb: thumbnail([], recipe), root };
  const parts = await split({ info, recipe }, true);
  const pins = parts.map(({ body, ...pin }) => ({ ...pin, url: "https://files.example.org/" + pin.hash }));
  const folders = await branches(pins);
  const index = releaseOf({info,recipe}, pins.concat(folders.map(({ body, ...pin }) => ({ ...pin, url: "https://files.example.org/" + pin.hash }))));
  const local = new Map([...parts,...folders].map(p => ["/bellwater640/" + p.hash, p.body]));
  local.set("/places/bellwater640-built.light", new Uint8Array(readFileSync(new URL("../places/bellwater640-built.light",import.meta.url))));
  vi.stubGlobal("fetch", async (path: string) => local.has(path) ? new Response(local.get(path)) : new Response(null, {status:404}));
  vi.stubGlobal("__finishedPlaces", [id]);
  vi.stubGlobal("__finishedStreams", { [id]: { root, from: placeSource(recipe.studio!), lights: recipe.studio!.lights } });
  const arrival = await BlossomTiles.start(index, id);
  const { stream } = arrival;
  stream.map = id;
  expect(placeSource(arrival.recipe.studio!)).not.toBe(placeSource(recipe.studio!));
  const place = new PlaceLight(), rooms = { place, switched() {} };
  const forge = { stream, blockout: { coatings: { shade: { rooms } } } };
  const open = () => openPlace(id, arrival.recipe, {} as never, forge as never);
  expect(await open()).toBeUndefined();
  expect(place.ready).toBeTruthy();
  // A street lamp behind a wall in a missing tile must never look like a
  // light shining through an opening. Compare every slot to the full map.
  const { b, models } = await placeScene(recipe);
  const full = b.coatings.shade.rooms.place;
  full.add(gather(await readPlace(local.get("/places/bellwater640-built.light")!)));
  full.show("built");
  full.frame(b, { models, fixtures: new Map(), list: [] });
  const data = (p: PlaceLight) => p.uniforms.fgPlaceBook.value!.image.data as unknown as Float32Array;
  for (const y of [1,3,5]) {
    const line = (p: PlaceLight) => data(p).slice(y * 1024, (y+1) * 1024);
    expect(line(place)).toEqual(line(full));
  }
  full.dispose();
  place.dispose();
  stream.editing = true;
  expect(await open()).toMatch(/other walls/);
  stream.editing = false;
  vi.stubGlobal("__finishedStreams", { [id]: { root: "other", from: placeSource(recipe.studio!) } });
  expect(await open()).toMatch(/other walls/);
  expect(place.ready).toBeFalsy();
});
