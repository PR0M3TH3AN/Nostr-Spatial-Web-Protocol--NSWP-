/**
 * Every portal window of water in a scene drawn together (window-batch.ts): which windows join the shared draw,
 * what each instance is handed, their soft pictures as layers of one array, and each window's own material put out of
 * the drawing for that drawing only. The draw-budget trial counts it drawn, and BitPortal's Cyberspace was looked at.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyInFrame } from "../src/card-copy.js";
import { createPortalWindow, ripplePortal, setPortalPicture } from "../src/three.js";
import { batchPortalWindows, windowBatchesOf, WINDOW_SOFT_LAYER } from "../src/window-batch.js";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  batchPortalWindows();
});
afterEach(() => vi.unstubAllGlobals());

const mask = new THREE.Texture();
/** A renderer as the batch and the hold use one: every program made already, copies written down. */
const rig = () => {
  const copies: { from: THREE.Texture; layer: number }[] = [];
  // What is being drawn to, and whether it is bound: three's copy leaves it unbound (WebGLRenderer.copyTextureToTexture).
  const target = { now: null as THREE.WebGLRenderTarget | null, bound: true };
  const renderer = {
    getRenderTarget: () => target.now,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (t: THREE.WebGLRenderTarget | null) => void ((target.now = t), (target.bound = true)),
    extensions: { has: () => false },
    properties: { get: () => ({}) },
    initTexture: () => {},
    copyTextureToTexture: (from: THREE.Texture, _to: THREE.Texture, _r: unknown, at: THREE.Vector3) => {
      target.bound = false;
      copies.push({ from, layer: at.z });
    },
  } as unknown as THREE.WebGLRenderer;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const make = (x: number, o: { soft?: THREE.Texture; surface?: "glass" | "water" } = {}) => {
    const w = createPortalWindow(new THREE.PlaneGeometry(1.4, 2.4), null, { mask, ...(o.surface ? { surface: o.surface } : {}) });
    w.position.set(x, 1.2, 0);
    scene.add(w);
    if (o.soft) setPortalPicture(w, o.soft, { fade: 0, layer: "soft" });
    return w;
  };
  /** As three draws the scene: its frame work, each window three draws drawing itself, then the frame's end. */
  const draw = () => {
    scene.updateMatrixWorld(true);
    scene.onBeforeRender(renderer, scene, camera, null as unknown as THREE.WebGLRenderTarget);
    const own: THREE.Mesh[] = [];
    scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.Material).visible && (m.material as THREE.ShaderMaterial).uniforms?.water) own.push(m);
    });
    for (const m of own) m.onBeforeRender(renderer, scene, camera, m.geometry, m.material as THREE.Material, null);
    scene.onAfterRender(renderer, scene, camera, null as unknown as THREE.WebGLRenderTarget);
    return own;
  };
  return { renderer, scene, copies, make, draw, target };
};
const soft = (width: number = WINDOW_SOFT_LAYER.width, height: number = WINDOW_SOFT_LAYER.height) => {
  const t = new THREE.Texture({ width, height } as unknown as HTMLImageElement);
  return t;
};
const state = (mesh: THREE.InstancedMesh, i: number) => Array.from((mesh.geometry.getAttribute("aState").array as Float32Array).slice(i * 4, i * 4 + 4));

