// Nothing worked out for what draws nothing (hidden-skip.ts): three's choosing of what to draw passes over an object
// while its material is hidden, the kit's never-drawn objects are passed over, and what is chosen to draw is the same.
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { skipsWhileHidden, skipWhileHidden } from "../src/hidden-skip.js";

const pen = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : key === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
beforeEach(() => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
  (globalThis as { Path2D?: unknown }).Path2D ??= class {};
});
afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
  vi.restoreAllMocks();
});

/** A camera at the eye looking along -z, and its view. */
const view = () => {
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return { camera, frustum };
};

/**
 * Three r187's choosing of what to draw (`projectObject` in WebGLRenderer.js), cut to what decides it: hidden objects
 * and their children left out, each mesh, sprite, line or points tested against the view where it is culled, its
 * buffers then got ready (counted here) and it kept only if its material is drawn.
 */
function choose(scene: THREE.Object3D, frustum: THREE.Frustum) {
  const drawn: THREE.Object3D[] = [];
  let workedOut = 0;
  const visit = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) {
      if (!o.frustumCulled || (o as unknown as { intersectsFrustum(f: THREE.Frustum): boolean }).intersectsFrustum(frustum)) {
        workedOut++;
        if ((m.material as THREE.Material).visible) drawn.push(o);
      }
    }
    for (const c of o.children) visit(c);
  };
  scene.updateMatrixWorld(true);
  visit(scene);
  return { drawn, workedOut };
}

describe("skipWhileHidden", () => {
  it("answers 'not in view' while its material is hidden, without testing the view; as three does once shown", () => {
    const { frustum } = view();
    const material = new THREE.MeshBasicMaterial({ visible: false });
    const mesh = skipWhileHidden(new THREE.Mesh(new THREE.BoxGeometry(), material));
    mesh.position.set(0, 1.6, -5);
    mesh.updateMatrixWorld();
    const tested = vi.spyOn(frustum, "intersectsObject");
    expect(mesh.intersectsFrustum(frustum)).toBe(false);
    expect(tested).not.toHaveBeenCalled();
    material.visible = true;
    expect(mesh.intersectsFrustum(frustum)).toBe(true);
    // Behind the eye: out of view, as three would say.
    mesh.position.set(0, 1.6, 5);
    mesh.updateMatrixWorld();
    expect(mesh.intersectsFrustum(frustum)).toBe(false);
    expect(skipsWhileHidden(mesh)).toBe(true);
  });

  it("does the same for a sprite and a line", () => {
    const { frustum } = view();
    const sprite = skipWhileHidden(new THREE.Sprite(new THREE.SpriteMaterial({ visible: false })));
    const line = skipWhileHidden(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.6, -3), new THREE.Vector3(1, 1.6, -3)]), new THREE.LineBasicMaterial({ visible: false })));
    sprite.position.set(0, 1.6, -3);
    for (const o of [sprite, line]) o.updateMatrixWorld();
    expect(sprite.intersectsFrustum(frustum)).toBe(false);
    expect(line.intersectsFrustum(frustum)).toBe(false);
    sprite.material.visible = true;
    line.material.visible = true;
    expect(sprite.intersectsFrustum(frustum)).toBe(true);
    expect(line.intersectsFrustum(frustum)).toBe(true);
  });

  it("leaves a skinned mesh as it is, and asks three as before for one of several materials", () => {
    const { frustum } = view();
    const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ visible: false }));
    skipWhileHidden(skinned);
    expect(skipsWhileHidden(skinned)).toBe(false);
    const several = skipWhileHidden(new THREE.Mesh(new THREE.BoxGeometry(), [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshBasicMaterial()]));
    several.position.set(0, 1.6, -5);
    several.updateMatrixWorld();
    expect(several.intersectsFrustum(frustum)).toBe(true);
  });

  it("is never asked by a ray: a hidden ray target is still found", () => {
    const target = skipWhileHidden(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ visible: false })));
    target.position.set(0, 1.6, -3);
    target.updateMatrixWorld();
    // Off the seam between its two triangles, so it is met once.
    const ray = new THREE.Raycaster(new THREE.Vector3(0.2, 1.7, 0), new THREE.Vector3(0, 0, -1));
    expect(ray.intersectObject(target).length).toBe(1);
  });
});

