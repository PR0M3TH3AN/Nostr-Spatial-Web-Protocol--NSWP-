import * as THREE from "three";
import { expect, it } from "vitest";
import { createHeldLamps } from "../src/held-lamp.js";
import { createLitReady } from "../src/lit-ready.js";
import { castingBodies, createHeldLight, HELD_LIGHT, lampProfile } from "../src/held-light.js";

const lampOn = (z = 0) => {
  const model = new THREE.Group(), part = new THREE.Group(), barrel = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  part.name = "flashlight";
  model.position.z = z;
  model.add(barrel, part);
  return { model, barrel };
};
/** A world with a floor and a visitor's head. The renderer only remembers what it was asked to make. */
function world() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), head = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), veil = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true }));
  scene.add(floor, head, veil);
  const made: { spots: number; shadows: boolean }[] = [], known = new Map<unknown, object>([floor, head].map((m) => [m.material, { currentProgram: {} }]));
  const shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false };
  const spots = (s: THREE.Object3D = scene) => {
    const all: THREE.SpotLight[] = [];
    s.traverseVisible((o) => void ((o as THREE.SpotLight).isSpotLight && all.push(o as THREE.SpotLight)));
    return all;
  };
  const renderer = {
    shadowMap, xr: { enabled: false, isPresenting: false }, properties: { get: (m: unknown) => known.get(m) ?? {} }, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, render() {},
    compile: (_: unknown, __: unknown, s: THREE.Scene) => void made.push({ spots: spots(s).length, shadows: shadowMap.enabled }),
  } as unknown as THREE.WebGLRenderer;
  const lamps = createHeldLamps(), light = createHeldLight({ scene, lamps });
  let during = false;
  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) {
      scene.updateMatrixWorld();
      scene.onBeforeRender(renderer, scene, camera, null as never, null as never, null as never);
      during = shadowMap.enabled;
      scene.onAfterRender(renderer, scene, camera, null as never, null as never, null as never);
    }
  };
  return { scene, floor, head, veil, known, made, spots, lamps, light, frame, shadowMap, during: () => during };
}

it("puts nothing into a world where nobody holds a lamp, and no light where none is on", () => {
  const w = world(), had = w.scene.children.length;
  w.frame(3);
  expect(w.scene.children.length).toBe(had);
  w.lamps.hold("", lampOn().model);
  w.frame(60);
  expect(w.light.ready).toBe(true);
  expect([w.spots().length, w.during()]).toEqual([0, false]);
});

it("makes a program in each picture once a lamp is in hand, with the light as it will be, and shines after that", () => {
  const w = world();
  w.lamps.hold("", lampOn().model);
  w.lamps.set("", { lamp: true });
  w.frame();
  expect(w.spots()).toHaveLength(0);
  let most = 0;
  for (let i = 0; i < 60 && !w.light.ready; i++) { const was = w.made.length; w.frame(); most = Math.max(most, w.made.length - was); }
  expect(most).toBe(1);
  // The floor, the head, and what the lamp is on: that had no picture yet, like the glow of a lens before the first press.
  expect(w.made).toEqual(Array(3).fill({ spots: 1, shadows: true }));
  w.frame();
  const [own] = w.spots();
  expect([own!.castShadow, own!.shadow.mapSize.x, own!.distance, own!.angle * 2 * THREE.MathUtils.RAD2DEG]).toEqual([true, 512, 20, 45]);
  // The world had no shadows of its own, and has none after the picture.
  expect([w.during(), w.shadowMap.enabled]).toEqual([true, false]);
  w.lamps.set("", { lamp: false });
  w.frame();
  expect([w.spots().length, w.during()]).toEqual([0, false]);
});

