// A home's lamps in a colour of their own (`room.lamps`), and the small model of a home on its plinth: what they add to
// what is drawn, and that a home with neither is drawn as it always was.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildLayoutEvent, parseLayoutEvent, type LayoutInput } from "@nswp/core";
import { ALLOY_LAMPS, createAlloy, LAMP_REACH } from "../src/alloy.js";
import { createHome, type Home } from "../src/home.js";
import { LAMP_GLOW } from "../src/mesh.js";

/** A canvas that draws nothing: a lamp's glow is a picture. */
const context = (): unknown =>
  new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : String(k).startsWith("create") ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: context }) };

const lamp = (x: number, z: number) => ({ type: "lamp", position: [x, 0, z] as [number, number, number] });
const homeOf = (room: LayoutInput["room"], items: NonNullable<LayoutInput["items"]>): Home => {
  const parsed = parseLayoutEvent(buildLayoutEvent({ d: "home", room: { template: "hall", color: "#060b11", accent: "#3df2a0", ...room }, items, createdAt: 1 }));
  if (!parsed.ok) throw new Error("not a layout");
  return createHome(parsed.value, { environment: false, lights: false });
};
/** The home's one mesh of modelled things. */
const metal = (home: Home) => {
  const found: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  home.group.traverse((o) => {
    const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    if (m.isMesh && m.material.uniforms?.uAccent) found.push(m);
  });
  expect(found).toHaveLength(1);
  return found[0]!;
};
const meshes = (home: Home) => {
  let n = 0;
  home.group.traverse((o) => void ((o as THREE.Mesh).isMesh && n++));
  return n;
};
const triangles = (home: Home) => metal(home).geometry.getAttribute("position").count / 3;

describe("a home's lamps in a colour of their own", () => {
  const two = [lamp(-4.4, -5), lamp(4.4, -5)];

  it("light nothing, by the same program as ever, where the home names no colour for them", () => {
    const m = metal(homeOf({}, two));
    expect(m.material.fragmentShader).toBe(createAlloy("#3df2a0").fragmentShader);
    expect(m.material.fragmentShader).not.toMatch(/uLamp|uWarm/);
    expect(Math.max(...(m.geometry.getAttribute("glow").array as Float32Array))).toBeLessThanOrEqual(1);
  });

  it("light what is near them in it, wherever the page stands the home, and draw nothing more", () => {
    const home = homeOf({ lamps: "#ffa04d" }, two);
    expect(meshes(home)).toBe(meshes(homeOf({}, two)));
    expect(triangles(home)).toBe(triangles(homeOf({}, two)));
    const { uniforms } = metal(home).material;
    expect(`#${(uniforms.uWarm!.value as THREE.Color).getHexString()}`).toBe("#ffa04d");
    home.group.position.set(10, 2, 0);
    home.group.rotation.y = Math.PI / 2;
    home.group.updateMatrixWorld(true);
    home.update(0, 0.016);
    const [first] = uniforms.uLamp!.value as THREE.Vector3[];
    expect(first!.toArray().map((n) => Math.round(n * 1000) / 1000)).toEqual([5, 3.64, 4.4]);
  });

  it("reach no further than a few metres: past it their light is not worked out", () => {
    const lit = metal(homeOf({ lamps: "#ffa04d" }, two)).material.fragmentShader;
    expect(LAMP_REACH).toBe(3);
    expect(lit).toContain("if (d2 < 9.0)");
    // Nothing left of it at the reach, so there is no edge to see.
    const near = Number(/d2 \* d2 \* ([\d.]+)/.exec(lit)![1]);
    expect((1 - 81 * near) ** 2).toBeLessThan(1e-6);
  });

  it("burn in it themselves, every one, though only the first few light the room", () => {
    const home = homeOf({ lamps: "#ffa04d" }, Array.from({ length: 9 }, (_, i) => lamp(i - 4, -3)));
    expect(metal(home).material.uniforms.uLamp!.value).toHaveLength(ALLOY_LAMPS);
    const warm = (metal(home).geometry.getAttribute("glow").array as Float32Array).filter((g) => g > LAMP_GLOW);
    const one = (metal(homeOf({ lamps: "#ffa04d" }, [lamp(0, -3)])).geometry.getAttribute("glow").array as Float32Array).filter((g) => g > LAMP_GLOW);
    expect(one.length).toBeGreaterThan(0);
    expect(warm).toHaveLength(one.length * 9);
  });
});

describe("a small model of a home, on its plinth", () => {
  const items = [{ type: "bench", position: [4, 0, -3] as [number, number, number] }, lamp(-4.4, -5)];
  const plinth = (args?: string[]) => ({ type: "plinth", position: [0, 0, -4.2] as [number, number, number], ...(args ? { args } : {}) });

  it("is one draw more, whatever the home holds, and stands within the plinth's top", () => {
    const [bare, with_] = [homeOf({}, [...items, plinth()]), homeOf({}, [...items, plinth(["home"])])];
    expect(meshes(with_)).toBe(meshes(bare) + 1);
    expect(triangles(with_)).toBeGreaterThan(triangles(bare) * 1.9);
    with_.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(with_.group.getObjectByName("home-model")!);
    expect(box.min.y).toBeGreaterThan(0.95);
    expect(box.max.y).toBeLessThan(2);
    expect(box.max.x - box.min.x).toBeLessThan(0.9);
    expect((box.max.x + box.min.x) / 2).toBeCloseTo(0, 1);
    expect((box.max.z + box.min.z) / 2).toBeCloseTo(-4.2, 1);
  });

  it("is made once, on the first plinth that asks, so a layout full of them stays small", () => {
    const one = triangles(homeOf({}, [plinth(["home"])]));
    const bare = triangles(homeOf({}, [plinth()]));
    const twenty = triangles(homeOf({}, Array.from({ length: 20 }, () => plinth(["home"]))));
    expect(twenty).toBeLessThan((one - bare) * 1 + bare * 40);
    let models = 0;
    homeOf({}, [plinth(["home"]), plinth(["home"])]).group.traverse((o) => void (o.name === "home-model" && models++));
    expect(models).toBe(1);
  });

  it("is left off by anything else a plinth is given", () => {
    expect(meshes(homeOf({}, [plinth(["something"])]))).toBe(meshes(homeOf({}, [plinth()])));
  });
});
