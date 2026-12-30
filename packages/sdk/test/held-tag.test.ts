import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createHeldTag, heldTagLines, HELD_TAG, HELD_TAG_START, stepHeldTag, type HeldTagState } from "../src/held-tag.js";
import { headsetBar } from "../src/menu-drawing.js";
import type { UiView } from "../src/ui/model.js";

/**
 * Which button does what, over the holding hand in a headset (held-tag.ts; the owner, 2026-12-09: "The dart guns
 * reload also seems missing from the buttons"), and Fire and Reload leading the headset's bar while held.
 */
const blaster = { use: "Fire", second: "Reload" };
const run = (s: HeldTagState, seconds: number, o: { key: string; touching?: boolean }, step = 1 / 72) => {
  for (let t = 0; t < seconds - 1e-9; t += step) s = stepHeldTag(s, { dt: step, key: o.key, touching: !!o.touching });
  return s;
};

describe("the tag over the holding hand", () => {
  it("says the trigger and B in the right hand, the trigger and Y in the left, and nothing for a thing that does nothing", () => {
    expect(heldTagLines(blaster, "right")).toEqual([["Trigger", "Fire"], ["B", "Reload"]]);
    expect(heldTagLines(blaster, "left")).toEqual([["Trigger", "Fire"], ["Y", "Reload"]]);
    expect(heldTagLines({ use: "Light" }, "right")).toEqual([["Trigger", "Light"]]);
    expect(heldTagLines({}, "right")).toEqual([]);
    expect(heldTagLines(null, "right")).toEqual([]);
  });

  it("shows when a thing is taken up, for a few seconds, then goes", () => {
    let s = run(HELD_TAG_START, 0.5, { key: "right|blaster" });
    expect(s.k).toBe(1);
    s = run(s, HELD_TAG.firstS - 0.5 - 0.05, { key: "right|blaster" });
    expect(s.k).toBe(1);
    s = run(s, 0.05 + HELD_TAG.fadeS + 0.05, { key: "right|blaster" });
    expect(s.k).toBe(0);
  });

  it("comes back while the thumb rests on B or Y, and for a moment after it leaves", () => {
    let s = run(HELD_TAG_START, HELD_TAG.firstS + 1, { key: "right|blaster" });
    expect(s.k).toBe(0);
    s = run(s, 1, { key: "right|blaster", touching: true });
    expect(s.k).toBe(1);
    s = run(s, HELD_TAG.afterTouchS - 0.1, { key: "right|blaster" });
    expect(s.k).toBe(1);
    s = run(s, 0.1 + HELD_TAG.fadeS + 0.05, { key: "right|blaster" });
    expect(s.k).toBe(0);
  });

  it("shows again when the thing changes hands, and goes as it is put away", () => {
    let s = run(HELD_TAG_START, HELD_TAG.firstS + 1, { key: "right|blaster" });
    s = run(s, 0.5, { key: "left|blaster" });
    expect([s.k, s.key]).toEqual([1, "left|blaster"]);
    s = run(s, HELD_TAG.fadeS + 0.05, { key: "" });
    expect(s.k).toBe(0);
  });

  it("stands over the holding hand's grip, turned to the eye, and says the hand's own buttons", () => {
    const scene = new THREE.Scene();
    const tag = createHeldTag();
    scene.add(tag.group);
    const grip = new THREE.Object3D();
    grip.position.set(0.25, 1.1, -0.3);
    scene.add(grip);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.6, 0);
    scene.add(camera);
    scene.updateMatrixWorld(true);
    for (let i = 0; i < 30; i++) tag.update(1 / 72, { grip, side: "left", does: blaster, touching: false, camera });
    expect(tag.shown).toEqual({ lines: [["Trigger", "Fire"], ["Y", "Reload"]], side: "left", k: 1 });
    expect(tag.group.visible).toBe(true);
    expect(tag.group.position.toArray().map((n) => Math.round(n * 1000) / 1000)).toEqual([0.25, Math.round((1.1 + HELD_TAG.above) * 1000) / 1000, -0.3]);
    // Nothing held: put away.
    for (let i = 0; i < 30; i++) tag.update(1 / 72, { grip: null, side: null, does: null, touching: false, camera });
    expect([tag.group.visible, tag.shown.k]).toEqual([false, 0]);
  });
});

describe("the headset's bar while something is held", () => {
  const key = (id: string, n: string, lead = false) => ({ id, label: id, short: id, key: n, ...(lead ? { lead: true as const } : {}) });
  const view = (hotbar: ReturnType<typeof key>[]) => ({ hotbar, pins: [{ id: "people", label: "People", key: "7" }] }) as unknown as UiView;

  it("leads with Fire and Reload, without the desk's numbers, which would be out of order", () => {
    const v = headsetBar(view([key("travel", "1"), key("leave", "2"), key("mic", "3"), key("item-use", "4", true), key("item-second", "5", true), key("vr", "6")]));
    expect(v.hotbar.map((h) => h.id)).toEqual(["item-use", "item-second", "travel", "leave", "mic", "vr"]);
    expect([...v.hotbar.map((h) => h.key), ...v.pins.map((p) => p.key)].every((k) => k === "")).toBe(true);
  });

  it("is the desk's bar, numbers and all, with nothing held", () => {
    const v = view([key("travel", "1"), key("leave", "2")]);
    expect(headsetBar(v)).toBe(v);
  });

  it("is over the hand as that is drawn, also when the world carries the visitor after it was put there", () => {
    const scene = new THREE.Scene();
    const [rig, grip, eye, tag] = [new THREE.Group(), new THREE.Object3D(), new THREE.PerspectiveCamera(), createHeldTag()];
    grip.position.set(0.25, 1.1, -0.3);
    eye.position.y = 1.6;
    rig.add(grip, eye);
    scene.add(rig, tag.group);
    for (let i = 0; i < 20; i++) tag.update(1 / 72, { grip, side: "right", does: blaster, touching: false, camera: eye });
    rig.position.y += 0.4;
    scene.updateMatrixWorld(true);
    tag.place();
    const at = new THREE.Vector3().setFromMatrixPosition(tag.group.matrixWorld);
    expect(at.distanceTo(new THREE.Vector3(0.25, 1.1 + 0.4 + HELD_TAG.above, -0.3))).toBeLessThan(1e-6);
  });
});
