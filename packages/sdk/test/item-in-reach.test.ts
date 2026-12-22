// The one item a visitor followed a link to see, stood near where they arrive (item-in-reach.ts; protocol/02-doors.md, "A
// door to one thing"). Seen, pressed and refused in a real browser: trials/item-in-reach.mjs.
import type { Item } from "@nswp/core";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { halfViewOf, itemInReach, NOT_SHOWN, reachSpot, REACH_ROOM, type ItemInReachOptions } from "../src/item-in-reach.js";
import { setShowsItems } from "../src/item-store.js";

const MAKER = "a".repeat(64);
const MUG = `37303:${MAKER}:tin-mug`;
const note = { id: MUG, maker: MAKER, d: "tin-mug", title: "Tin mug", summary: "A mug of tea.", size: [0.12, 0.1, 0.09], fits: ["hand-right"] } as unknown as Item;
const model = () => new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.09), new THREE.MeshStandardMaterial());
const marker = () => new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.09), new THREE.MeshBasicMaterial({ wireframe: true }));
const open = () => true;
const asked = (o: Partial<ItemInReachOptions> = {}): ItemInReachOptions => ({
  item: MUG,
  items: { describe: vi.fn(async () => note), model: vi.fn(async () => model()) },
  takes: () => true,
  at: [0, 5],
  yaw: 0,
  canStand: open,
  material: new THREE.MeshStandardMaterial(),
  ...o,
});

afterEach(() => setShowsItems(true));

describe("where it stands", () => {
  it("is a step or two ahead and to one side, never across the way straight ahead", () => {
    const s = reachSpot({ at: [0, 5], yaw: 0, canStand: open })!;
    expect(s.z).toBeLessThan(5);
    expect(s.x).toBeGreaterThan(REACH_ROOM.floor);
    expect(Math.hypot(s.x, s.z - 5)).toBeLessThan(2.5);
  });

  it("goes to the other side where the first isn't clear, keeps from the doors, and is nowhere rather than in a wall", () => {
    expect(reachSpot({ at: [0, 0], yaw: 0, canStand: (x) => x < 0.4 })!.x).toBeLessThan(0);
    const first = reachSpot({ at: [0, 0], yaw: 0, canStand: open })!;
    const s = reachSpot({ at: [0, 0], yaw: 0, canStand: open, doors: [[first.x, first.z]] })!;
    expect(Math.hypot(s.x - first.x, s.z - first.z)).toBeGreaterThanOrEqual(REACH_ROOM.fromDoors);
    expect(reachSpot({ at: [0, 0], yaw: 0, canStand: () => false })).toBeNull();
    // Something standing between: not behind it.
    const canSee = (x: number, z: number) => Math.hypot(x - first.x / 2, z - first.z / 2) > 0.2;
    expect(reachSpot({ at: [0, 0], yaw: 0, canStand: open, canSee })).not.toEqual(first);
  });

  it("is in view as they arrive on a phone held upright, plinth and all, and still off the way straight ahead", () => {
    const phone = halfViewOf({ fov: 70, aspect: 390 / 844 });
    expect(phone).toBeCloseTo(17.9, 1);
    const s = reachSpot({ at: [0, 0], yaw: 0, canStand: open, halfView: phone })!;
    const far = Math.hypot(s.x, s.z);
    expect((Math.atan2(Math.abs(s.x) + 0.3, Math.abs(s.z)) * 180) / Math.PI).toBeLessThan(phone + 0.5);
    expect(far).toBeLessThan(4);
    expect(Math.abs(s.x)).toBeGreaterThan(0.6);
    // A desk's wider view takes the first, nearer spot; and where nothing in view is clear, one out of it will do.
    const desk = halfViewOf({ fov: 70, aspect: 1100 / 700 });
    expect(reachSpot({ at: [0, 0], yaw: 0, canStand: open, halfView: desk })).toEqual(reachSpot({ at: [0, 0], yaw: 0, canStand: open }));
    expect(reachSpot({ at: [0, 0], yaw: 0, canStand: (x) => Math.abs(x) > 0.75, canSee: open, halfView: phone })).not.toBeNull();
  });
});

