import * as T from "three";
import { expect, it } from "vitest";
import { createHeldLamps, type HeldLamp } from "nswp-sdk/three";
import { aimTorch, beforeWall, Flashlight, spotAhead, torchAir, wallAhead } from "../src/flashlight.js";
import { torch, torchUniforms } from "../src/flashlight-shader.js";

type Views = { getViewportCount(): number; getViewport(i: number): T.Vector4; getCamera(i: number): T.Camera; getFrustum(i: number): T.Frustum; getFrameExtents(): T.Vector2; updateMatrices(l: T.Light, c?: T.Camera): void };

/** A room with a sun, a wall in the world, a hand beside it, and a thing in hand with a lamp. The renderer only remembers. */
function room(sunCasts = true) {
  const scene = new T.Scene(), world = new T.Group(), sun = new T.DirectionalLight(), camera = new T.PerspectiveCamera();
  const wall = new T.Mesh(new T.BoxGeometry(), new T.MeshLambertMaterial()), hand = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()), model = new T.Group(), barrel = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()), lamp = new T.Group();
  lamp.name = "flashlight"; barrel.castShadow = true;
  model.add(barrel, lamp); world.add(wall); scene.add(world, hand, model, sun, sun.target);
  sun.castShadow = sunCasts; sun.shadow.mapSize.set(1024, 1024); sun.shadow.autoUpdate = false; sun.position.set(3, 9, 2);
  scene.updateMatrixWorld();
  const known = new Map<unknown, { currentProgram?: object }>(), compiled: number[] = [], shadowMap = { enabled: sunCasts, autoUpdate: true, needsUpdate: false };
  for (const m of [wall, hand, barrel]) known.set(m.material, { currentProgram: {} });
  const renderer = {
    shadowMap, xr: { enabled: false }, properties: { get: (m: unknown) => known.get(m) ?? {} }, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, render() {},
    compile(_: T.Object3D, __: T.Camera, stand: T.Scene) { let n = 0; stand.traverseVisible(o => { if ((o as T.SpotLight).isSpotLight) n++; }); compiled.push(n); },
  } as unknown as T.WebGLRenderer;
  const lamps = createHeldLamps(), light = new Flashlight(scene, sun, world);
  const frame = (n = 1, main = true) => { for (let i = 0; i < n; i++) { light.undo(renderer); light.before(renderer, camera, lamps, 0, true, main); } };
  /** What three's shadow pass asks for, in its order. */
  const pass = () => {
    const s = sun.shadow as unknown as Views, e = s.getFrameExtents(), size = new T.Vector2(1024 * e.x, 1024 * e.y);
    sun.shadow.map ??= new T.WebGLRenderTarget(size.x, size.y);
    // The number of views first, and only then where they are.
    const views = s.getViewportCount();
    s.updateMatrices(sun, camera);
    const casts = Array.from({ length: views }, (_, i) => { expect(s.getViewport(i)).toBeInstanceOf(T.Vector4); s.getFrustum(i); return [wall, hand, barrel].map(m => m.castShadow); });
    sun.shadow.needsUpdate = false;
    return { size: size.toArray(), casts, map: sun.shadow.map as T.WebGLRenderTarget };
  };
  const spots = () => { let n = 0; scene.traverseVisible(o => { if ((o as T.SpotLight).isSpotLight) n++; }); return n; };
  return { scene, sun, world, wall, hand, barrel, model, lamp, renderer, shadowMap, compiled, lamps, light, frame, pass, spots, camera };
}

it("changes nothing while no lamp shines, held or not", () => {
  const r = room(false), was = r.sun.shadow.map;
  r.frame(3);
  r.lamps.hold("", r.model);
  r.frame(200);
  expect([r.spots(), r.sun.castShadow, r.shadowMap.enabled, r.sun.shadow.map === was, r.sun.shadow.autoUpdate, torchUniforms.torchAt.value.w]).toEqual([0, false, false, true, false, 0]);
  expect((r.sun.shadow as unknown as Views).getFrameExtents().toArray()).toEqual([1, 1]);
});

