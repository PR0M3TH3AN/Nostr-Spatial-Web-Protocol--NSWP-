// While the crossing's card or Stop is up, the visitor stays inside the room, and the card stays in front of them as
// they turn (the owner's Quest, 2026-12-09: he walked out of the chamber with the stick and the card was left on a
// wall behind him; docs/backlog/crossing-keeps-them-in.md).
import * as THREE from "three";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Crossing } from "../src/chamber.js";

// A page's canvas, as a stand-in: every call answers with something that takes any further call.
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true, apply: () => pen });
const g = globalThis as Record<string, unknown>;
const standIns = () => {
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
};
let chamber: typeof import("../src/chamber.js");
beforeAll(async () => {
  standIns();
  chamber = await import("../src/chamber.js");
}, 60_000);
beforeEach(standIns);
afterEach(() => {
  delete g.document;
});

const CARD = { title: "The Gallery", address: "gallery.bitblocks.network", lines: [{ text: "A world" }], buttons: [{ id: "go", label: "Go" }, { id: "back", label: "Back" }] };

const room = () => {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  rig.position.set(4, 0, -2);
  scene.updateMatrixWorld(true);
  const crossing: Crossing = chamber.createCrossing({ scene, camera, accent: "#ffb65c", motion: () => false });
  let t = 0;
  const frames = (n: number, each?: () => void) => {
    for (let i = 0; i < n; i++) {
      each?.();
      scene.updateMatrixWorld(true);
      t += 1 / 60;
      crossing.update(t, 1 / 60);
    }
  };
  const head = () => camera.getWorldPosition(new THREE.Vector3());
  const card = () => scene.getObjectByName("nswp-crossing-card") as THREE.Mesh;
  /** The way they look, as a yaw: 0 straight down -z. */
  const look = (yaw: number) => {
    camera.rotation.set(0, yaw, 0);
  };
  return { scene, rig, camera, crossing, frames, head, card, look };
};
const yawTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe("the crossing holds them while its card is up", () => {
  it("keeps the head inside the room whatever moves the rig, and says so through allows", () => {
    const r = room();
    void r.crossing.ask(CARD);
    r.frames(30);
    const middle = r.head();
    // A page's stick that never asks: 3 seconds pushing forward at a walk.
    r.frames(180, () => (r.rig.position.z -= 1.4 / 60));
    const off = Math.hypot(r.head().x - middle.x, r.head().z - middle.z);
    expect(off).toBeLessThanOrEqual(chamber.CROSSING_HOLD.inside + 1e-6);
    expect(off).toBeGreaterThan(chamber.CROSSING_HOLD.inside - 0.05);
    expect(r.crossing.allows(middle.x, middle.z - 1)).toBe(true);
    expect(r.crossing.allows(middle.x, middle.z - 3)).toBe(false);
  });

  it("never moves their body back: a step or lean in a headset leaves the rig where it is, the card follows, and says to step back in", () => {
    const r = room();
    void r.crossing.ask(CARD);
    r.frames(30);
    const rigAt = r.rig.position.clone();
    const middle = r.head();
    // The head itself walks 2 m forward in the room (the headset's own pose), over a second.
    r.frames(60, () => (r.camera.position.z -= 2 / 60));
    // The card eases after them, and settles in front once they stand.
    r.frames(60);
    expect(r.rig.position.distanceTo(rigAt)).toBeLessThan(1e-9);
    expect(Math.hypot(r.head().x - middle.x, r.head().z - middle.z)).toBeCloseTo(2, 5);
    const at = r.card().position;
    expect(angle(yawTo(r.head(), at), 0)).toBeLessThan(0.05);
    expect(Math.hypot(at.x - r.head().x, at.z - r.head().z)).toBeCloseTo(chamber.CROSSING_HOLD.away, 1);
    expect(r.scene.getObjectByName("nswp-crossing-step-back")?.visible).toBe(true);
    // Outside by their own feet, the stick still can't take them further: only back in.
    const out = Math.hypot(r.head().x - middle.x, r.head().z - middle.z);
    r.frames(60, () => (r.rig.position.z -= 1.4 / 60));
    expect(Math.hypot(r.head().x - middle.x, r.head().z - middle.z)).toBeLessThanOrEqual(out + 1e-6);
    // Stepped back in: the line goes.
    r.camera.position.set(0, 1.6, 0);
    r.frames(5);
    expect(r.scene.getObjectByName("nswp-crossing-step-back")?.visible).toBe(false);
  });

  it("a snap turn about the head moves nothing back", () => {
    const r = room();
    void r.crossing.ask(CARD);
    r.camera.position.set(0.3, 1.6, -0.2);
    r.frames(10);
    const head = r.head();
    // Turned 45° about the head, as the kit's snap turn does: the rig's place changes, the head's doesn't.
    r.rig.updateMatrixWorld(true);
    const pivot = r.head();
    r.rig.rotateY(Math.PI / 4);
    r.rig.updateMatrixWorld(true);
    r.rig.position.add(pivot.clone().sub(r.head()));
    r.frames(10);
    expect(r.head().distanceTo(head)).toBeLessThan(1e-6);
  });

  it("keeps the card in front of them as they turn, and in reach", () => {
    const r = room();
    void r.crossing.ask(CARD);
    r.frames(10);
    const first = r.card().position.clone();
    expect(angle(yawTo(r.head(), first), 0)).toBeLessThan(0.01);
    // A small look aside: the card stays where it is.
    r.look(0.2);
    r.frames(60);
    expect(r.card().position.distanceTo(first)).toBeLessThan(1e-6);
    // Turned right round: within a second and a half it is ahead of them again.
    r.look(Math.PI * 0.9);
    r.frames(90);
    const at = r.card().position;
    expect(angle(yawTo(r.head(), at), Math.PI * 0.9)).toBeLessThan(0.1);
    expect(Math.hypot(at.x - r.head().x, at.z - r.head().z)).toBeCloseTo(chamber.CROSSING_HOLD.away, 1);
    expect(angle(r.card().rotation.y, Math.PI * 0.9)).toBeLessThan(0.1);
  });

  it("stays still while a ray rests on it, so a press lands where it is aimed", () => {
    const r = room();
    void r.crossing.ask(CARD);
    r.frames(10);
    r.crossing.aim("card:pane");
    const first = r.card().position.clone();
    r.look(Math.PI / 2);
    r.frames(60);
    expect(r.card().position.distanceTo(first)).toBeLessThan(1e-6);
    r.crossing.aim(null);
    r.frames(90);
    expect(angle(yawTo(r.head(), r.card().position), Math.PI / 2)).toBeLessThan(0.1);
  });

  it("lets them go once the card is put away, and holds nobody with no card up", () => {
    const r = room();
    void r.crossing.ask(CARD);
    r.frames(10);
    r.crossing.dismiss();
    const middle = r.head();
    r.frames(120, () => (r.rig.position.z -= 1.4 / 60));
    expect(Math.hypot(r.head().x - middle.x, r.head().z - middle.z)).toBeGreaterThan(2.5);
    const free = room();
    free.frames(60, () => (free.rig.position.z -= 1.4 / 60));
    expect(free.rig.position.z).toBeCloseTo(-2 - 1.4, 1);
  });
});