describe("the item a link names", () => {
  it("stands on a plinth, facing the arrival, with a card of its own note's words", async () => {
    const card = vi.fn(() => new THREE.Object3D());
    const shown = await itemInReach(asked({ card, floor: 0.5 }));
    if (!shown.ok) throw new Error(shown.why);
    expect(shown.item.id).toBe(MUG);
    expect(shown.group.position.y).toBe(0.5);
    expect(card.mock.calls[0]).toEqual(["Tin mug", `A mug of tea.\nMade by ${"a".repeat(8)}…\nPress it to take it.`]);
    // Told how they play, it says how to take it: a click, a tap or the trigger; and again as that changes.
    await itemInReach(asked({ card, way: "touch" }));
    expect((card.mock.calls[1] as unknown as string[])[1]).toMatch(/\nTap it to take it\.$/);
    expect(shown.words("casual")).toMatch(/\nClick it to take it\.$/);
    expect(shown.words("headset")).toMatch(/\nPoint at it and pull the trigger to take it\.$/);
    shown.group.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(shown.thing).max.y - 0.5;
    expect(top).toBeGreaterThan(1);
    expect(top).toBeLessThan(1.2);
    expect(shown.footprint.at).toEqual([shown.group.position.x, shown.group.position.z]);
  });

  it("hangs its card all in view on a phone held upright, on either side and whichever way they arrive, and over the item", async () => {
    const wide = () => {
      const c = new THREE.Object3D();
      c.scale.set(1.1, 0.4, 1);
      return c;
    };
    const eye = new THREE.PerspectiveCamera(70, 390 / 844, 0.05, 100);
    for (const yaw of [0, 135]) {
      for (const side of [1, -1]) {
        const turn = (yaw * Math.PI) / 180;
        const aside = (x: number, z: number) => x * Math.cos(turn) - (z - 5) * Math.sin(turn);
        const shown = await itemInReach(asked({ card: wide, yaw, halfView: halfViewOf(eye), canStand: (x, z) => aside(x, z) * side > 0, canSee: open }));
        if (!shown.ok) throw new Error(shown.why);
        eye.position.set(0, 1.6, 5);
        eye.rotation.set(0, turn, 0);
        eye.updateMatrixWorld(true);
        shown.group.updateMatrixWorld(true);
        const at = eye.worldToLocal(shown.group.children.at(-1)!.getWorldPosition(new THREE.Vector3()));
        const reach = -at.z * Math.tan((halfViewOf(eye) * Math.PI) / 180);
        expect(Math.sign(at.x)).toBe(side);
        expect(Math.abs(at.x) + 0.55).toBeLessThan(reach);
        const thing = eye.worldToLocal(shown.group.getWorldPosition(new THREE.Vector3()));
        expect(Math.abs(thing.x - at.x)).toBeLessThan(0.45);
      }
    }
    // Where the view is wide enough, or not known (a headset), it hangs straight over the item.
    for (const halfView of [halfViewOf({ fov: 70, aspect: 1100 / 700 }), undefined]) {
      const shown = await itemInReach(asked({ card: wide, ...(halfView ? { halfView } : {}) }));
      expect(shown.ok && Math.abs(shown.group.children.at(-1)!.position.x)).toBe(0);
    }
  });

  it("stands on the floor where it is too large for a plinth", async () => {
    const big = { ...note, size: [1.4, 1.2, 1] } as unknown as Item;
    const shown = await itemInReach(asked({ items: { describe: async () => big, model: async () => new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1), new THREE.MeshStandardMaterial()) } }));
    if (!shown.ok) throw new Error(shown.why);
    expect(shown.thing.children).toHaveLength(1);
    expect(shown.footprint).toMatchObject({ w: 1.4, d: 1, height: 1.2 });
  });

  it("isn't shown, with one line, and nothing is fetched where the place, the visitor or the link rules it out", async () => {
    const cases: [string, Partial<ItemInReachOptions>][] = [
      ["no item", { item: `37300:${MAKER}:a-world` }],
      ["not taken here", { takes: () => false }],
      ["blocked", { blocked: [MAKER] }],
      ["no floor", { canStand: () => false }],
    ];
    for (const [why, o] of cases) {
      const a = asked(o);
      expect(await itemInReach(a), why).toEqual({ ok: false, said: NOT_SHOWN, why });
      expect(a.items.describe).not.toHaveBeenCalled();
      expect(a.items.model).not.toHaveBeenCalled();
    }
    setShowsItems(false);
    const off = asked();
    expect(await itemInReach(off)).toMatchObject({ ok: false, why: "items off" });
    expect(off.items.describe).not.toHaveBeenCalled();
  });

  it("isn't shown where no note is found, its model is only a marker, or anything throws", async () => {
    expect(await itemInReach(asked({ items: { describe: async () => null, model: async () => model() } }))).toMatchObject({ ok: false, why: "no note" });
    expect(await itemInReach(asked({ items: { describe: async () => note, model: async () => marker() } }))).toMatchObject({ ok: false, why: "no model" });
    expect(await itemInReach(asked({ items: { describe: async () => Promise.reject(new Error("no")), model: async () => model() } }))).toMatchObject({ ok: false, said: NOT_SHOWN });
  });
});
