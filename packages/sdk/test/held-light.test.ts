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
  const lamps = createHeldLamps({ lights: true }), light = createHeldLight({ scene, lamps });
  let during = false;
  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) {
      scene.updateMatrixWorld();
      scene.onBeforeRender(renderer, scene, camera, null as never, null as never, null as never);
      during = shadowMap.enabled;
      scene.onAfterRender(renderer, scene, camera, null as never, null as never, null as never);
    }
  };
  return { scene, floor, head, veil, known, made, spots, lamps, light, frame, shadowMap, renderer, during: () => during };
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

it("lets what is solid, and other visitors, throw a shadow in this light alone, and never what the lamp is on", () => {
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

it("lets nothing marked throw one in a lamp's light, itself or by what it hangs on, whatever it does in the sun's: the visitor's own hands", () => {
  const w = world(), solid = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), arm = new THREE.Group(), glove = solid(), sleeve = solid(), theirs = solid();
  glove.userData.nswpNoLampShadow = arm.userData.nswpNoLampShadow = true;
  glove.castShadow = sleeve.castShadow = theirs.castShadow = true;
  const bare = solid();
  arm.add(sleeve, bare);
  w.scene.add(glove, arm, theirs);
  const bodies = castingBodies(w.scene), now = () => [glove, sleeve, bare, theirs].map((m) => m.castShadow);
  bodies.lend([]);
  expect(now()).toEqual([false, false, false, true]);
  bodies.back();
  expect(now()).toEqual([true, true, false, true]);
});

it("has both sides of a thin thing throw a shadow, and leaves a wall alone that is made of the same as a shelf", () => {
  const w = world(), wall = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), shelf = new THREE.Mesh(new THREE.BoxGeometry(), wall.material), blanket = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
  wall.castShadow = true;
  w.scene.add(shelf, wall, blanket);
  const bodies = castingBodies(w.scene);
  bodies.lend([]);
  expect([shelf.castShadow, blanket.castShadow, wall.material.shadowSide, blanket.material.shadowSide]).toEqual([true, true, null, THREE.DoubleSide]);
  bodies.back();
  expect([shelf.castShadow, blanket.castShadow, wall.castShadow, blanket.material.shadowSide]).toEqual([false, false, true, null]);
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
  const leaves = new THREE.MeshLambertMaterial({ alphaTest: 0.5, map: new THREE.Texture() });
  scene.add(sun, lamp, new THREE.Mesh(box, new THREE.MeshLambertMaterial()), new THREE.Mesh(box, new THREE.MeshLambertMaterial()), new THREE.Mesh(box, leaves));
  const made = new Set<string>(), depth = new Map<unknown, THREE.MeshDepthMaterial>(), known = new Map<unknown, number>();
  let state = "none yet", sunDrawn = 0, seen = 0;
  const renderer = {
    shadowMap: { enabled: false, autoUpdate: true }, xr: { enabled: false }, properties: { get: () => ({}) }, compile() {}, setRenderTarget() {}, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    // As three does it. A light its camera can't see is none, and without one that throws a shadow no depths are drawn. They are drawn
    // before the lights are counted, and a program is only looked for when the material says that it has changed.
    render(stage: THREE.Scene, eye: THREE.Camera) {
      const there = stage.children.filter((o) => o.layers.test(eye.layers)), lights = there.filter((o) => (o as THREE.Light).isLight) as THREE.SpotLight[], casting = lights.filter((l) => l.castShadow);
      seen += there.length - lights.length;
      for (const l of casting) {
        if ((l as THREE.Light) === sun) sunDrawn++;
        for (const o of stage.children as THREE.Mesh[]) {
          if (!o.isMesh || !o.castShadow || !o.layers.test(l.shadow.camera.layers)) continue;
          const kind = o.material === leaves ? "leaves" : "whole", m = depth.get(kind) ?? new THREE.MeshDepthMaterial();
          depth.set(kind, m);
          o.onBeforeShadow(renderer, o, eye, l.shadow.camera, o.geometry, m, null as never);
          if (known.get(m) === m.version) continue;
          known.set(m, m.version);
          made.add(kind + " with " + state);
        }
      }
      state = lights.length + " lights, " + casting.length + " shadows";
    },
  } as unknown as THREE.WebGLRenderer;
  // The new light has its shadow in the sun's picture, so the sun throws one while it shines, and none now.
  const ready = createLitReady<"own">(scene, (_, run) => { lamp.visible = sun.castShadow = true; try { run(); } finally { lamp.visible = sun.castShadow = false; } });
  for (let i = 0; i < 20; i++) ready.step(renderer, new THREE.PerspectiveCamera(), "own");
  // The first picture of the light finds the lights of the one before it. After that it finds its own.
  expect([...made].sort()).toEqual(["leaves with 1 lights, 0 shadows", "leaves with 2 lights, 1 shadows", "whole with 1 lights, 0 shadows", "whole with 2 lights, 1 shadows"]);
  expect([sunDrawn, seen]).toEqual([0, 0]);
  // What comes later has them drawn too, before a press would: but only where they need a program of their own.
  made.clear();
  scene.add(new THREE.Mesh(box, new THREE.MeshLambertMaterial()));
  for (let i = 0; i < 80; i++) ready.step(renderer, new THREE.PerspectiveCamera(), "own");
  expect([...made]).toEqual([]);
  const crates = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), 2);
  scene.add(crates);
  for (let i = 0; i < 80; i++) ready.step(renderer, new THREE.PerspectiveCamera(), "own");
  expect([...made].sort()).toEqual(["whole with 1 lights, 0 shadows", "whole with 2 lights, 1 shadows"]);
  // Its colors make it another one.
  made.clear();
  crates.setColorAt(0, new THREE.Color());
  for (let i = 0; i < 80; i++) ready.step(renderer, new THREE.PerspectiveCamera(), "own");
  expect(made.size).toBe(2);
  // With depths of its own in this light, a thing has them drawn, and its usual ones for the sun beside it.
  const by: unknown[] = [], tree = new THREE.Mesh(box, leaves), own = new THREE.MeshDepthMaterial();
  tree.castShadow = true;
  scene.children = [sun, lamp, tree];
  const asked = { ...renderer, render: (stage: THREE.Scene) => void by.push(...stage.children.filter((o) => (o as THREE.Mesh).isMesh).map((o) => o.customDepthMaterial)) } as unknown as THREE.WebGLRenderer;
  const both = createLitReady<"own">(scene, (_, run) => run(), () => [], () => own);
  for (let i = 0; i < 40; i++) both.step(asked, new THREE.PerspectiveCamera(), "own");
  expect(new Set(by)).toEqual(new Set([own, undefined]));
});

