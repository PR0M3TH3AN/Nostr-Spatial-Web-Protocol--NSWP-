import * as T from "three";
import { expect, it } from "vitest";
import { createHeldLamps, type HeldLamp } from "nswp-sdk/three";
import { aimTorch, atLens, beforeWall, Flashlight, spotAhead, torchAir, wallAhead } from "../src/flashlight.js";
import { torch, torchUniforms } from "../src/flashlight-shader.js";
import { Atmosphere } from "../src/atmosphere.js";
import { studio } from "../src/voxel/studio.js";
import { noon } from "../src/environment.js";
import { shadeLayer, sunRegion } from "../src/shadow-edge.js";
import { Planting } from "../src/planting.js";
import { CoverDrawing, type Sprig } from "../src/grass-sprigs.js";
import { original } from "../src/catalog.js";
import { Wind } from "../src/wind.js";

type Views = { getViewportCount(): number; getViewport(i: number): T.Vector4; getCamera(i: number): T.Camera; getFrustum(i: number): T.Frustum; getFrameExtents(): T.Vector2; updateMatrices(l: T.Light, c?: T.Camera): void };

/** A room with a sun, a wall in the world, a hand beside it, and a thing in hand with a lamp. The renderer only remembers. */
function room(sunCasts = true, limit = 0) {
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
  const sky = limit ? new Atmosphere(scene, world, sun, new T.HemisphereLight()) : undefined;
  if (sky) {
    Object.assign(renderer, {capabilities:{maxTextureSize:limit}});
    sky.apply({...studio(),atmosphere:{...noon}},new T.Color(),new T.Vector4());
    sky.shadowsHere = sunCasts;
    scene.updateMatrixWorld();
  }
  const lamps = createHeldLamps({ lights: true }), light = new Flashlight(scene, sun, world);
  const frame = (n = 1, main = true) => { for (let i = 0; i < n; i++) { light.undo(renderer); sky?.before(renderer,false); light.before(renderer, camera, lamps, 0, true, main); } };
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
  return { sky, scene, sun, world, wall, hand, barrel, model, lamp, renderer, shadowMap, compiled, lamps, light, frame, pass, spots, camera };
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

it("lights a group together and keeps the visitor's beam on when the others leave before solo lighting is ready", () => {
  const r = room();
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  for (const name of ["left", "right"]) {
    const model = new T.Group(), lamp = new T.Group();
    lamp.name = "flashlight"; model.add(lamp); r.scene.add(model);
    r.lamps.hold(name, model); r.lamps.set(name, { lamp: true });
  }
  const frame = () => {
    const before = r.compiled.length;
    r.frame();
    expect(r.compiled.length - before).toBeLessThanOrEqual(1);
  };
  for (let i = 0; i < 60 && !r.spots(); i++) frame();
  expect(r.compiled).toEqual([3, 3, 3]);
  expect(r.spots()).toBe(3);
  expect(r.light.shines && r.light.prepared).toBe(true);
  for (const name of ["left", "right"]) r.lamps.hold(name, null);
  for (let i = 0; i < 60 && r.spots() !== 1; i++) {
    frame();
    expect(r.light.shines).toBe(true);
    let lit = 0;
    r.scene.traverseVisible(o => { if (o instanceof T.SpotLight && o.intensity > 0) lit++; });
    expect(lit).toBe(1);
  }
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

it("keeps what is there for the sun's map alone out of its tile, and a wall's near side", () => {
  const r = room(), { layers } = r.sun.shadow.camera, s = r.sun.shadow as unknown as Views;
  layers.enable(shadeLayer);
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(60);
  // Three settles which camera's layers count before the views, and it is always the sun's.
  const seen = () => { const views = s.getViewportCount(), counts = layers.mask & ~1 ? layers : r.camera.layers; return Array.from({ length: views }, (_, i) => { s.getFrustum(i); return [counts.isEnabled(shadeLayer), !!s.getCamera(i).userData.farSide]; }); };
  expect(seen()).toEqual([[true, false], [false, true]]);
  r.sun.shadow.needsUpdate = false;
  expect(seen()).toEqual([[false, true]]);
  expect(seen()).toEqual([[false, true]]);
  r.light.undo(r.renderer);
  expect(layers.isEnabled(shadeLayer)).toBe(true);
});

/** One of each kind the Forge draws, by the materials it draws it with, all left out of the sun's shadow as they are there. */
function everyKind(world: T.Object3D) {
  const box = new T.BoxGeometry(), cast = (o: Partial<T.Mesh> & { material: T.Material | T.Material[] }, of: T.Mesh = new T.Mesh(box)) => { world.add(Object.assign(of, o)); return of; };
  const steel = () => new T.MeshStandardMaterial({ metalness: 1 }), paint = () => new T.MeshLambertMaterial(), clear = () => new T.MeshPhongMaterial({ transparent: true });
  const wind = new Wind(), plants = new Planting(world as T.Group, wind), flowers = new CoverDrawing(world as T.Group, wind, 8);
  plants.apply((["oak", "fern", "swordfern", "elephantear", "bamboo", "banana", "grass", "longgrass"] as const).map((kind, i) => ({ kind, x: 1500 * i, z: 0 })), () => 0, original, () => true);
  plants.viewer(0, 0, false, 1.6);
  flowers.apply((["flowers", "clover", "reeds"] as const).map((kind, i) => ({ kind, x: i * 300, z: 0, lift: 0, height: 1, turn: 0, variation: .4, dry: 0, bloom: 1 }) as Sprig), false, 180);
  const grown = world.children.filter(o => /^forge-(oak|fern|swordfern|elephantear|bamboo|banana|grass|longgrass|cover-.*)$/.test(o.name) && o.visible) as T.Mesh[], isGrass = (m: T.Mesh) => /-(long)?grass$/.test(m.name);
  return {
    throws: {
      "building block, wall, door frame": cast({ material: paint() }), "furniture, a Studio model": cast({ name: "forge-object-1", material: [steel(), paint()] }), "fittings": cast({ name: "forge-room-pieces", material: paint() }),
      "crate": cast({ name: "forge-crate", material: paint() }), "timber": cast({ name: "forge-timber", material: paint() }, new T.InstancedMesh(box, paint(), 2)), "valve": cast({ material: steel() }), "rock": cast({ material: paint() }),
      "a blanket with one side": cast({ material: paint() }, new T.Mesh(new T.PlaneGeometry())), "leaves cut out of a picture": cast({ material: new T.MeshLambertMaterial({ alphaTest: .5, map: new T.Texture(), side: T.DoubleSide }) }),
      "character, visitor, hand": cast({ material: steel() }, new T.SkinnedMesh(box)), "button that glows": cast({ name: "Forge push buttons", material: new T.MeshBasicMaterial() }),
      ...Object.fromEntries(grown.filter(m => !isGrass(m)).map(m => [m.name, m])),
    } as Record<string, T.Mesh>,
    not: {
      "glass, water, smoke": cast({ material: clear() }), "decal": cast({ material: new T.MeshLambertMaterial({ transparent: true, depthWrite: false }) }), "sign that glows": cast({ name: "a sky", material: new T.MeshBasicMaterial() }),
      "crater": cast({ name: "forge-damage", material: paint(), userData: { nswpNoLampShadow: true } }), ...Object.fromEntries(grown.filter(isGrass).map(m => [m.name, m])),
    } as Record<string, T.Mesh>,
  };
}
it("lets everything solid throw a shadow in its light, whatever the sun leaves out: not grass, and nothing one sees through", () => {
  const r = room(false), kinds = everyKind(r.world), casting = (of: Record<string, T.Mesh>) => Object.entries(of).filter(([, m]) => m.castShadow).map(([name]) => name);
  const all = Object.keys(kinds.throws), before = casting(kinds.throws);
  expect(all.length).toBeGreaterThan(17); expect(Object.keys(kinds.not).length).toBeGreaterThan(5);
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(90);
  r.pass();
  expect(casting(kinds.throws)).toEqual(all); expect(casting(kinds.not)).toEqual([]);
  // Plants and flowers with the program that leans them, a blanket from below too.
  for (const [name, m] of Object.entries(kinds.throws)) if (/^forge-(oak|.*fern|elephantear|bamboo|banana|cover-)/.test(name)) expect([name, !!m.customDepthMaterial]).toEqual([name, true]);
  expect((kinds.throws["a blanket with one side"]!.material as T.Material).shadowSide).toBe(T.DoubleSide);
  // Three puts its own parts only where one is asked for at the start of a line: anywhere else the chip refuses the program, and there is no shadow.
  const own = Object.entries(kinds.throws).filter(([, m]) => m.customDepthMaterial);
  expect(own.map(([name]) => name)).toEqual(expect.arrayContaining(["forge-oak", "forge-cover-flowers", "forge-cover-clover"]));
  for (const [name, m] of own) {
    const shader = { ...T.ShaderLib.depth, uniforms: {} } as unknown as T.WebGLProgramParametersWithUniforms;
    m.customDepthMaterial!.onBeforeCompile(shader, r.renderer);
    for (const text of [shader.vertexShader, shader.fragmentShader]) expect([name, text.split("\n").filter(line => /\S.*#/.test(line.replace(/\/\/.*$/, "")))]).toEqual([name, []]);
  }
  r.light.undo(r.renderer);
  expect(casting(kinds.throws)).toEqual(before); expect(casting(kinds.not)).toEqual([]);
  expect(Object.values(kinds.throws).filter(m => m.customDepthMaterial || [m.material].flat().some(x => x.shadowSide !== null))).toEqual([]);
});
it("lends a thing that comes into the scene its shadow in the next picture, and takes it back for the sun's own", () => {
  const r = room();
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(60); r.pass(); r.frame();
  const bottle = new T.Mesh(new T.BoxGeometry(), new T.MeshLambertMaterial());
  r.world.add(new T.Group().add(bottle));
  r.pass();
  expect(bottle.castShadow).toBe(true);
  (r.sun.shadow as unknown as Views).getFrustum(9);
  expect(bottle.castShadow).toBe(false);
});

it("borrows the sampler of a sun that throws no shadow, and gives it back", () => {
  const r = room(false);
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(60);
  expect([r.sun.castShadow, r.sun.shadow.intensity, r.shadowMap.enabled]).toEqual([true, 0, true]);
  const { casts, map } = r.pass();
  expect([casts.length, map.scissorTest]).toEqual([1, true]);
  expect(map.scissor.toArray()).toEqual([1024,0,512,1024]);
  r.light.undo(r.renderer);
  expect([r.sun.castShadow, r.sun.shadow.intensity, r.shadowMap.enabled]).toEqual([false, 1, false]);
});

it("lights with the nearest two of other people's lamps", () => {
  const r = room();
  const far = [9, 2, 5].map((z, i) => { const m = new T.Group(), l = new T.Group(); l.name = "flashlight"; m.position.z = -z; m.add(l); r.scene.add(m); r.lamps.hold("p" + i, m); r.lamps.set("p" + i, { lamp: true }); return z; });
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

/** Looking north from 1.6 m up at a desk, a wall six meters off. */
function atDesk(wall = -6) {
  const eye = new T.Vector3(0, 1.6, 0), view = new T.Matrix4().setPosition(eye), ahead = new T.Vector3(0, 0, -1), open = { obstructed: (a: T.Vector3, b: T.Vector3) => a.z > wall && b.z < wall };
  // Where the rifle's own is drawn, at the hip and with its sights up.
  const lens = (x: number, y: number, z: number) => ({ at: new T.Vector3(x, 1.6 + y, z), way: ahead.clone() }), hip = lens(.13, -.1, -.63), sights = lens(-.044, -.065, -.56);
  type Place = { at: T.Vector3; way: T.Vector3 };
  return {
    eye, view, open, lens, hip, sights,
    stands: (l = hip, b: Parameters<typeof atLens>[0] = open, things?: Parameters<typeof atLens>[2]) => atLens(b, new T.Group(), things)(l, view, true) as Place,
    offSight: (p: T.Vector3) => Math.hypot(p.x, p.y - 1.6),
    /** Where its middle is, so far north. */
    meets: ({ at, way }: Place, z: number) => at.clone().addScaledVector(way, (z - at.z) / way.z),
    /** How far a place is off the line from the eye to the lens. */
    offLine: (p: T.Vector3, l: Place) => new T.Line3(eye, l.at).closestPointToPoint(p, false, new T.Vector3()).distanceTo(p),
  };
}
it("starts at the lens as it is drawn at a desk, wherever the thing sways or is turned", () => {
  const { stands, hip, lens, open } = atDesk();
  for (const l of [hip, lens(.15, -.12, -.63), lens(.3, -.25, -.4), lens(-.16, -.1, -.6)]) expect(stands(l).at.distanceTo(l.at)).toBeLessThan(.001);
  // Turned aside while it is reloaded: the light comes from there, and goes along a part of the way.
  const turned = { at: new T.Vector3(.2, 1.5, -.5), way: new T.Vector3(1, 0, 0) }, there = stands(turned);
  expect(there.at.distanceTo(turned.at)).toBeLessThan(.001); expect(there.way.x).toBeGreaterThan(.5);
  // In a headset the hand has it.
  const held = atLens(open, new T.Group())(turned, new T.Matrix4(), false);
  expect([held.at, held.way]).toEqual([turned.at, turned.way]);
});
it("moves a little off the line of sight with the sights up, to the lamp's own side, so that a shadow shows", () => {
  const { stands, sights, lens, offSight, open } = atDesk(), { at } = stands(sights), side = (p: T.Vector3) => new T.Vector2(p.x, p.y - 1.6).normalize();
  expect(offSight(sights.at)).toBeLessThan(.08);
  expect(offSight(at)).toBeGreaterThan(.1); expect(offSight(at)).toBeLessThan(.15); expect(at.z).toBeCloseTo(-.56, 5);
  expect(side(at).dot(side(sights.at))).toBeCloseTo(1, 5);
  expect(offSight(stands(lens(0, 0, -.6)).at)).toBeGreaterThan(.1);
  // On the way up from the hip it never jumps.
  let was = stands(lens(.13, -.1, -.6)).at.clone();
  for (let i = 1; i <= 50; i++) { const k = i / 50, now = stands(lens(.13 - .174 * k, -.1 + .035 * k, -.6)).at; expect(now.distanceTo(was)).toBeLessThan(.02); was = now.clone(); }
  // A wall right beside the visitor: no farther than there is room.
  const tight = stands(sights, { obstructed: (a, b) => open.obstructed(a, b) || (a.x > -.15 && b.x < -.15) }).at;
  expect(tight.x).toBeGreaterThan(-.1); expect(tight.x).toBeLessThanOrEqual(-.04);
});
it("steps back towards the eye before a wall or a table it is drawn into, and so is seen at the lens all the same", () => {
  const { stands, hip, open, offLine, eye } = atDesk();
  // Half a meter to a wall, with the lens behind it.
  const near = stands(hip, { obstructed: (a, b) => a.z > -.5 && b.z < -.5 }).at;
  expect(near.z).toBeGreaterThan(-.45); expect(near.z).toBeLessThan(-.1); expect(offLine(near, hip)).toBeLessThan(.01);
  // A table is furniture, which no wall knows of: its front is 40 cm down the line to the lens.
  const front = stands(hip, open, (ray, far) => ray.direction.dot(hip.at.clone().sub(eye).normalize()) > .999 && far > .4 ? .4 : undefined).at;
  expect(front.distanceTo(eye)).toBeCloseTo(.28, 2); expect(offLine(front, hip)).toBeLessThan(.01);
  // It comes nearer to a wall without a jump.
  let was = stands(hip, atDesk(-3).open).at.clone();
  for (let z = -3; z < -.4; z += .02) { const now = stands(hip, atDesk(z).open).at; expect(now.distanceTo(was)).toBeLessThan(.03); was = now.clone(); }
});
it("meets what is looked at with its middle, near and far, without a jump", async () => {
  const { stands, hip, sights, meets, open, eye } = atDesk();
  for (const l of [hip, sights]) for (const wall of [-6, -2, -1.2, -.9]) {
    const b = atDesk(wall).open, place = stands(l, b);
    expect(meets(place, wall).distanceTo(new T.Vector3(0, 1.6, wall))).toBeLessThan(.06);
    // Never from so near or so far aside that it lies there as a streak.
    expect(place.at.z - wall).toBeGreaterThan(.33); expect(-place.way.z).toBeGreaterThan(.87);
  }
  // A thing on the way counts as looked at.
  expect(meets(stands(hip, open, (ray, far) => ray.direction.z < -.9999 && far > 2 ? 2 : undefined), -2).distanceTo(new T.Vector3(0, 1.6, -2))).toBeLessThan(.06);
  // The ground too, where nothing is built. It is told in millimeters.
  const down = new T.Matrix4().makeRotationX(-Math.PI / 4).setPosition(eye), mark = atLens({ obstructed: () => false, soil: () => 0 }, new T.Group())({ at: new T.Vector3(.13, 1.1, -.4), way: new T.Vector3(0, -1, -1).normalize() }, down, true);
  expect(mark.at.clone().addScaledVector(mark.way, -mark.at.y / mark.way.y).distanceTo(new T.Vector3(0, 0, -1.6))).toBeLessThan(.06);
  // In a cellar the ground over one's head is in nobody's way, nor is a hill that a room is dug into.
  expect(meets(stands(hip, { ...open, soil: () => 5000 }), -6).distanceTo(new T.Vector3(0, 1.6, -6))).toBeLessThan(.06);
  const dug = { ...open, soil: (_x: number, z: number) => z < -1000 ? 5000 : -1000, amongBlocks: () => true };
  expect(meets(stands(hip, dug), -6).distanceTo(new T.Vector3(0, 1.6, -6))).toBeLessThan(.06);
  expect(stands(hip, { ...dug, amongBlocks: () => false }).way.x).toBeLessThan(-.1);
  let wall = -1.5;
  const one = atLens({ obstructed: (a, b) => a.z > wall && b.z < wall }, new T.Group()), x = () => one(hip, new T.Matrix4().setPosition(eye), true).way.x, near = x();
  wall = -15;
  expect(x() - near).toBeLessThan(.05);
  await new Promise(done => setTimeout(done, 400));
  expect(x()).toBeGreaterThan(-.02); expect(near).toBeLessThan(-.1);
});

it("shows a beam in fog and under water, and hardly one in clear air", () => {
  const air = (fog: number, submerged = false) => torchAir({ weather: { fog }, water: { submerged } });
  expect(air(0)).toBeLessThanOrEqual(.0012);
  // As thick as the weather goes. More than this and the beam hides what it shines on.
  expect(air(.117)).toBeGreaterThan(.01); expect(air(.117)).toBeLessThanOrEqual(.024);
  expect(air(0, true)).toBeGreaterThan(.005); expect(air(0, true)).toBeLessThanOrEqual(.024);
});

it("is made ready while one lies near for the taking, and shines in the first picture after it is taken and pressed", () => {
  const r = room();
  r.model.position.z = -20; r.scene.updateMatrixWorld();
  r.lamps.awaits(r.model, true);
  r.frame(100);
  expect([r.light.prepared, r.lamps.ready]).toEqual([false, false]);
  r.model.position.z = -3; r.scene.updateMatrixWorld();
  r.frame(100);
  expect([r.light.prepared, r.lamps.ready, r.spots()]).toEqual([true, true, 0]);
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame();
  expect(r.spots()).toBe(1);
});

it("gives the world its things back as soon as the picture is drawn: what it changes before the next one stays changed", () => {
  const r = room(), chunk = new T.Mesh(new T.BoxGeometry(), new T.MeshLambertMaterial());
  // A piece of ground on its way in, as a crossing stages it.
  chunk.castShadow = false; r.world.add(chunk);
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  r.frame(60);
  const end = () => (r.scene.onAfterRender as (...a: unknown[]) => void)(r.renderer, r.scene, r.camera);
  r.pass();
  expect(chunk.castShadow).toBe(true);
  end();
  expect(chunk.castShadow).toBe(false);
  // It is the ground now, and throws its shadow in the sun.
  chunk.castShadow = true;
  for (let i = 0; i < 3; i++) { r.frame(); r.pass(); end(); }
  expect(chunk.castShadow).toBe(true);
  r.lamps.set("", { lamp: false }); r.frame();
  expect(chunk.castShadow).toBe(true);
});

/** A renderer that makes a material's program for a number of lamps when it is asked to, or in the picture if nobody asked before. */
function programs(counted: boolean) {
  const scene = new T.Scene(), sun = new T.DirectionalLight(), world = new T.Group(), camera = new T.PerspectiveCamera(), late: string[] = [];
  scene.add(sun, world, camera);
  const made = new Map<unknown, Map<number, object>>(), now = new Map<unknown, object>(), list: { id: number }[] = [], memory = { geometries: 0 }, drawn = new Set<unknown>();
  let scans = 0;
  const spots = (s: T.Object3D) => { let n = 0; s.traverseVisible(o => { if ((o as T.SpotLight).isSpotLight) n++; }); return n; };
  const get = (m: T.Material, n: number, inPicture: boolean) => {
    const of = made.get(m) ?? new Map<number, object>(); made.set(m, of);
    if (!of.has(n)) { const p = { id: list.length }; of.set(n, p); list.push(p); if (inPicture) late.push(`${m.name}, ${n} lamps`); }
    now.set(m, of.get(n)!);
  };
  const traverse = scene.traverse.bind(scene); scene.traverse = fn => { scans++; traverse(fn); };
  const renderer = {
    ...(counted && { info: { programs: list, memory } }), shadowMap: { enabled: false, autoUpdate: true, needsUpdate: false }, xr: { enabled: false }, properties: { get: (m: unknown) => ({ currentProgram: now.get(m) }) },
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, render() {},
    compile(o: T.Object3D, _: T.Camera, stand: T.Scene) { const n = spots(stand); o.traverse(x => get((x as T.Mesh).material as T.Material, n, false)); },
  } as unknown as T.WebGLRenderer;
  const lamps = createHeldLamps({ lights: true }), light = new Flashlight(scene, sun, world);
  const frame = (times = 1) => { for (let i = 0; i < times; i++) {
    light.undo(renderer); light.before(renderer, camera, lamps, 0, true, true);
    const n = spots(scene);
    world.traverse(o => { const m = o as T.Mesh; if (!m.isMesh) return; if (!drawn.has(m.geometry)) { drawn.add(m.geometry); memory.geometries++; } get(m.material as T.Material, n, true); });
  } };
  const add = (name: string) => world.add(new T.Mesh(new T.BoxGeometry(), new T.MeshLambertMaterial({ name })));
  const hold = (who: string) => { const m = new T.Group(), l = new T.Group(); l.name = "flashlight"; m.add(l); scene.add(m); lamps.hold(who, m); };
  add("wall");
  return { lamps, frame, add, hold, late, scans: () => scans };
}
it.each([true, false])("makes nothing in the picture its light goes out in, nor in one where somebody else's comes or goes, for what came meanwhile (told what is drawn: %s)", counted => {
  const r = programs(counted), lit = (who: string, lamp: boolean) => { r.late.length = 0; r.lamps.set(who, { lamp }); r.frame(3); return r.late; };
  r.hold(""); r.frame(300);
  expect(lit("", true)).toEqual([]);
  r.add("tree"); r.frame(300);
  expect(lit("", false)).toEqual([]);
  // With somebody else there, each of the three ways may come next.
  r.hold("p"); r.frame(300);
  for (const [who, on, name] of [["p", true, "rock"], ["", true, "fern"], ["p", false, "crate"], ["", false, "door"], ["p", true, "sign"], ["p", false, "lamp"]] as const) {
    expect(lit(who, on), name).toEqual([]);
    r.add(name); r.frame(400);
  }
  expect(lit("", true)).toEqual([]); expect(lit("", false)).toEqual([]);
});
it("goes through the world again only once something new was drawn", () => {
  const r = programs(true);
  r.hold(""); r.frame(300);
  const had = r.scans(); r.frame(1000);
  expect(r.scans()).toBe(had);
  r.add("tree"); r.frame(200);
  expect(r.scans()).toBeGreaterThan(had); expect(r.scans()).toBeLessThan(had + 6);
  r.lamps.set("", { lamp: true }); r.frame(300);
  const lit = r.scans(); r.frame(1000);
  expect(r.scans()).toBe(lit);
});

it("lights a photo as the visitor saw it a moment ago, wherever the camera that takes it stands, and no other picture beside theirs", () => {
  const r = room(), lit = () => torchUniforms.torchAt.value.w > 0, stands = () => ({ at: new T.Vector3(1, 2, 3), way: new T.Vector3(1, 0, 0) });
  const picture = (main: boolean, photo: boolean) => { r.light.undo(r.renderer); r.light.before(r.renderer, r.camera, r.lamps, 0, true, main, undefined, stands, photo); };
  r.lamps.hold("", r.model); r.lamps.set("", { lamp: true });
  for (let i = 0; i < 60; i++) picture(true, false);
  expect(lit()).toBe(true);
  picture(false, false);
  expect(lit()).toBe(false);
  picture(false, true);
  expect([lit(), torchUniforms.torchAt.value.toArray().slice(0, 3), torchUniforms.torchWay.value.x]).toEqual([true, [1, 2, 3], 1]);
  expect(r.pass().casts.length).toBeGreaterThan(0);
  r.lamps.set("", { lamp: false }); picture(true, false); picture(false, true);
  expect(lit()).toBe(false);
});

it.each([[2048,512],[4096,1024],[1536,0]])("holds the tile at 512 on a %i chip, through a walk, dusk and switch off", (limit,near) => {
  const r = room(true,limit), sky = r.sky!, s = r.sun.shadow as unknown as Views;
  const walk = (x:number) => {sky.follow(new T.Vector3(x,1.6,0),32);r.frame();return r.pass();};
  const plain = walk(0);
  let freed = false;
  plain.map.addEventListener("dispose",()=>{freed=true;});
  expect(plain.size).toEqual([1024+near,1024]);
  r.lamps.hold("", r.model); r.lamps.set("",{lamp:true});
  r.frame(60);
  const first = r.pass();
  expect(freed).toBe(true);
  expect(first.size).toEqual([1536+near,1024]);
  expect(first.casts).toHaveLength(near?3:2);
  expect(s.getViewport(first.casts.length-1).toArray()).toEqual([1+near/1024,0,.5,.5]);
  expect(Array.from(sunRegion.slice(2))).toEqual([near,512]);
  expect(first.casts.slice(0,-1).every(c=>!c[1])).toBe(true);
  expect(first.casts.at(-1)![1]).toBe(true);
  const still = walk(.3);
  expect(still.map.scissor.toArray()).toEqual([1024+near,0,512,1024]);
  const step = walk(2.1);
  expect(step.casts).toHaveLength(near?2:1);
  expect(step.map.scissor.toArray()).toEqual([1024,0,near+512,1024]);
  if(near) {
    expect(s.getCamera(0)).toBe(sky.nearSun.camera);
    expect(s.getCamera(0).userData.farSide).toBeUndefined();
    expect(s.getCamera(0).layers.isEnabled(shadeLayer)).toBe(true);
    expect(s.getCamera(1).userData.farSide).toBe(true);
  }
  sky.apply({...studio(),atmosphere:{...noon,minutes:0}},new T.Color(),new T.Vector4());
  const night=walk(5);
  expect(night.casts).toHaveLength(1);
  expect(r.sun.shadow.intensity).toBe(0);
  expect(night.map.scissor.x).toBe(1024+near);
  sky.apply({...studio(),atmosphere:{...noon}},new T.Color(),new T.Vector4());
  expect(walk(6).casts).toHaveLength(near?3:2);
  r.lamps.set("",{lamp:false});
  expect(walk(7).size).toEqual([1024+near,1024]);
  expect(sunRegion[3]).toBe(0);
});

it("warms a held prop without drawing shadows and lends a single shadow tile to a brief muzzle flash",()=>{
  const r=room(false);
  r.light.primeFlash=true;
  r.frame(35);
  expect(r.light.prepared).toBe(true);
  expect(r.spots()).toBe(0);
  r.light.flash(r.model,new T.Vector3(1,2,3),new T.Vector3(0,0,-1));
  r.frame();
  expect(r.light.shines).toBe(true);
  expect(r.spots()).toBe(1);
  expect(r.pass().casts).toEqual([[true,true,false]]);
  expect(torchUniforms.torchAt.value.toArray().slice(0,3)).toEqual([1,2,3]);
  expect(torchUniforms.torchAt.value.w).toBeGreaterThan(0);
  const tile=(r.sun.shadow as unknown as Views).getCamera(0) as T.PerspectiveCamera;
  // A desk leg two metres off the firing line, one metre forward, must
  // still cast a shadow. The normal flashlight must stay narrow.
  const leg=new T.Vector3(3,2,2);
  expect(Math.abs(leg.clone().project(tile).x)).toBeLessThan(1);
  const lamp=r.scene.children.find(o=>o.visible && o instanceof T.SpotLight) as T.SpotLight;
  expect(lamp.angle).toBeGreaterThan(Math.atan(2));
  expect(Math.tan(tile.fov*Math.PI/360)).toBeCloseTo(Math.tan(lamp.angle)*torch.margin);
  r.light.clearFlash();
  r.frame();
  expect(r.spots()).toBe(0);
  expect(r.light.shines).toBe(false);
  expect(torchUniforms.torchAt.value.w).toBe(0);
  r.lamps.hold("",r.model);
  r.lamps.set("",{lamp:true});
  r.frame(35);
  expect(lamp.angle).toBe(torch.half);
  expect(Math.tan(tile.fov*Math.PI/360)).toBeCloseTo(Math.tan(torch.half)*torch.margin);
  expect(lamp.color.getHex()).toBe(0xffffff);
});

it("lights the first shot even before the flashlight shaders finish warming",()=>{
  const r=room(false);
  expect(r.light.prepared).toBe(false);
  r.light.flash(r.model,new T.Vector3(),new T.Vector3(0,0,-1));
  r.frame();
  expect(r.light.shines).toBe(true);
  expect(r.pass().casts).toEqual([[true,true,false]]);
});

it("keeps just the full-resolution flash tile while primed at night and frees it on departure",()=>{
  const r=room(false);
  const shoot=()=>{r.light.flash(r.model,new T.Vector3(),new T.Vector3(0,0,-1));r.frame();return r.pass();};
  r.light.primeFlash=true;
  const first=shoot(),tile=sunRegion[3]!;
  expect(tile).toBeGreaterThan(0);
  expect(first.size).toEqual([tile,tile]);
  expect((r.sun.shadow as unknown as Views).getViewport(0).toArray()).toEqual([0,0,tile/1024,tile/1024]);
  let releases=0;
  first.map.addEventListener("dispose",()=>releases++);
  r.light.clearFlash();r.frame();
  expect(r.sun.castShadow).toBe(false);
  expect(r.sun.shadow.map).toBeNull();
  expect(releases).toBe(0);
  expect(shoot().map).toBe(first.map);
  r.light.clearFlash();r.light.primeFlash=false;r.frame(2);
  expect(releases).toBeGreaterThan(0);
  r.sun.castShadow=true;
  const day=shoot();
  expect(day.size).toEqual([1024+tile,1024]);
  expect(day.casts).toHaveLength(2);
});

it("uses the local shadow tile for a world-held prop without claiming the Bag", () => {
  const r = room();
  r.lamps.hold("local-test", r.model, { firstPerson: true });
  r.frame(150);
  expect(r.light.prepared).toBe(true);
  expect(r.compiled).not.toContain(3);
  expect(r.lamps.has("").lamp).toBe(false);
  r.lamps.set("local-test", { lamp: true });
  r.frame();
  expect(r.spots()).toBe(1);
  expect(r.light.shines).toBe(true);
  r.lamps.hold("local-test", null);
  r.frame();
  expect(r.light.shines).toBe(false);
});

it("primes late flash meshes in the main view, without firing or waiting on the GPU", () => {
  const r = room(false);
  r.light.primeFlash = true;
  r.frame(80);
  expect(r.light.prepared).toBe(true);
  const mark = new T.Mesh(new T.PlaneGeometry(), new T.MeshLambertMaterial());
  mark.visible = false;
  r.scene.add(mark);
  const offset = r.compiled.length;
  r.light.prepareFlash(mark, true);
  r.frame(4, false);
  expect(r.compiled.length).toBe(offset);
  r.frame(20);
  expect(r.compiled.slice(offset)).toEqual([1, 0]);
  expect([r.spots(), r.sun.castShadow, r.shadowMap.enabled, mark.visible]).toEqual([0, false, false, false]);
});