it("makes its programs once the thing is in hand, one in a picture, and shines only when they are there", () => {
  const r = room();
  r.lamps.hold("", r.model);
  r.lamps.set("", { lamp: true });
  r.frame();
  expect(r.spots()).toBe(0);
  let most = 0, before = 0;
  for (let i = 0; i < 60 && !r.light.prepared; i++) { before = r.compiled.length; r.frame(); most = Math.max(most, r.compiled.length - before); }
  expect(most).toBe(1);
  expect(r.compiled).toEqual([1, 1, 1]);
  r.frame();
  expect(r.spots()).toBe(1);
});

it("draws its tile beside the sun's part, which is left as it is", () => {
  const r = room();
  r.pass();
  const plain = r.sun.shadow.map;
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(60);
  // The first picture on has to have both: it is a new one.
  const first = r.pass(), matrix = r.sun.shadow.matrix.clone();
  expect(first.size).toEqual([1024 + 512, 1024]);
  expect(first.casts).toHaveLength(2);
  expect([first.map === plain, first.map.scissorTest]).toEqual([false, false]);
  // The world's own light doesn't get the hands' shadows; the flashlight does, and never that of what it is on.
  expect(first.casts[0]![1]).toBe(false);
  expect(first.casts[1]!.slice(1)).toEqual([true, false]);
  r.frame();
  expect([r.hand.castShadow, r.barrel.castShadow]).toEqual([false, true]);
  const next = r.pass();
  expect(next.casts).toHaveLength(1);
  expect(next.map.scissorTest).toBe(true);
  expect(next.map.scissor.toArray()).toEqual([1024, 0, 512, 1024]);
  expect(r.sun.shadow.matrix.equals(matrix)).toBe(true);
  // Off again: the sun has its own picture back.
  r.lamps.set("", { lamp: false });
  r.frame();
  expect([r.sun.shadow.map === plain, r.spots(), r.sun.shadow.autoUpdate, r.sun.shadow.needsUpdate]).toEqual([true, 0, false, true]);
});

it("lets a character of the world throw a shadow in its light, and leaves what the world keeps without one", () => {
  const r = room(false);
  const someone = new T.SkinnedMesh(new T.BoxGeometry(), new T.MeshPhongMaterial()), grass = new T.Mesh(new T.BoxGeometry(), new T.MeshLambertMaterial());
  r.world.add(new T.Group().add(someone), grass);
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(60);
  r.pass();
  expect([someone.castShadow, grass.castShadow]).toEqual([true, false]);
  r.light.undo(r.renderer);
  expect([someone.castShadow, grass.castShadow]).toEqual([false, false]);
});

it("borrows the sampler of a sun that throws no shadow, and gives it back", () => {
  const r = room(false);
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(60);
  expect([r.sun.castShadow, r.sun.shadow.intensity, r.shadowMap.enabled]).toEqual([true, 0, true]);
  const { casts, map } = r.pass();
  expect([casts.length, map.scissorTest]).toEqual([1, false]);
  r.light.undo(r.renderer);
  expect([r.sun.castShadow, r.sun.shadow.intensity, r.shadowMap.enabled]).toEqual([false, 1, false]);
});

it("lights with the nearest two of other people's lamps", () => {
  const r = room();
  const far = [9, 2, 5].map((z, i) => { const m = new T.Group(), l = new T.Group(); l.name = "flashlight"; l.position.z = -z; m.add(l); r.scene.add(m); r.lamps.hold("p" + i, m); r.lamps.set("p" + i, { lamp: true }); return z; });
  expect(far).toHaveLength(3);
  r.frame(60);
  const lit: number[] = [];
  r.scene.traverseVisible(o => { const l = o as T.SpotLight; if (l.isSpotLight && l.intensity > 0) lit.push(-l.position.z); });
  expect(lit).toEqual([2, 5]);
  // A mirror's or a thumbnail's picture isn't lit by it, and has the same programs.
  r.frame(1, false);
  expect(r.spots()).toBe(3);
  r.scene.traverseVisible(o => { const l = o as T.SpotLight; if (l.isSpotLight) expect(l.intensity).toBe(0); });
});