it("draws with every program before it is ready, and again in a later picture: a browser ends its work on one only then", () => {
  const w = world(), drawn = new Map<unknown, number[]>(), marks: unknown[] = [];
  let picture = 0;
  Object.assign(w.renderer, {
    setRenderTarget: (t: unknown) => void marks.push(t),
    render(stage: THREE.Scene) {
      for (const o of stage.children) {
        const m = o as THREE.Mesh;
        // Where it covers nothing, whatever its program makes of it, and with the light as it will be.
        if (!m.isMesh || m.matrixWorld.elements.some(Boolean)) continue;
        expect([w.shadowMap.autoUpdate, w.shadowMap.needsUpdate, stage.background, w.spots(stage).length]).toEqual([false, false, null, 1]);
        drawn.set(m.material, [...(drawn.get(m.material) ?? []), picture]);
      }
    },
  });
  w.lamps.hold("", lampOn().model);
  for (; !w.light.ready && picture < 60; picture++) w.frame();
  expect(w.light.ready).toBe(true);
  for (const { material } of [w.floor, w.head]) {
    const at = drawn.get(material)!;
    expect(at).toHaveLength(2);
    expect(at[1]).toBeGreaterThan(at[0]!);
  }
  // The picture that was being drawn has its target back, and the world its things where they were.
  expect(marks.at(-1)).toBe(null);
  expect([w.shadowMap.autoUpdate, w.floor.matrixWorld.elements[15]]).toEqual([true, 1]);
});

it("is made ready while a lamp lies near for the taking, and shines in the first picture after it is taken and pressed", () => {
  const w = world(), { model } = lampOn(-20);
  w.scene.add(model);
  w.lamps.awaits(model, true);
  w.frame(60);
  expect([w.light.ready, w.lamps.ready, w.made.length]).toEqual([false, false, 0]);
  model.position.z = -3;
  w.frame(60);
  expect([w.light.ready, w.lamps.ready, w.spots().length]).toEqual([true, true, 0]);
  const made = w.made.length;
  w.frame(100);
  expect(w.made.length).toBe(made);
  w.lamps.hold("", model);
  w.lamps.set("", { lamp: true });
  w.frame();
  expect(w.spots().length).toBeGreaterThan(0);
});

it("makes nothing for what lies there without a lamp, or no longer", () => {
  const w = world(), { model } = lampOn();
  w.lamps.awaits(new THREE.Group(), true);
  w.lamps.awaits(model, true);
  w.lamps.awaits(model, false);
  w.frame(60);
  expect([w.light.ready, w.made.length]).toEqual([false, 0]);
});

it("makes ready for the light going out what came into the world while it shone", () => {
  const w = world();
  w.lamps.hold("", lampOn().model);
  w.lamps.set("", { lamp: true });
  w.frame(100);
  const late = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  w.scene.add(late);
  w.known.set(late.material, { currentProgram: {} });
  w.made.length = 0;
  w.frame(300);
  expect(w.made).toContainEqual({ spots: 0, shadows: false });
});
