// An item lying in a world to be picked up (laid-item.ts, `kit.layItem`): drawn as itself where the scene lays it, taken
// by a press or a hand, gone from there while this visitor holds it, and back when they put it away.
import type { Item } from "@nswp/core";
import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { GrabOptions } from "../src/input.js";
import { setShowsItems } from "../src/item-store.js";
import { createItemLayer } from "../src/laid-item.js";

const RIFLE = `37303:${"a".repeat(64)}:rifle`;
const solid = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
const frameOnly = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ wireframe: true }));
const settled = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
const world = (o: { offered?: string[]; model?: () => THREE.Object3D; refuses?: boolean } = {}) => {
  const said = { held: "", side: "right" as "left" | "right", pressed: [] as string[], offers: new Map<unknown, string>(), grabs: new Map<THREE.Object3D, GrabOptions>(), letGo: 0 };
  const lies: boolean[] = [];
  const layer = createItemLayer({
    lies: (_thing, there) => void lies.push(there),
    items: { describe: async (id: string) => ({ id, title: "Rifle" }) as unknown as Item, model: async () => (o.model ?? solid)() },
    offered: () => o.offered ?? [RIFLE],
    holding: () => said.held,
    press: async (item) => {
      said.pressed.push(item);
      if (!o.refuses) said.held = said.held === item ? "" : item;
    },
    offerItem: (thing, item) => (item ? said.offers.set(thing, item) : said.offers.delete(thing), !!item),
    grabbable: (object, options = {}) => (said.grabs.set(object, options), () => void said.grabs.delete(object)),
    letGo: () => (said.letGo++, true),
    hands: { side: () => said.side, of: (slot) => (slot === 0 ? "left" : slot === 1 ? "right" : null), swap: () => (said.side = said.side === "left" ? "right" : "left") },
  });
  return { said, layer, lies, place: new THREE.Group() };
};
afterEach(() => setShowsItems(true));

it("lies there as itself once its files have come, and says so once: a scene puts its stand-in away then", async () => {
  const { said, layer, place } = world();
  const drawn = vi.fn();
  const laid = layer.lay(place, "rifle", { drawn })!;
  expect(laid.item).toBe(RIFLE);
  expect([laid.there, place.children.length, drawn.mock.calls.length]).toEqual([false, 0, 0]);
  await settled();
  expect([laid.there, place.children.length, drawn.mock.calls.length]).toEqual([true, 1, 1]);
  expect([...said.offers.values()]).toEqual([RIFLE]);
  layer.update();
  expect(drawn).toHaveBeenCalledTimes(1);
});

it("isn't there while this visitor holds it, and can't be pressed or taken where it was; it is back when put away", async () => {
  const { said, layer, place } = world();
  const laid = layer.lay(place, RIFLE)!;
  await settled();
  said.held = RIFLE;
  layer.update();
  expect([laid.there, place.children.length, said.offers.size, said.grabs.size]).toEqual([false, 0, 0, 0]);
  // Another thing in hand is nothing to do with it.
  said.held = `37303:${"a".repeat(64)}:dart-blaster`;
  layer.update();
  expect([laid.there, place.children.length, said.offers.size, said.grabs.size]).toEqual([true, 1, 1, 1]);
});

it("is empty from the first where they came in holding it", async () => {
  const { said, layer, place } = world();
  said.held = RIFLE;
  const laid = layer.lay(place, "rifle")!;
  await settled();
  layer.update();
  expect([laid.there, place.children.length]).toEqual([false, 0]);
});

it("taken by a hand is held in that hand, and never dragged along by the reach", async () => {
  for (const [slot, side] of [[0, "left"], [1, "right"]] as const) {
    const { said, layer, place } = world();
    layer.lay(place, "rifle");
    await settled();
    const options = [...said.grabs.values()][0]!;
    expect(options.attach).toBe(false);
    options.onGrab!(slot);
    await settled();
    expect([said.letGo, said.held, said.side]).toEqual([1, RIFLE, side]);
  }
});

it("stays where it is, in no hand, where the press was refused", async () => {
  const { said, layer, place } = world({ refuses: true });
  const laid = layer.lay(place, "rifle")!;
  await settled();
  [...said.grabs.values()][0]!.onGrab!(0);
  await settled();
  layer.update();
  expect([said.held, said.side, laid.there]).toEqual(["", "right", true]);
});

it("isn't laid, and nothing is said, where this world doesn't offer it", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { layer, place } = world({ offered: [`37303:${"a".repeat(64)}:dart-blaster`] });
  expect(layer.lay(place, "rifle")).toBeNull();
  expect(layer.lay(place, RIFLE)).toBeNull();
  expect(layer.lay(place, "")).toBeNull();
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});

it("draws no bare frame in its place where its model didn't come, and looks again when items are turned on", async () => {
  let came = false;
  const drawn = vi.fn();
  const { layer, place } = world({ model: () => (came ? solid() : frameOnly()) });
  const laid = layer.lay(place, "rifle", { drawn })!;
  await settled();
  layer.update();
  expect([laid.there, place.children.length, drawn.mock.calls.length]).toEqual([false, 0, 0]);
  came = true;
  setShowsItems(false);
  setShowsItems(true);
  await settled();
  expect([laid.there, drawn.mock.calls.length]).toEqual([true, 1]);
});

it("is taken out of the scene for good by remove", async () => {
  const { said, layer, place } = world();
  const laid = layer.lay(place, "rifle")!;
  await settled();
  laid.remove();
  layer.update();
  expect([laid.there, place.children.length, said.offers.size, said.grabs.size]).toEqual([false, 0, 0, 0]);
});

it("says what lies there for the taking once it is drawn, not when it is only in hand, and when it is gone for good", async () => {
  const { said, layer, place, lies } = world();
  const laid = layer.lay(place, "rifle")!;
  expect(lies).toEqual([]);
  await settled();
  expect(lies).toEqual([true]);
  said.held = RIFLE;
  layer.update();
  expect([laid.there, lies]).toEqual([false, [true]]);
  laid.remove();
  expect(lies).toEqual([true, false]);
});

it("says how a hand takes it once more, for a thing that asks first: by the grip, or by a pinch with no controller", async () => {
  for (const [bare, words] of [[false, "Squeeze the grip again to take it."], [true, "Pinch it again to take it."]] as const) {
    const press = vi.fn(async () => {}), grabs: GrabOptions[] = [];
    const layer = createItemLayer({ items: { describe: async () => ({ id: RIFLE }) as unknown as Item, model: async () => solid() }, offered: () => [RIFLE], holding: () => "", press, offerItem: () => true, grabbable: (_o, options = {}) => (grabs.push(options), () => {}), letGo: () => true, hands: { side: () => "right", of: () => "right", swap: () => {}, bare: () => bare } });
    layer.lay(new THREE.Group(), "rifle");
    await settled();
    grabs[0]!.onGrab!(1);
    expect(press).toHaveBeenCalledWith(RIFLE, words);
  }
});
