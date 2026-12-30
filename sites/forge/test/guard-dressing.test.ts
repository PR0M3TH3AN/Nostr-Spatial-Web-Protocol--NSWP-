import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import * as THREE from "three";
import type { WorldKit } from "../../shared/world.js";
import { dressDesk, guardDressing, onItsSide, rifleOnDesk } from "../src/guard-dressing.js";
import { readModel } from "../src/studio-file.js";

const file = readFileSync(new URL("../rifle-trial/rifle.forge-model.json", import.meta.url), "utf8");

it("lays the trial rifle on its right side, whole and on the desk", () => {
  const { model } = readModel(file), laid = onItsSide(model);
  const size = (m: typeof model) => {
    const of = (at: (p: (typeof m.parts)[number]) => number[]) => { const all = m.parts.flatMap(at); return Math.max(...all) - Math.min(...all); };
    return [of((p) => [p.x - p.width / 2, p.x + p.width / 2]), of((p) => [p.y - p.height / 2, p.y + p.height / 2]), of((p) => [p.z - p.depth / 2, p.z + p.depth / 2])];
  };
  // Only parts without a turn of their own can be laid down this way.
  expect(model.parts.every((p) => p.yaw === 0)).toBe(true);
  const [wide, high, long] = size(model), now = size(laid);
  expect(Math.abs(now[0]! - high!)).toBeLessThanOrEqual(1);
  expect(Math.abs(now[1]! - wide!)).toBeLessThanOrEqual(1);
  expect(now[2]).toBe(long);
  expect(Math.min(...laid.parts.map((p) => p.y - p.height / 2))).toBe(0);
  // Every part keeps its place among the others. The middle is what a part's place says: taken for its edge, all of them
  // slid by half their own size and lay with their upper sides in one plane, which flickered.
  const middle = (p: (typeof laid.parts)[number], q: typeof p) => [p.x - q.x, p.y - q.y, p.z - q.z];
  model.parts.forEach((p, i) => {
    const [x, y, z] = middle(p, model.parts[0]!), now = middle(laid.parts[i]!, laid.parts[0]!);
    expect(now, p.name).toEqual([y, 0 - x! || 0, z]);
  });
  const top = (name: string) => { const p = laid.parts.find((p) => p.name === name)!; return p.y + p.height / 2; };
  // The light looks up from it, and the laser is what it lies on.
  expect(top("Flashlight")).toBe(Math.max(...laid.parts.map((p) => p.y + p.height / 2)));
  expect(laid.parts.filter((p) => p.y - p.height / 2 < 5).map((p) => p.name)).toEqual(["Laser"]);
  const show = guardDressing(file), once = show([]);
  expect(once).toHaveLength(1);
  expect(show(once)).toBe(once);
  expect(once[0]!.poses.map((p) => p.liftMm)).toEqual([760]);
});

it("lays the item there in its place where the world offers it: on its right side, on the desk, pointing the same way", async () => {
  const [item] = ["drafts.json", "items.json"].flatMap((f) => JSON.parse(readFileSync(new URL(`../../items/${f}`, import.meta.url), "utf8")) as { d: string; size: [number, number, number] }[]).filter((i) => i.d === "rifle");
  const room = new THREE.Group();
  const kit = {
    layItem: (place: THREE.Object3D, named: string, o: { drawn?: (i: never) => void }) => {
      expect(named).toBe("rifle");
      // As the kit stands an item: on the middle of its base, its front toward -z.
      const [w, h, d] = item!.size;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0));
      const base = new THREE.Object3D();
      const front = new THREE.Object3D();
      front.position.set(0, 0, -d / 2);
      const left = new THREE.Object3D();
      left.position.set(-w / 2, h / 2, 0);
      [base.name, front.name, left.name] = ["base", "front", "left"];
      place.add(body, base, front, left);
      queueMicrotask(() => o.drawn!(undefined as never));
      return { item: "", there: true, remove() {} };
    },
  } as unknown as WorldKit;
  const came = rifleOnDesk(kit, room);
  expect(came).toBeInstanceOf(Promise);
  await came;
  room.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(room);
  // Down on the desk's top and nothing below it, no higher than the rifle is wide, and as long as it is along the desk.
  expect(box.min.y).toBeCloseTo(0.76, 3);
  expect(box.max.y).toBeCloseTo(0.76 + item!.size[0], 3);
  const at = (name: string) => room.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  // The light is on its left side.
  expect(at("left").y).toBeCloseTo(box.max.y, 3);
  const mid = box.getCenter(new THREE.Vector3());
  expect(Math.hypot(mid.x - 6.5, mid.z - 6.21)).toBeLessThan(0.07);
  // It points as the one that is only looked at does, within some degrees: its muzzle keeps clear of the radio's knobs.
  const way = at("front").sub(at("base")).normalize();
  expect(way.dot(new THREE.Vector3(-Math.sin((186 * Math.PI) / 180), 0, -Math.cos((186 * Math.PI) / 180)))).toBeGreaterThan(0.99);
});

it("shows the one that is only looked at until the real one is drawn, and for good where that never comes", async () => {
  const desk = (real: Promise<void> | undefined) => {
    const dropped: string[] = [], models: { previewDressing?: (a: never[]) => { hash: string }[]; drop(h: string): void } = { drop: (h) => void dropped.push(h) };
    dressDesk(models as never, file, real);
    return { dropped, shown: () => models.previewDressing?.([]).map((a) => a.hash) ?? [] };
  };
  const [hash] = guardDressing(file)([]).map((a) => a.hash);
  let came!: () => void;
  const real = desk(new Promise<void>((done) => (came = done)));
  expect([real.shown(), real.dropped]).toEqual([[hash], []]);
  came(); await Promise.resolve(); await Promise.resolve();
  expect([real.shown(), real.dropped]).toEqual([[], [hash]]);
  for (const never of [desk(undefined), desk(new Promise(() => {}))]) {
    await new Promise((done) => setTimeout(done, 5));
    expect([never.shown(), never.dropped]).toEqual([[hash], []]);
  }
});

it("doesn't lie there beside the real one that came while the room's things were still being placed", async () => {
  const { PlacedModels } = await import("../src/studio-instances.js");
  const group = new THREE.Group(), placed = new PlacedModels(group), there = () => group.children.some((o) => o.name.includes(dressing.shown));
  const dressing = guardDressing(file);
  placed.previewDressing = dressing;
  placed.apply([], () => 0);
  expect(there()).toBe(true);
  placed.drop(dressing.shown);
  expect(there()).toBe(false);
  const late = new PlacedModels(group), steps = (late.previewDressing = dressing, late.placing([], () => 0));
  late.drop(dressing.shown);
  for (const _ of steps) { /* to its end */ }
  expect(there()).toBe(false);
});

it("leaves the desk as it was where the world doesn't offer it", () => {
  const room = new THREE.Group();
  expect(rifleOnDesk({ layItem: () => null } as unknown as WorldKit, room)).toBeUndefined();
  expect(room.children).toHaveLength(0);
});

it("takes our own large model in the build people get, and nobody else's", async () => {
  vi.resetModules(); vi.stubGlobal("__roomFittings", false); vi.stubGlobal("__forgeLibrary", true);
  try {
    const files = await import("../src/studio-file.js"), { guardDressing } = await import("../src/guard-dressing.js");
    expect(guardDressing(file)([])).toHaveLength(1);
    expect(() => files.readModel(file)).toThrow(/too large/);
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});
