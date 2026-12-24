/**
 * The stars between two worlds (hyperspace.ts; docs/backlog/hyperspace-never-stops.md): every page that draws them draws
 * the same ones at the same moment, and they never stop while a crossing lasts, however long it waits.
 */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HYPERSPACE, hyperspaceClock, hyperspaceTime, linearLight } from "../src/hyperspace.js";
import { MAIN_DOOR_HYPERSPACE } from "../src/gate-size.js";

const held = vi.hoisted(() => ({ front: null as [number, number] | null }));
vi.mock("../src/arrive.js", async (whole) => ({
  ...(await whole<object>()),
  heldFront: () => {
    const was = held.front;
    held.front = null;
    return was;
  },
}));
const { createCrossing } = await import("../src/chamber.js");

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  held.front = null;
});

describe("the stars' clock", () => {
  const DAY = Date.UTC(2026, 11, 24, 12);

  it("agrees between two pages that tell each other nothing, whenever each began", () => {
    let now = DAY;
    const day = () => now;
    const leaving = hyperspaceClock(day);
    for (let i = 0; i < 300; i++) leaving(1 / 72, true), (now += 1000 / 72);
    const arriving = hyperspaceClock(day);
    expect(Math.abs(arriving(0, true) - leaving(1 / 72, true))).toBeLessThan(0.02);
  });

  it("moves on by each frame's own seconds, not by how late in its turn a frame was drawn", () => {
    let now = DAY;
    const clock = hyperspaceClock(() => now);
    let was = clock(0, true);
    for (let i = 1; i < 200; i++) {
      now = DAY + (i * 1000) / 72 + (i % 3) * 4;
      const at = clock(1 / 72, true);
      expect(Math.abs(at - was - HYPERSPACE.pace / 72)).toBeLessThan(0.0006);
      was = at;
    }
  });

  it("is where the day is again after a standstill, and starts again at 0 without a slow way back", () => {
    let now = DAY;
    const clock = hyperspaceClock(() => now);
    clock(0, true);
    now += 700;
    expect(clock(0.1, true)).toBeCloseTo(hyperspaceTime(now), 6);
    now = Math.ceil(DAY / 1000 / (HYPERSPACE.loop / HYPERSPACE.pace)) * (HYPERSPACE.loop / HYPERSPACE.pace) * 1000 - 5;
    clock(0, true);
    now += 14;
    expect(clock(0.014, true)).toBeLessThan(0.01);
  });

  it("stands still at the same place on every page for less motion, and goes on from the day's after it", () => {
    let now = DAY;
    const clock = hyperspaceClock(() => now);
    clock(0, true);
    expect(clock(1, false)).toBe(0);
    now += 5000;
    expect(clock(1, false)).toBe(0);
    expect(clock(0.01, true)).toBeCloseTo(hyperspaceTime(now), 6);
  });

  it("hands on the door's own blue as three.js does", () => {
    expect(HYPERSPACE.blue).toBe(MAIN_DOOR_HYPERSPACE);
    const c = new THREE.Color(HYPERSPACE.blue);
    linearLight(HYPERSPACE.blue).forEach((v, i) => expect(v).toBeCloseTo([c.r, c.g, c.b][i]!, 5));
  });
});

/** A headset's session at 72 frames a second, with what the stars were drawn with in each. */
function headset(o: { motion?: () => boolean; animated?: boolean } = {}) {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 12), toFake: ["Date"] });
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  scene.add(rig);
  const drawn: { time: number; front: number[] }[] = [];
  const renderer = {
    autoClear: true, shadowMap: { enabled: true },
    xr: { isPresenting: true, updateCamera: () => {}, getCamera: () => ({ cameras: [] }), getReferenceSpace: () => null },
    getClearColor: (v: THREE.Color) => v, getClearAlpha: () => 0, getScissorTest: () => false, setClearColor: () => {}, clear: () => {},
    render: (s: THREE.Scene) => {
      if (s.name !== "nswp-wormhole") return;
      const u = ((s.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
      drawn.push({ time: u.uTime!.value as number, front: (u.front!.value as THREE.Vector3).toArray().map((v) => Math.round(v * 1000) / 1000 + 0) });
    },
  } as unknown as THREE.WebGLRenderer;
  const crossing = createCrossing({ scene, camera, accent: "#fff", style: "wormhole", ...o });
  const run = (seconds: number) => {
    drawn.length = 0;
    for (let i = 0; i < seconds * 72; i++) {
      vi.setSystemTime(Date.now() + 14);
      crossing.update(i / 72, 1 / 72);
      crossing.renderFrame(renderer, () => {});
    }
    return drawn;
  };
  return { crossing, run, rig };
}
const steps = (drawn: { time: number }[]) => drawn.slice(1).map((d, i) => d.time - drawn[i]!.time);

describe("a crossing in a headset", () => {
  it("keeps the stars moving at one pace for as long as it waits, going and coming", () => {
    const { crossing, run } = headset();
    void crossing.leave({ title: "next" });
    const all = [...steps(run(8))];
    crossing.arrive({ title: "next", hold: () => true });
    all.push(...steps(run(8)));
    expect(all.length).toBeGreaterThan(1000);
    for (const step of all) {
      expect(step).toBeGreaterThan(0.9 * (HYPERSPACE.pace / 72));
      expect(step).toBeLessThan(1.1 * (HYPERSPACE.pace / 72));
    }
  });

  it("holds them still for the visitor's own setting, for their device's, and for a world that says so", () => {
    for (const how of ["setting", "device", "world"]) {
      vi.unstubAllGlobals();
      if (how === "device") vi.stubGlobal("matchMedia", () => ({ matches: true }));
      const { crossing, run } = headset(how === "setting" ? { motion: () => false } : how === "world" ? { animated: false } : {});
      void crossing.leave({ title: "next" });
      expect(new Set(run(3).map((d) => d.time)), how).toEqual(new Set([0]));
    }
  });

  it("goes on the way the quiet room's stars ran in this session, and turns with the rig alone after that", () => {
    held.front = [1, 0];
    const { crossing, run, rig } = headset();
    crossing.arrive({ title: "here", hold: () => true });
    expect(run(0.5).at(-1)!.front).toEqual([1, 0, 0]);
    expect(held.front).toBeNull();
    // The world stands the visitor at a door of its own, turned a quarter: what they see round them doesn't turn.
    rig.rotation.y = Math.PI / 2;
    expect(run(0.5).at(-1)!.front).toEqual([0, 0, -1]);
  });

  it("leaves a way that is not from this arrival alone", () => {
    held.front = [1, 0];
    const { crossing, run } = headset();
    void crossing.leave({ title: "next" });
    expect(run(0.5).at(-1)!.front).toEqual([0, 0, -1]);
  });
});
