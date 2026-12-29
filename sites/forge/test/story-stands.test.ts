// In a scene characters stand, turn to each other and to the player, and go back to what they did. Nobody jumps.
import * as T from "three";
import { expect, it, vi } from "vitest";
import { chrExample } from "../src/character-examples.js";
import type { ChrAnchor, ChrPerson } from "../src/character-level-data.js";
import { ChrLevelRender, type ChrPart } from "../src/character-level-render.js";
import { figure } from "../src/figure-index.js";
import * as flicker from "../src/flicker.js";
import { checked } from "../src/library.js";
import { studio } from "../src/voxel/studio.js";
import { forge } from "./particle-fixture.js";

vi.setConfig({ testTimeout: 60000 });
let clock = 1000;
vi.spyOn(flicker, "sharedClock").mockImplementation(() => clock);
const one = (id: number, who: ChrPerson, mode: ChrAnchor["mode"], x: number): ChrAnchor => ({ id, who, x, y: 0, z: 0, size: 100, turn: 0, mode, ring: 3000 });
const degrees = (r: number) => Math.round((Math.atan2(Math.sin(r), Math.cos(r)) * 180) / Math.PI);
async function level(cast: ChrAnchor[]) {
  const { f } = await forge(checked({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), cast } }));
  Object.defineProperty(f.view, "active", { value: false, writable: true, configurable: true });
  const view = new ChrLevelRender(f, () => {}, () => {}), eye = new T.Vector3(0, 1.6, 30), parts = new Map<number, ChrPart>(), stood = new Map<number, number>(), inside = view as any;
  for (const { who } of cast) inside.drafts.set(who, chrExample(who === "tobin" ? "villager" : who as "robot", figure(who)));
  view.scenes = { part: (id) => parts.get(id), stood: (id) => stood.get(id) ?? 0 };
  // How sharply they turn for a scene, up to and with the first step of the way on. Corners of the way are its own.
  let farthest = 0, sharpest = 0;
  const tick = (seconds: number, following = new Set<number>()) => { for (let i = 0; i < seconds * 72; i++) {
    const was = inside.members.map((v: any) => ({ ...v.pos })), held = inside.members.map((v: any) => v.stands);
    clock += 1 / 72;
    for (const id of parts.keys()) stood.set(id, (stood.get(id) ?? 0) + 1 / 72);
    view.update(1 / 72, eye, following, undefined, false);
    inside.members.forEach((v: any, k: number) => { if (was[k] && inside.settled) { farthest = Math.max(farthest, Math.hypot(v.pos.x - was[k].x, v.pos.z - was[k].z)); if (parts.size || v.stands || v.a.mode === "stay" || held[k]) sharpest = Math.max(sharpest, Math.abs(degrees(v.pos.yaw - was[k].yaw))); } });
  } };
  return { view, eye, parts, stood, tick, at: (id: number) => inside.members.find((v: any) => v.a.id === id), settle() { tick(1); inside.settled = true; }, most: () => [farthest, sharpest] };
}
it("one that stands turns to whom it speaks to, and back to where it was put", async () => {
  const { parts, tick, settle, at, most } = await level([one(3, "robot", "stay", -900), one(5, "tobin", "stay", 900)]);
  settle();
  parts.set(3, { look: { x: 0.9, y: 1.4, z: 0 } }); parts.set(5, { look: { x: -0.9, y: 1.1, z: 0 } });
  tick(2);
  expect([3, 5].map((id) => degrees(at(id).pos.yaw))).toEqual([90, -90]);
  // The player moves behind him while he speaks to them.
  parts.set(5, { look: { x: 3, y: 1.6, z: 0 } }); tick(2.5);
  expect(degrees(at(5).pos.yaw)).toBe(90);
  parts.clear(); tick(2);
  expect([3, 5].map((id) => degrees(at(id).pos.yaw))).toEqual([0, 0]);
  expect(most()[1]).toBeLessThan(3);
});
it("one that walks around stands where it is, and walks on from there without a jump", async () => {
  const { parts, tick, settle, at, most, stood } = await level([one(3, "robot", "roam", 0)]);
  settle(); tick(2);
  const here = { ...at(3).pos };
  parts.set(3, { look: { x: here.x + 2, y: 1.5, z: here.z } }); tick(6);
  expect([at(3).pos.x, at(3).pos.z, degrees(at(3).pos.yaw)]).toEqual([here.x, here.z, 90]);
  parts.clear(); tick(0.1);
  expect(Math.hypot(at(3).pos.x - here.x, at(3).pos.z - here.z)).toBeLessThan(0.02);
  tick(6);
  expect(Math.hypot(at(3).pos.x - here.x, at(3).pos.z - here.z)).toBeGreaterThan(0.5);
  // Where it would be, had it walked all the time but for that.
  const was = { ...at(3).pos }; at(3).walk.at = undefined; tick(1 / 72);
  expect(Math.hypot(at(3).pos.x - was.x, at(3).pos.z - was.z)).toBeLessThan(0.05);
  expect(stood.get(3)).toBeCloseTo(6, 1);
  expect(most()[0]).toBeLessThan(0.1);
  expect(most()[1]).toBeLessThan(3);
});
it("without a scene everybody walks as before", async () => {
  const a = await level([one(3, "robot", "roam", 0)]), b = await level([one(3, "robot", "roam", 0)]);
  b.view.scenes = undefined;
  const start = clock; a.settle(); a.tick(3); const p = { ...a.at(3).pos };
  clock = start; b.settle(); b.tick(3);
  expect(b.at(3).pos).toEqual(p);
});
