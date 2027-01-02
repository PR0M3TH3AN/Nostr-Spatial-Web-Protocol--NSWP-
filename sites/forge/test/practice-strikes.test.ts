import * as T from "three";
import { expect, it, vi } from "vitest";
import { practiceStrikes } from "../src/practice-strikes.js";
import type { Forge } from "../src/forge.js";

function range() {
  const scene = new T.Scene(), group = new T.Group();
  scene.add(group);
  group.position.set(2, -5, 0);
  const wall = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 2);
  wall.setMatrixAt(0, new T.Matrix4().makeTranslation(8, 7, -3));
  wall.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 7, -3));
  group.add(wall);
  scene.updateMatrixWorld();
  const ray = new T.Raycaster(new T.Vector3(2.1, 2, 0), new T.Vector3(0, 0, -1));
  const fx = {
    display: { particles: true }, hit: vi.fn(),
    fixtures: new Map<number,T.Object3D>(), list: [{ kind: "Glass" }, { kind: "Gate" }],
  };
  const impact = vi.fn(), obstructed = vi.fn(() => false);
  const f = { group, impact, fx, localEye: new T.Vector3(.1, 7, 0), blockout: { captureObjects: () => [wall], obstructed } };
  const strikes = practiceStrikes(f as unknown as Forge, scene);
  return { group, scene, ray, fx, impact, obstructed, strikes, wall };
}

it("cuts one parallax hole into the actual instance and moves it with the wall, with one dust burst", () => {
  const { scene, strikes, ray, wall, fx, impact } = range();
  expect(strikes.hit(ray)).toBe("Concrete");
  expect(strikes.info).toMatchObject({ marks: 1, bits: 11, last: "concrete" });
  for (let i = 0; i < 8; i++) strikes.update(.016);
  expect(strikes.info?.holes?.holes).toBe(1);
  expect(strikes.info?.holes?.triangles).toBeGreaterThan(0);
  const holes = scene.getObjectByName("nswp-bullet-holes") as T.Mesh;
  const anchor = holes.geometry.getAttribute("holeAt");
  const position = holes.geometry.getAttribute("position");
  expect(position.getX(0) - anchor.getX(0)).toBeCloseTo(2.1);
  expect(position.getZ(0) - anchor.getZ(0)).toBeCloseTo(-2.5);
  wall.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 7, -4));
  strikes.update(.016);
  expect(position.getZ(0) - anchor.getZ(0)).toBeCloseTo(-3.5);
  expect(impact).toHaveBeenCalledOnce();
  expect(fx.hit).not.toHaveBeenCalled();
  strikes.dispose();
  expect(scene.children).toHaveLength(1);
});

it("uses the Studio finish for sparks and splinters, honours particle opt-out and never stamps a flat sticker", () => {
  const { group, scene, strikes, ray, fx } = range();
  const prop = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ name: "Painted steel" }));
  prop.position.set(0, 7, -1.5);
  prop.name = "forge-object-test";
  group.add(prop);
  scene.updateMatrixWorld();
  expect(strikes.hit(ray)).toBe("Prop");
  strikes.update(.016);
  expect(strikes.info).toMatchObject({ marks: 1, bits: 10, last: "metal" });
  const air = scene.children.find(o => o instanceof T.Mesh && o.geometry.hasAttribute("bitColor")) as T.Mesh;
  expect(air.geometry.getAttribute("bitColor").getW(0)).toBe(1);
  fx.display.particles = false;
  prop.material.name = "Oak";
  strikes.hit(ray);
  strikes.update(1);
  expect(strikes.info).toMatchObject({ marks: 2, bits: 10, last: "wood" });
  expect(air.visible).toBe(false);
  expect(fx.hit).not.toHaveBeenCalled();
  strikes.dispose();
});

it("leaves glass fracture to Forge and respects obstruction before any impact", () => {
  const { group, scene, strikes, ray, fx, obstructed, impact } = range();
  const pane = new T.Mesh(new T.PlaneGeometry());
  pane.position.set(0, 7, -1);
  group.add(pane);
  scene.updateMatrixWorld();
  fx.fixtures.set(0, pane);
  expect(strikes.hit(ray)).toBe("Glass");
  expect(strikes.info).toBeUndefined();
  expect(impact).toHaveBeenCalledWith(pane, new T.Vector3(2.1, 2, -1), expect.any(T.Vector3));
  pane.visible = false;
  obstructed.mockReturnValue(true);
  expect(strikes.hit(ray)).toBeUndefined();
  expect(impact).toHaveBeenCalledOnce();
  expect(strikes.info).toBeUndefined();
  strikes.dispose();
});

it("can prepare the impact materials once without a shot, fragments or marks", () => {
  const scene = new T.Scene();
  const strikes = practiceStrikes({} as Forge, scene);
  const meshes = strikes.prepare();
  expect(meshes).toHaveLength(3);
  expect(meshes.every(m => !m.visible)).toBe(true);
  expect(strikes.prepare()).toEqual(meshes);
  expect(scene.children).toHaveLength(3);
  expect(strikes.info).toMatchObject({marks:0, bits:0, holes:{holes:0, waiting:0}});
  strikes.dispose();
  expect(scene.children).toHaveLength(0);
});