it("turns its camera by the rule the shader reads the tile with", () => {
  const eye = new T.PerspectiveCamera(2 * T.MathUtils.RAD2DEG * Math.atan(Math.tan(torch.half) * torch.margin), 1, torch.near, torch.far), at = new T.Vector3(3, 1.4, -2);
  for (const way of [[0, 0, -1], [.4, -.3, .8], [.02, -1, .01], [0, 1, 0], [-.7, .69, .1]].map(v => new T.Vector3(...v as [number, number, number]).normalize())) {
    aimTorch(eye, at, way);
    // fgTorchAxes and fgTorchPlace, as they stand in flashlight-shader.ts.
    const up = Math.abs(way.y) > .92 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), side = new T.Vector3().crossVectors(way, up).normalize(), top = new T.Vector3().crossVectors(side, way);
    const p = way.clone().multiplyScalar(5).addScaledVector(side, 1.1).addScaledVector(top, -.6), z = p.dot(way), wide = z * Math.tan(torch.half) * torch.margin;
    const reads = [p.dot(side) / wide * .5 + .5, p.dot(top) / wide * .5 + .5, torch.far / (torch.far - torch.near) - torch.far * torch.near / (torch.far - torch.near) / z];
    const drawn = p.add(at).project(eye);
    [drawn.x, drawn.y, drawn.z].forEach((v, i) => expect(v * .5 + .5).toBeCloseTo(reads[i]!, 5));
  }
});

it("ends another's light behind the wall it points at", () => {
  const lamp = { at: new T.Vector3(0, 1, 0), way: new T.Vector3(0, 0, -1) } as HeldLamp;
  const reach = wallAhead({ obstructed: (a, b) => a.distanceTo(b) > 4 }, new T.Group())(lamp);
  expect(reach).toBeGreaterThan(4.3); expect(reach).toBeLessThan(5.6);
  expect(wallAhead({ obstructed: () => false }, new T.Group())(lamp)).toBe(torch.far);
});

it("glows in a puddle where the light meets the wall, and not while it is off", () => {
  const { torchAt: { value: at }, torchWay: { value: way } } = torchUniforms, place = new T.Group();
  place.position.set(10, 0, 0); place.updateMatrixWorld(true);
  // The wall stands three metres ahead, in the place's own metres.
  const find = spotAhead({ obstructed: (a, b) => a.z > -3 && b.z < -3 }, place);
  at.set(11, 1, 0, 0); way.set(0, 0, -1, 0);
  expect(find()).toBeUndefined();
  at.w = 100;
  const spot = find()!, near = spot.strength;
  expect(spot.to.x).toBeCloseTo(1, 5); expect(spot.to.y).toBeCloseTo(1, 5); expect(spot.to.z).toBeCloseTo(-3, 1);
  at.z = 4;
  expect(find()!.strength).toBeLessThan(near / 3);
  way.z = 1;
  expect(find()).toBeUndefined();
  at.w = 0;
});

it("stands before a wall its front was pushed into, and at its lens everywhere else", () => {
  // A wall from two metres ahead on, as thick as it likes. The eye is a metre and a bit behind the lens.
  const wall = { obstructed: (a: T.Vector3, b: T.Vector3) => a.z > -2 && b.z < -2 }, stands = beforeWall(wall, new T.Group());
  const lamp = (z: number) => ({ at: new T.Vector3(.1, 1, z), way: new T.Vector3(0, 0, -1) }), eye = new T.Vector3(0, 1.2, -1.2);
  const free = lamp(-1.5);
  expect(stands(free, eye)).toBe(free.at);
  const pushed = lamp(-2.3), at = stands(pushed, eye), toLens = pushed.at.clone().sub(eye).normalize();
  expect(at.z).toBeGreaterThan(-1.8); expect(at.z).toBeLessThan(-1.5);
  expect(at.clone().sub(eye).normalize().dot(toLens)).toBeCloseTo(1, 5);
  // Held out past a corner: the wall stands between the eye and the lens, and nothing in the thing's own way.
  const corner = { obstructed: (a: T.Vector3, b: T.Vector3) => a.x < 0 && b.x > 0 }, out = lamp(-1.5);
  expect(beforeWall(corner, new T.Group())(out, new T.Vector3(-.2, 1.2, -1.2))).toBe(out.at);
});

it("shows a beam in fog and under water, and hardly one in clear air", () => {
  const air = (fog: number, submerged = false) => torchAir({ weather: { fog }, water: { submerged } });
  expect(air(0)).toBeLessThanOrEqual(.0012);
  // As thick as the weather goes. More than this and the beam hides what it shines on.
  expect(air(.117)).toBeGreaterThan(.01); expect(air(.117)).toBeLessThanOrEqual(.024);
  expect(air(0, true)).toBeGreaterThan(.005); expect(air(0, true)).toBeLessThanOrEqual(.024);
});
