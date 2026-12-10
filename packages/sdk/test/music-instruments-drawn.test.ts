import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { bowModel, heldModel, instrumentModel, INSTRUMENTS, isStandInMaterial, onePerMaterial } from "../src/music.js";

/**
 * The stand-ins drawn in as few calls as can be (the Cathedral's band was a hundred and more: the orchestrator,
 * 2026-12-10): each instrument, bow and console one mesh in one shared material, its pieces where they were.
 */
const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((m) => (m as THREE.Mesh).isMesh && out.push(m as THREE.Mesh));
  return out;
};

describe("onePerMaterial", () => {
  it("puts each material's pieces into one mesh, each where it was, and keeps every attribute they share", () => {
    const a = new THREE.MeshStandardMaterial();
    const b = new THREE.MeshStandardMaterial();
    const g = new THREE.Group();
    const inner = new THREE.Group();
    inner.position.set(1, 2, 3);
    inner.rotation.y = 0.7;
    g.add(inner);
    const pieces = [new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), a), new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1, 8), a), new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), b), new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), b)];
    pieces[1]!.position.set(0, 1, 0);
    pieces[2]!.position.set(-2, 0, 0);
    pieces[3]!.scale.set(2, 2, 2);
    pieces[0]!.name = "first";
    // A plain non-indexed piece with an attribute of its own, as the kit's MeshBuilder makes.
    const plain = new THREE.BufferGeometry();
    plain.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    plain.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    plain.setAttribute("tone", new THREE.Float32BufferAttribute([1, 2, 3, 4, 5, 6, 7, 8, 9], 3));
    const c = new THREE.MeshStandardMaterial();
    const t1 = new THREE.Mesh(plain, c);
    const t2 = new THREE.Mesh(plain.clone(), c);
    t2.position.x = 5;
    inner.add(pieces[0]!, pieces[1]!, t1, t2);
    g.add(pieces[2]!, pieces[3]!);
    const before = box(g);
    const vertices = [...pieces, t1, t2].reduce((n, m) => n + m.geometry.attributes.position!.count, 0);
    onePerMaterial(g);
    const after = meshes(g);
    expect(after.length).toBe(3);
    expect(new Set(after.map((m) => m.material))).toEqual(new Set([a, b, c]));
    expect(box(g).min.distanceTo(before.min)).toBeLessThan(1e-6);
    expect(box(g).max.distanceTo(before.max)).toBeLessThan(1e-6);
    expect(after.reduce((n, m) => n + m.geometry.attributes.position!.count, 0)).toBe(vertices);
    const of = (m: THREE.Material) => after.find((x) => x.material === m)!;
    expect(of(a).userData.names).toEqual(["first"]);
    const tone = of(c).geometry.attributes.tone!;
    expect([tone.getX(0), tone.getZ(5)]).toEqual([1, 9]);
    expect(of(c).geometry.index!.count).toBe(6);
    // The emptied group is gone.
    expect(g.children.length).toBe(3);
  });
});

describe("the stand-ins", () => {
  it("every instrument, bow and console is one mesh in the stand-ins' one material, no smaller or larger than before", () => {
    for (const [id, d] of Object.entries(INSTRUMENTS)) {
      for (const model of [instrumentModel(d), heldModel(d), bowModel(d)]) {
        if (!model) continue;
        const list = meshes(model);
        expect(list.length, id).toBe(1);
        expect(isStandInMaterial(list[0]!.material as THREE.Material), id).toBe(true);
      }
    }
    // The organ console: its body, keys and eleven pipes, the tallest in the middle (1.2 m + 5 × 0.18, from 1.2 m up).
    const organ = box(instrumentModel(INSTRUMENTS["church-organ"]!));
    expect(organ.max.y).toBeCloseTo(INSTRUMENTS["church-organ"]!.keyboard!.y + 0.25 + 1.2 + 5 * 0.18, 3);
    expect(heldModel(INSTRUMENTS.violin!)!.name).toBe("held-violin");
  });

  it("each piece keeps its own paint: its colour, roughness and metalness, from the palette", () => {
    const m = meshes(heldModel(INSTRUMENTS.cello!)!)[0]!;
    const material = m.material as THREE.MeshStandardMaterial;
    const palette = material.map!.image.data as Uint8Array;
    const surface = material.roughnessMap!.image.data as Uint8Array;
    const us = new Set<number>();
    const uv = m.geometry.attributes.uv!;
    for (let i = 0; i < uv.count; i++) us.add(uv.getX(i));
    // Wood, fingerboard and tailpiece, spike, bridge, strings: five paints.
    expect(us.size).toBe(5);
    const texel = (u: number) => Math.floor(u * material.map!.image.width) * 4;
    const metals = [...us].map((u) => surface[texel(u) + 2]!);
    expect(Math.max(...metals)).toBe(Math.round(0.8 * 255));
    const colours = [...us].map((u) => (palette[texel(u)]! << 16) | (palette[texel(u) + 1]! << 8) | palette[texel(u) + 2]!);
    expect(colours).toContain(0x8a4b1e);
    expect(material.roughness).toBe(1);
    expect(material.metalness).toBe(1);
  });
});
