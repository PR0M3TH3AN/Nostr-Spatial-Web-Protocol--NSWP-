import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import "../place-switches.js";

it("only builds moving shadow boxes for the finished guard light, in the original order", async () => {
  const { b, models } = await (await import("../bake-place-scene.js")).guardScene();
  const { gather, readPlace } = await import("../src/place-file.js");
  const { place } = b.coatings.shade.rooms;
  place.add(gather(await readPlace(readFileSync(new URL("../places/guard-evening.light", import.meta.url)))));
  b.placeLit = place.show("evening");
  const spy = vi.spyOn(models, "roomCasters");
  const frame = () => {
    place.frame(b, { fixtures: new Map(), list: [], models });
    return spy.mock.calls.at(-1)![0];
  };
  expect(frame()).toHaveLength(0);
  const copies = [...models["groups"].values()].flatMap(batch => batch.copies);
  Object.assign(copies[1]!, { motion: {} });
  Object.assign(copies[2]!, { body: {}, hidden: true });
  Object.assign(copies.at(-1)!, { body: {} });
  const all: number[] = [], still: number[] = [];
  models.roomCasters(all, still);
  const moving = all.filter((_, i) => !still.includes(i - i % 8));
  expect(moving).toHaveLength(16);
  expect(frame()).toEqual(moving);
});