describe("the kit's never-drawn objects", () => {
  it("are passed over, and the doors' scene chooses the same to draw with far less worked out", async () => {
    const { worldOffers } = await import("@nswp/core");
    const { createPortalGate } = await import("../src/home.js");
    const { createPortalWindow } = await import("../src/three.js");
    const scene = new THREE.Scene();
    const gates = [0, 1, 2].map((i) => {
      const g = createPortalGate({ url: `https://${i}.example/` }, { color: 0x3366ff, frame: i === 1 ? "wire" : undefined });
      g.group.position.set(i * 3 - 3, 0, -6);
      scene.add(g.group);
      g.setOffers(worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" }));
      return g;
    });
    await Promise.resolve();
    const window = createPortalWindow(new THREE.PlaneGeometry(1.4, 2.4), null, {});
    window.position.set(4, 1.2, -5);
    scene.add(window);
    const solid = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    solid.position.set(0, 0.5, -3);
    scene.add(solid);
    // Each door's opening, light and frame, its tiles and their column; the window.
    const marked: THREE.Object3D[] = [];
    scene.traverse((o) => skipsWhileHidden(o) && marked.push(o));
    const g = gates[0]!;
    expect(marked).toContain(g.target);
    expect(marked).toContain(g.group.getObjectByName("gate-glow"));
    expect(marked).toContain(g.offers.group.getObjectByName("offer-tiles"));
    for (const t of g.offers.targets) expect(marked).toContain(t);
    expect(marked).toContain(window);
    // The same chosen to draw as by three's own question, and far less worked out to get there.
    const { frustum } = view();
    const own = new Map(marked.map((o) => [o, (o as unknown as { intersectsFrustum: unknown }).intersectsFrustum]));
    const skipped = choose(scene, frustum);
    for (const o of marked) delete (o as unknown as { intersectsFrustum?: unknown }).intersectsFrustum;
    const before = choose(scene, frustum);
    for (const [o, f] of own) (o as unknown as { intersectsFrustum: unknown }).intersectsFrustum = f;
    expect(skipped.drawn).toEqual(before.drawn);
    expect(skipped.drawn).toContain(solid);
    expect(skipped.drawn).toContain(window);
    expect(before.workedOut - skipped.workedOut).toBeGreaterThanOrEqual(3 * (3 + g.offers.targets.length));
    // The window hidden for a drawing (as its shared draw hides it): passed over then, drawn again after.
    (window.material as THREE.Material).visible = false;
    expect(choose(scene, frustum).drawn).not.toContain(window);
    (window.material as THREE.Material).visible = true;
    expect(choose(scene, frustum).drawn).toContain(window);
    for (const gate of gates) gate.dispose();
  });

  it("passes over a label while the atlas draws it, and asks three as before for one too big for a page", async () => {
    const { LabelAtlas, makeLabel } = await import("../src/label-atlas.js");
    const atlas = new LabelAtlas(1024);
    const maker = (w: number) => ({
      paint(canvas: HTMLCanvasElement) {
        canvas.width = w;
        canvas.height = 50;
      },
      shape(sprite: THREE.Sprite) {
        sprite.scale.set(1, 0.25, 1);
      },
    });
    const { frustum } = view();
    const onPage = makeLabel("x", maker(200), {}, {}, atlas);
    const tooBig = makeLabel("x", maker(4000), {}, {}, atlas);
    for (const l of [onPage, tooBig]) {
      l.position.set(0, 1.6, -3);
      l.updateMatrixWorld();
    }
    expect(onPage.intersectsFrustum(frustum)).toBe(false);
    expect(tooBig.intersectsFrustum(frustum)).toBe(true);
  });
});
