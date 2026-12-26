/**
 * A home whose things change while it is open (`home.setItems`): what stays isn't made again, what moves keeps its
 * picture and words, and the whole of it stays one mesh.
 */
import type { Placement } from "@nswp/core";
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHome } from "../src/home.js";

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen }) };
});
afterEach(() => {
  delete g.document;
  vi.unstubAllGlobals();
});

const item = (type: string, x: number, z: number, args: string[] = [], rotation = 0): Placement => ({ source: "builtin", type, position: [x, 0, z], rotation, args });
const home = (items: Placement[], template: "open" | "hall" = "open") =>
  createHome({ d: "home", room: { template, color: "#101217", accent: "#3fc584" }, items, createdAt: 0 }, { environment: false, lights: false });
type Made = ReturnType<typeof home>;
/** The home's one mesh: what is drawn in its alloy. */
const meshes = (h: Made) => h.group.children.filter((x): x is THREE.Mesh => !!(x as THREE.Mesh).isMesh && !!(x as THREE.Mesh).geometry.getAttribute("tone"));
const shape = (h: Made) => {
  const m = meshes(h).filter((x) => x.visible);
  return m.length ? Object.fromEntries(Object.entries(m[0]!.geometry.attributes).map(([k, a]) => [k, Array.from(a.array)])) : null;
};
/** The objects of their own: signs, lamps' glows, pictures, doors. */
const objects = (h: Made) => h.group.children.filter((x) => (x as THREE.Group).isGroup);

it("a changed home looks exactly like one made with that list, in one mesh", () => {
  const first = [item("bench", 2, 3, [], 90), item("plant", -4, 0), item("lamp", 4, 0), item("note", 0, 2, ["Hello"]), item("plant", 5, 5)];
  const then = [item("table", 0, -3), item("plant", 5, 5), item("lamp", 1, -6, [], 45), item("note", 0, 4, ["Hello"], 30)];
  for (const template of ["open", "hall"] as const) {
    const h = home(first, template);
    h.setItems(then);
    const fresh = home(then, template);
    expect(meshes(h)).toHaveLength(1);
    expect(shape(h)).toEqual(shape(fresh));
    expect([h.solids, h.seats, h.markers]).toEqual([fresh.solids, fresh.seats, fresh.markers]);
    const where = (x: Made) => objects(x).map((o) => [...o.position.toArray(), Math.round(o.rotation.y * 1e6)].join()).sort();
    expect(where(h)).toEqual(where(fresh));
  }
});

it("what only moved is the same sign and the same lamp, moved; of two alike the one that stays, stays", () => {
  const h = home([item("note", 0, 2, ["Hello"]), item("lamp", 4, 0), item("lamp", -4, 0)]);
  const [sign, right, left] = objects(h);
  h.setItems([item("lamp", -4, 0), item("lamp", 9, 9), item("note", 1, 2, ["Hello"], 90)]);
  expect(new Set(objects(h))).toEqual(new Set([sign, right, left]));
  expect(left!.position.toArray()).toEqual([-4, 0, 0]);
  expect(right!.position.toArray()).toEqual([9, 0, 9]);
  expect(sign!.position.toArray()).toEqual([1, 0, 2]);
  expect(sign!.rotation.y).toBeCloseTo(Math.PI / 2);
  // Other words are another sign.
  h.setItems([item("note", 1, 2, ["Good night"], 90)]);
  expect(objects(h)).toHaveLength(1);
  expect(objects(h)[0]).not.toBe(sign);
});

it("a plant put away changes no other plant", () => {
  const h = home([item("plant", 1, 1), item("plant", 5, 5)]);
  h.setItems([item("plant", 5, 5)]);
  const alone = shape(h);
  const both = shape(home([item("plant", 1, 1), item("plant", 5, 5)]))!;
  expect(both.position!.slice(both.position!.length / 2)).toEqual(alone!.position);
});

it("the arrays a page holds go on being the home's", () => {
  const h = home([item("bench", 2, 3), item("portal", 0, -5, ["https://a.example/"]), item("portal", 3, -5, ["https://b.example/"])]);
  const { solids, seats, portals } = h;
  const [a, b] = portals;
  h.setItems([item("portal", 3, -5, ["https://b.example/"]), item("portal", 0, -8, ["https://a.example/"]), item("table", 0, 0)]);
  expect(h.portals).toBe(portals);
  expect(portals).toEqual([b, a]);
  expect(solids).toHaveLength(1);
  expect(seats).toHaveLength(0);
  h.update(1, 0.016);
});

it("what is put away is given back, once, and nothing else is", () => {
  const h = home([item("lamp", 4, 0), item("lamp", -4, 0), item("note", 0, 2, ["Hello"]), item("portal", 0, -5, ["https://a.example/"])]);
  const gone: string[] = [];
  objects(h).forEach((o, i) => o.traverse((x) => (x as THREE.Mesh).material && ((x as THREE.Mesh).material as THREE.Material).addEventListener("dispose", () => gone.push(`${i}`))));
  const old = meshes(h)[0]!.geometry;
  const freed = vi.fn();
  old.addEventListener("dispose", freed);
  h.setItems([item("lamp", 4, 0), item("portal", 0, -5, ["https://a.example/"])]);
  expect(new Set(gone)).toEqual(new Set(["1", "2"]));
  expect(gone).toHaveLength(3);
  expect(freed).toHaveBeenCalledTimes(1);
});

it("a home emptied and filled again, and one that began empty", () => {
  const h = home([item("table", 0, 0)]);
  h.setItems([]);
  expect(shape(h)).toBeNull();
  expect(h.solids).toEqual([]);
  h.setItems([item("table", 1, 0)]);
  expect(shape(h)).toEqual(shape(home([item("table", 1, 0)])));
  const none = home([]);
  none.setItems([item("table", 1, 0)]);
  expect(shape(none)).toEqual(shape(h));
});

it("the page's own list is read, never kept: writing in it afterwards changes nothing", () => {
  const mine = [item("lamp", 4, 0)];
  const h = home(mine);
  const [lamp] = objects(h);
  mine[0]!.position[0] = 7;
  h.setItems(mine);
  expect(objects(h)).toEqual([lamp]);
  expect(lamp!.position.x).toBe(7);
  expect(h.solids[0]!.at).toEqual([7, 0]);
});

it("a picture still on its way when its frame is put away is hung nowhere", async () => {
  let come: (r: unknown) => void = () => {};
  const fetched = vi.fn(() => new Promise((done) => (come = done)));
  vi.stubGlobal("fetch", fetched);
  const h = home([item("frame", 0, 0, ["https://pictures.example/a.png", "a".repeat(64)])]);
  h.setItems([item("frame", 2, 0, ["https://pictures.example/a.png", "a".repeat(64)])]);
  expect(fetched).toHaveBeenCalledTimes(1);
  h.setItems([]);
  come({ ok: false, headers: new Headers() });
  await Promise.resolve();
  expect(objects(h)).toEqual([]);
});
