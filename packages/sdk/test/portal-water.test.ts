/**
 * A portal window's surface (three.ts, `createPortalWindow`, `ripplePortal`): glass by default (since 2026-12-16), water asked for, a
 * flat picture as well as a panorama, still under reduced motion, and a ripple from the point nearest where it was
 * asked for. What is checked is what the one material is handed; the trial `portal-water.mjs` looks at it drawn.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPortalWindow, PORTAL_WATER, ripplePortal } from "../src/three.js";

const plane = () => new THREE.PlaneGeometry(2, 3);
const pano = () => new THREE.Texture();
const uniforms = (m: THREE.Mesh) => (m.material as THREE.ShaderMaterial).uniforms;
const drawn = (m: THREE.Mesh) => (m.onBeforeRender as unknown as () => void)();

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => vi.unstubAllGlobals());

describe("a portal window's surface", () => {
  it("is clear glass unless asked for water (docs/backlog/doors-clear-again.md), and a panorama unless asked for a flat picture", () => {
    const plain = createPortalWindow(plane(), pano());
    expect([uniforms(plain).water!.value, uniforms(plain).flatPicture!.value]).toEqual([0, 0]);
    const glass = createPortalWindow(plane(), pano(), { surface: "glass", picture: "flat" });
    expect([uniforms(glass).water!.value, uniforms(glass).flatPicture!.value]).toEqual([0, 1]);
    const water = createPortalWindow(plane(), pano(), { surface: "water" });
    expect(uniforms(water).water!.value).toBe(1);
    expect(uniforms(plain).aspect!.value).toBeCloseTo(2 / 3);
  });

  it("keeps its own time as it is drawn, and is still where motion is off", () => {
    let motion = true;
    const w = createPortalWindow(plane(), pano(), { motion: () => motion });
    const at = performance.now();
    vi.spyOn(performance, "now").mockReturnValue(at + 1500);
    drawn(w);
    expect(uniforms(w).time!.value).toBeGreaterThan(1.4);
    expect(uniforms(w).still!.value).toBe(0);
    motion = false;
    drawn(w);
    expect(uniforms(w).still!.value).toBe(1);
  });

  it("follows the browser's reduced-motion preference where it is told nothing", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const w = createPortalWindow(plane(), pano());
    drawn(w);
    expect(uniforms(w).still!.value).toBe(1);
  });

  it("ripples from the point on it nearest where it was asked, at that moment, and holds the latest eight", () => {
    const w = createPortalWindow(plane(), pano(), { surface: "water" });
    w.position.set(10, 0, 0);
    w.updateMatrixWorld(true);
    ripplePortal(w, new THREE.Vector3(10.5, 0.75, 3));
    const slots = uniforms(w).ripples!.value as THREE.Vector4[];
    expect(slots).toHaveLength(PORTAL_WATER.ripples);
    expect(slots[0]!.x).toBeCloseTo(0.75);
    expect(slots[0]!.y).toBeCloseTo(0.75);
    expect(slots[0]!.w).toBe(1);
    // Off its edge: taken to the nearest point on it.
    ripplePortal(w, new THREE.Vector3(-50, 9, 0), 2);
    expect([slots[1]!.x, slots[1]!.y, slots[1]!.w]).toEqual([0, 1, 2]);
    for (let i = 0; i < PORTAL_WATER.ripples; i++) ripplePortal(w, new THREE.Vector3(10, 0, 0));
    expect(slots[0]!.x).toBeCloseTo(0.5);
  });

  it("does nothing to glass, or to a mesh that isn't a window", () => {
    const glass = createPortalWindow(plane(), pano(), { surface: "glass" });
    ripplePortal(glass, new THREE.Vector3());
    expect((uniforms(glass).ripples!.value as THREE.Vector4[]).every((r) => r.w === 0)).toBe(true);
    expect(() => ripplePortal(new THREE.Mesh(), new THREE.Vector3())).not.toThrow();
  });
});