/** How many times each of a shared draw's buffers was marked to be sent: its matrices, then each instanced attribute. */
const sends = (mesh: THREE.InstancedMesh) => ({
  matrices: mesh.instanceMatrix.version,
  ...Object.fromEntries(Object.entries(mesh.geometry.attributes).filter(([, a]) => (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute).map(([k, a]) => [k, (a as THREE.BufferAttribute).version])),
});
describe("every portal window in a scene, one draw", () => {
  it("draws glass windows (the default since 2026-12-16) and water ones in the same one draw, each its own surface", () => {
    const { scene, make, draw } = rig();
    make(0);
    make(3, { surface: "water" });
    draw();
    draw();
    expect(draw()).toHaveLength(0);
    const shared = windowBatchesOf(scene);
    expect(shared).toHaveLength(1);
    expect(shared[0]!.count).toBe(2);
    const look = shared[0]!.geometry.getAttribute("aLook").array as Float32Array;
    expect([look[3], look[7]]).toEqual([0, 1]);
  });

  it("draws each window that has drawn itself once with every other, and puts its own back after each drawing", () => {
    const { scene, make, draw } = rig();
    const a = make(0);
    const b = make(3);
    // Drawn on their own the first time (their scene found), and while the shared draw's program is made.
    expect(draw()).toHaveLength(2);
    expect(draw()).toHaveLength(2);
    expect(draw()).toHaveLength(0);
    const [batch] = windowBatchesOf(scene);
    expect(batch!.count).toBe(2);
    expect(batch!.visible).toBe(true);
    expect((batch!.material as THREE.ShaderMaterial).uniforms.mask!.value).toBe(mask);
    // Where each window stands, at its size: the second 3 m along.
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    batch!.getMatrixAt(1, m);
    m.decompose(p, new THREE.Quaternion(), s);
    expect(p.x).toBeCloseTo(3);
    expect([s.x, s.y]).toEqual([expect.closeTo(1.4), expect.closeTo(2.4)]);
    // Its own material is out of the drawing only while it is drawn.
    for (const w of [a, b]) expect((w.material as THREE.Material).visible).toBe(true);
    // Hidden: drawn by nothing.
    b.visible = false;
    draw();
    expect(windowBatchesOf(scene)[0]!.count).toBe(1);
  });

  it("sends its buffers again only when something in them changed, and is culled round where the windows are", () => {
    const { scene, make, draw } = rig();
    const a = make(0.1);
    make(3.3);
    a.rotation.y = 0.7;
    draw();
    draw();
    draw();
    const [batch] = windowBatchesOf(scene);
    expect(batch!.count).toBe(2);
    const first = sends(batch!);
    draw();
    draw();
    // Each window's clock (aState) moves every frame; nothing else in them did.
    const { aState: _clock, ...rest } = sends(batch!);
    const { aState: _was, ...was } = first;
    expect(rest).toEqual(was);
    // A window moved: its matrices sent, its look not; culled round its new place.
    a.position.x = -7;
    draw();
    expect(sends(batch!).matrices).toBe(first.matrices + 1);
    expect(sends(batch!).aLook).toBe(first.aLook);
    expect(batch!.boundingSphere!.containsPoint(new THREE.Vector3(-7, 1.2, 0))).toBe(true);
  });

  it("leaves a window to draw itself while it shows its full picture, a ripple spreads on it, or its owner hides it", () => {
    const { scene, make, draw } = rig();
    const full = make(0);
    const rippled = make(2, { surface: "water" });
    const hidden = make(4);
    make(6);
    draw();
    draw();
    draw();
    expect(windowBatchesOf(scene)[0]!.count).toBe(4);
    setPortalPicture(full, new THREE.Texture(), { fade: 0 });
    ripplePortal(rippled, new THREE.Vector3(2, 1.2, 0));
    (hidden.material as THREE.Material).visible = false;
    const own = draw();
    expect(own).toEqual(expect.arrayContaining([full, rippled]));
    expect(own).toHaveLength(2);
    expect(windowBatchesOf(scene)[0]!.count).toBe(1);
    // The owner's word kept.
    expect((hidden.material as THREE.Material).visible).toBe(false);
    // Its full picture taken away at once: back in the shared draw.
    setPortalPicture(full, null, { fade: 0 });
    draw();
    expect(windowBatchesOf(scene)[0]!.count).toBe(2);
  });

  it("reads each soft picture from a layer of one array, copied once, shared by every window showing it", () => {
    const { scene, copies, make, draw } = rig();
    const one = soft();
    const two = soft();
    make(0, { soft: one });
    make(2, { soft: one });
    make(4, { soft: two });
    // A soft picture of another size: that window draws itself.
    const odd = make(6, { soft: soft(512, 256) });
    draw();
    draw();
    const own = draw();
    expect(own).toEqual([odd]);
    const batch = windowBatchesOf(scene)[0]!;
    expect(batch.count).toBe(3);
    const layers = [0, 1, 2].map((i) => state(batch, i)[2]);
    expect(layers[0]).toBe(layers[1]);
    expect(layers[2]).not.toBe(layers[0]);
    for (let i = 0; i < 3; i++) expect(state(batch, i)[3]).toBe(1);
    expect(copies.map((c) => c.from)).toEqual([one, two]);
    draw();
    expect(copies).toHaveLength(2);
  });

  it("draws to the headset's picture still, in the drawing that copies a door's soft picture", () => {
    const { make, draw, copies, target, scene } = rig();
    const headset = new THREE.WebGLRenderTarget(4, 4);
    target.now = headset;
    make(0);
    for (let i = 0; i < 3; i++) draw();
    const seen: { copied: number; bound: boolean; to: unknown }[] = [];
    const shared = windowBatchesOf(scene)[0]!;
    expect(shared.count).toBe(1);
    // Two more doors, their pictures come one after the other: a copy each, and never a drawing with nothing bound.
    for (const x of [3, 6]) {
      make(x, { soft: soft() });
      for (let i = 0; i < 2; i++) {
        const before = copies.length;
        draw();
        seen.push({ copied: copies.length - before, bound: target.bound, to: target.now });
      }
    }
    expect(seen.map((s) => s.copied)).toEqual([0, 1, 0, 1]);
    expect(seen.every((s) => s.bound && s.to === headset)).toBe(true);
  });

  it("forgets a window given back", () => {
    const { scene, make, draw } = rig();
    const a = make(0);
    make(2);
    draw();
    draw();
    draw();
    a.removeFromParent();
    (a.material as THREE.Material).dispose();
    draw();
    expect(windowBatchesOf(scene)[0]!.count).toBe(1);
  });
});

describe("a picture copied on the card inside a frame", () => {
  it("is copied through copyInFrame everywhere in the kit, which binds again what was being drawn to", () => {
    const src = fileURLToPath(new URL("../src/", import.meta.url));
    const own = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts") && /\.copyTextureToTexture\(/.test(readFileSync(join(src, f), "utf8")));
    expect(own).toEqual(["card-copy.ts"]);
    const did: string[] = [];
    const target = {} as THREE.WebGLRenderTarget;
    const r = {
      copyTextureToTexture: () => void did.push("copy"),
      getRenderTarget: () => target,
      getActiveCubeFace: () => 3,
      getActiveMipmapLevel: () => 1,
      setRenderTarget: (...a: unknown[]) => void did.push(a[0] === target && a[1] === 3 && a[2] === 1 ? "bound" : "wrong"),
    } as unknown as THREE.WebGLRenderer;
    const t = new THREE.Texture();
    copyInFrame(r, () => {});
    expect(did).toEqual([]);
    copyInFrame(r, (copy) => (copy(t, t, new THREE.Vector2()), copy(t, t, new THREE.Vector2())));
    expect(did).toEqual(["copy", "copy", "bound"]);
    expect(() => copyInFrame(r, (copy) => { copy(t, t, new THREE.Vector2()); throw new Error("lost"); })).toThrow("lost");
    expect(did.at(-1)).toBe("bound");
  });
});

describe("a doorway far from the middle of its world", () => {
  /** What a card does with `A * B` in 32-bit floats. */
  const f = Math.fround;
  const times = (a: number[], b: number[], wide: number) =>
    Array.from({ length: 4 * wide }, (_, i) => {
      const [c, r] = [Math.floor(i / 4), i % 4];
      let sum = f(a[r]! * b[c * 4]!);
      for (let k = 1; k < 4; k++) sum = f(sum + f(a[k * 4 + r]! * b[c * 4 + k]!));
      return sum;
    });
  const floats = (m: THREE.Matrix4) => m.elements.map(f);
  /** In how many of 60 frames of a moving head the veil, 4 mm behind the picture, comes out nearer in 24 bits. */
  const veilWins = (out: number, [aside, ahead]: readonly [number, number], exact: boolean) => {
    const camera = new THREE.PerspectiveCamera(62, 4 / 3, 0.05, 700);
    let n = 0;
    for (let i = 0; i < 60; i++) {
      camera.position.set(0.08 * Math.sin(i * 0.7), 1.6 + 0.03 * Math.sin(i * 1.1), out);
      camera.rotation.set(0, 0.06 * Math.sin(i * 0.4), 0);
      camera.updateMatrixWorld(true);
      const [p, v] = [floats(camera.projectionMatrix), floats(camera.matrixWorldInverse)];
      const point = [f(0.2), f(1.3), 0, 1];
      const [veil, picture] = [0, 0.004].map((z) => {
        const place = floats(new THREE.Matrix4().makeTranslation(aside, 0, out - ahead + z));
        // As it was: the veil's shader multiplied all its matrices first, the picture's all but the place.
        const c = exact ? times(p, times(v, times(place, point, 1), 1), 1) : z ? times(times(p, v, 4), times(place, point, 1), 1) : times(times(times(p, v, 4), place, 4), point, 1);
        return Math.round((c[2]! / c[3]! + 1) * 0.5 * (2 ** 24 - 1));
      });
      if (veil! <= picture!) n++;
    }
    return n;
  };
  it("has its picture before its veil in every frame, which needs each point brought before the eye before it is projected", () => {
    // Where the doors of trials/door-pictures.mjs stand.
    const doors = [[-1.28, 4], [0, 10], [6.4, 20]] as const;
    for (const door of doors) expect(veilWins(600, door, true)).toBe(0);
    // Why the order matters: the matrices multiplied first lose it, and only far out.
    expect(veilWins(600, doors[2], false)).toBeGreaterThan(3);
    expect(veilWins(0, doors[2], false)).toBe(0);
  });
  it("so no shader of the kit multiplies the projection with the view, or with an instance's place, first", () => {
    const src = fileURLToPath(new URL("../src/", import.meta.url));
    const files = (readdirSync(src, { recursive: true }) as string[]).filter((n) => n.endsWith(".ts"));
    const all = files.map((n) => [n, readFileSync(join(src, n), "utf8").replace(/^\s*(\*|\/\/).*$/gm, "")] as const);
    expect(all.filter(([, t]) => /projectionMatrix \* (viewMatrix \*|modelViewMatrix \* instanceMatrix)/.test(t)).map(([n]) => n)).toEqual([]);
    expect(all.filter(([, t]) => /projectionMatrix \* \((viewMatrix|modelViewMatrix) \*/.test(t)).length).toBeGreaterThan(5);
  });
});