it("lights with the nearest two of other people's, without shadows", () => {
  const w = world();
  for (const z of [-9, -2, -5]) { const m = lampOn(z).model; w.scene.add(m); w.lamps.hold("p" + z, m); w.lamps.set("p" + z, { lamp: true }); }
  w.frame(60);
  const lit = w.spots().filter((l) => l.intensity > 0);
  expect(lit.map((l) => [new THREE.Vector3().setFromMatrixPosition(l.matrixWorld).z, l.castShadow])).toEqual([[-2, false], [-5, false]]);
  expect(w.spots()).toHaveLength(1 + HELD_LIGHT.others);
});

it("lets hands and visitors throw a shadow in this light alone, and never what the lamp is on", () => {
  const w = world(), { model, barrel } = lampOn();
  w.scene.add(model);
  barrel.castShadow = true;
  w.lamps.hold("", model);
  const bodies = castingBodies(w.scene), now = () => [w.head, w.veil, barrel].map((m) => m.castShadow);
  bodies.lend(w.lamps.lamps);
  expect(now()).toEqual([true, false, false]);
  bodies.back();
  expect(now()).toEqual([false, false, true]);
});

it("is brightest in the middle, warm and gone at the edge, with a faint ring between", () => {
  const g = (r: number) => lampProfile(r)[1];
  expect(g(0)).toBeGreaterThan(3 * g(0.6));
  expect(g(0.74)).toBeGreaterThan(g(0.6));
  expect(g(1)).toBeCloseTo(0, 6);
  const edge = lampProfile(0.9), middle = lampProfile(0);
  expect(edge[2]! / edge[0]!).toBeLessThan(middle[2]! / middle[0]!);
});

it("makes the other program again for a material that has changed its own", () => {
  const w = world();
  w.lamps.hold("", lampOn().model);
  w.frame(60);
  const had = w.made.length;
  w.frame(100);
  expect(w.made.length).toBe(had);
  w.known.set(w.floor.material, { currentProgram: {} });
  w.frame(100);
  expect(w.made.length).toBe(had + 1);
});

it("has the depths of each kind of thing drawn beforehand, with the lights as they are and as they will be", () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), lamp = new THREE.SpotLight(), box = new THREE.BoxGeometry();
  lamp.visible = false;
  lamp.castShadow = true;
  const leaves = new THREE.MeshLambertMaterial({ alphaTest: 0.5, map: new THREE.Texture() });
  scene.add(sun, lamp, new THREE.Mesh(box, new THREE.MeshLambertMaterial()), new THREE.Mesh(box, new THREE.MeshLambertMaterial()), new THREE.Mesh(box, leaves));
  const drawn: { lights: number; casting: number; depths: number; seen: number }[] = [];
  const renderer = {
    shadowMap: { enabled: false, autoUpdate: true }, xr: { enabled: false }, properties: { get: () => ({}) }, compile() {}, setRenderTarget() {}, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    // What three does: a light its camera can't see is none, and without one that throws a shadow no depths are drawn.
    render(stage: THREE.Scene, eye: THREE.Camera) {
      const seen = stage.children.filter((o) => o.layers.test(eye.layers)), lights = seen.filter((o) => (o as THREE.Light).isLight) as THREE.SpotLight[];
      const casting = lights.filter((l) => l.castShadow);
      const depths = casting.flatMap((l) => stage.children.filter((o) => (o as THREE.Mesh).isMesh && o.castShadow && o.layers.test(l.shadow.camera.layers)));
      drawn.push({ lights: lights.length, casting: casting.length, depths: depths.length, seen: seen.length - lights.length });
    },
  } as unknown as THREE.WebGLRenderer;
  const ready = createLitReady<"own">(scene, (_, run) => { lamp.visible = true; try { run(); } finally { lamp.visible = false; } });
  for (let i = 0; i < 20; i++) ready.step(renderer, new THREE.PerspectiveCamera(), "own");
  const before = { lights: 1, casting: 0, depths: 0, seen: 0 }, on = { lights: 2, casting: 1, depths: 1, seen: 0 };
  // Two kinds: whole things, and those with holes in them.
  expect(drawn).toEqual([before, on, on, before, on, on]);
});
