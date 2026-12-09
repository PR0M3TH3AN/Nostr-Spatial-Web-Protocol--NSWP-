// A held thing drawn over the world at a desk and on a phone (held-over.ts; docs/backlog/held-thing-never-clips.md).
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { drawnOver, HELD_OVER, HELD_OVER_LINE, isDrawnOver } from "../src/held-over.js";

/** An item's model as `items.model` gives it: a clone sharing its materials with every other copy. */
const item = () => {
  const shared = new THREE.MeshStandardMaterial({ color: 0x336699, name: "body" });
  const grip = new THREE.MeshStandardMaterial({ color: 0x222222 });
  const source = new THREE.Group();
  source.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.3), shared));
  source.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.03), [shared, grip]));
  source.add(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial()));
  return { shared, grip, held: source.clone(true), shelf: source.clone(true) };
};
const materials = (root: THREE.Object3D) => {
  const all: THREE.Material[] = [];
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (m) all.push(...(Array.isArray(m) ? m : [m]));
  });
  return all;
};
const compiled = (m: THREE.Material) => {
  const shader = { vertexShader: "void main() {\n#include <project_vertex>\n#include <fog_vertex>\n}", fragmentShader: "", uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader.vertexShader;
};

describe("a held thing drawn over the world", () => {
  it("squeezes its depth into the nearest share, in order", () => {
    expect(HELD_OVER.share).toBe(0.01);
    // z from [-w, w] to [-w, -w + 2·share·w]: the far end of its range is still nearer than nearly all the world.
    const w = 2;
    const squeeze = (z: number) => -w + (z + w) * HELD_OVER.share;
    expect([squeeze(-w), squeeze(0), squeeze(w)]).toEqual([-w, -w + w * HELD_OVER.share, -w + 2 * w * HELD_OVER.share]);
    expect(HELD_OVER_LINE).toBe("gl_Position.z = mix(-gl_Position.w, gl_Position.z, 0.0100);");
  });

  it("draws its meshes with copies of their own, after the vertex is placed; every other copy of the item is untouched", () => {
    const k = item();
    drawnOver(k.held, true);
    const now = materials(k.held);
    const meshes = now.filter((m) => !(m as THREE.PointsMaterial).isPointsMaterial);
    expect(meshes.every(isDrawnOver)).toBe(true);
    expect(meshes.includes(k.shared) || meshes.includes(k.grip)).toBe(false);
    // One copy for the material its two meshes share.
    expect(new Set(meshes).size).toBe(2);
    const shader = compiled(meshes[0]!);
    expect(shader).toContain(`#include <project_vertex>\n\t${HELD_OVER_LINE}`);
    expect(shader.indexOf(HELD_OVER_LINE)).toBeLessThan(shader.indexOf("#include <fog_vertex>"));
    expect(meshes[0]!.customProgramCacheKey()).toContain("nswp-held-over");
    // Points are left as they are; the shelf's copy keeps the shared materials.
    expect(now.some((m) => (m as THREE.PointsMaterial).isPointsMaterial && !isDrawnOver(m))).toBe(true);
    expect(materials(k.shelf).every((m) => !isDrawnOver(m))).toBe(true);
    expect(materials(k.shelf)).toContain(k.shared);
  });

  it("asked again each frame, makes nothing new", () => {
    const k = item();
    drawnOver(k.held, true);
    const first = materials(k.held);
    const arrays = k.held.children.map((c) => (c as THREE.Mesh).material);
    drawnOver(k.held, true);
    expect(materials(k.held)).toEqual(first);
    expect(k.held.children.map((c) => (c as THREE.Mesh).material)).toEqual(arrays);
    expect(k.held.children[1]!.userData).toEqual({});
  });

  it("in a headset, true to depth again: the very materials it had", () => {
    const k = item();
    const before = materials(k.held);
    drawnOver(k.held, true);
    drawnOver(k.held, false);
    expect(materials(k.held)).toEqual(before);
    expect(materials(k.held).some(isDrawnOver)).toBe(false);
  });

  it("keeps a tint changed while it was held", () => {
    const k = item();
    k.shared.userData = { nswpTint: "body" };
    drawnOver(k.held, true);
    const copy = materials(k.held)[0] as THREE.MeshStandardMaterial;
    copy.color.set(0xff0000);
    drawnOver(k.held, false);
    expect(k.shared.color.getHex()).toBe(0xff0000);
  });

  it("keeps the material's own compile step, and leaves a raw shader as it is", () => {
    const own = new THREE.MeshStandardMaterial();
    own.onBeforeCompile = (s) => void (s.vertexShader = `// mine\n${s.vertexShader}`);
    const raw = new THREE.RawShaderMaterial();
    const root = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), own), new THREE.Mesh(new THREE.BoxGeometry(), raw));
    drawnOver(root, true);
    const [a, b] = materials(root);
    expect(compiled(a!)).toMatch(/^\/\/ mine\n[\s\S]*mix\(-gl_Position\.w/);
    expect(b).toBe(raw);
  });
});
