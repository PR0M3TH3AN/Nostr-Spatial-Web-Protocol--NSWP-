import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as THREE from "three";
import type { WorldKit } from "../../shared/world.js";
import { guardDressing, onItsSide, rifleOnDesk } from "../src/guard-dressing.js";
import { readModel } from "../src/studio-file.js";

const file = readFileSync(new URL("../rifle-trial/rifle.forge-model.json", import.meta.url), "utf8");

it("lays the trial rifle on its side, whole and on the desk", () => {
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
    expect(now, p.name).toEqual([0 - y! || 0, x, z]);
  });
  const show = guardDressing(file), once = show([]);
  expect(once).toHaveLength(1);
  expect(show(once)).toBe(once);
});

it("lays the item there in its place where the world offers it: on its left side, on the desk, pointing the same way", async () => {
  const [item] = ["drafts.json", "items.json"].flatMap((f) => JSON.parse(readFileSync(new URL(`../../items/${f}`, import.meta.url), "utf8")) as { d: string; size: [number, number, number] }[]).filter((i) => i.d === "rifle");
  const room = new THREE.Group();
  const kit = {
    layItem: (place: THREE.Object3D, named: string, o: { drawn?: (i: never) => void }) => {
      expect(named).toBe("rifle");
      // As the kit stands an item: on the middle of its base, its front toward -z.
      const [w, h, d] = item!.size;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0));
      const top = new THREE.Object3D();
      const front = new THREE.Object3D();
      top.position.set(0, h, 0);
      front.position.set(0, 0, -d / 2);
      [top.name, front.name] = ["top", "front"];
      place.add(body, top, front);
      queueMicrotask(() => o.drawn!(undefined as never));
      return { item: "", there: true, remove() {} };
    },
  } as unknown as WorldKit;
  const came = rifleOnDesk(kit, room);
  expect(came).toBeInstanceOf(Promise);
  await came;
  room.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(room);
  // Down on the desk's top, no higher than the rifle is wide, and as long as it is along the desk.
  expect(box.min.y).toBeCloseTo(0.76, 3);
  expect(box.max.y).toBeCloseTo(0.76 + item!.size[0], 3);
  const at = (name: string) => room.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  expect(Math.hypot(mid.x - 6.5, mid.z - 6.21)).toBeLessThan(0.07);
  // The one that is only looked at points the way its pose's yaw says: -z turned by 186 degrees.
  const way = at("front").sub(mid).setY(0).normalize();
  expect(way.dot(new THREE.Vector3(-Math.sin((186 * Math.PI) / 180), 0, -Math.cos((186 * Math.PI) / 180)))).toBeGreaterThan(0.94);
});

it("leaves the desk as it was where the world doesn't offer it", () => {
  const room = new THREE.Group();
  expect(rifleOnDesk({ layItem: () => null } as unknown as WorldKit, room)).toBeUndefined();
  expect(room.children).toHaveLength(0);
});
