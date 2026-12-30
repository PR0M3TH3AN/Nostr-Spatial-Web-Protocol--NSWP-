import { onComputer } from "../src/computer.js";
import { forgeLighting } from "../src/light-lod.js";
import { leafLighting } from "../src/leaf-light.js";
import { expect, it } from "vitest";
import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import { appearance } from "../src/appearance-tools.js";
import { Atmosphere } from "../src/atmosphere.js";
import { noon, type Climate } from "../src/environment.js";
import { castsWhole, fadedShadow, onShadowPoints, shadedSky, shadowReach, solidOffset, sunDepth } from "../src/shadow-edge.js";
import type { Forge } from "../src/forge.js";
import { resolveSky } from "../src/solar.js";
import { layout, studio } from "../src/voxel/studio.js";

const at = (minutes: number) => ({ ...studio(), atmosphere: { ...noon, minutes, shadows: true } });

it("takes the sun's shadow along with the visitor in steps, and never turns the sun", () => {
  const sun = new T.DirectionalLight(), a = new Atmosphere(new T.Scene(), new T.Group(), sun, new T.HemisphereLight());
  a.apply(at(900), new T.Color(), new T.Vector4());
  const way = () => sun.position.clone().sub(sun.target.position), first = way(), near = (x: number, y: number, z: number) => expect(sun.target.position.distanceTo(new T.Vector3(x, y, z))).toBeLessThan(.07);
  const drawn = () => { const now = sun.shadow.needsUpdate; sun.shadow.needsUpdate = false; return now; };
  drawn();
  // A small world is covered whole from its middle.
  a.follow(new T.Vector3(30, 5, -30), 32); expect(sun.target.position.toArray()).toEqual([0, 0, 0]); expect(drawn()).toBe(false);
  // A wide one is not: the shadow stands around the visitor, and is drawn again only after a walk.
  a.follow(new T.Vector3(127.3, 6.2, -100.4), 320); near(127.3, 6.2, -100.4); expect(drawn()).toBe(true);
  a.follow(new T.Vector3(135, 6, -100), 320); near(127.3, 6.2, -100.4); expect(drawn()).toBe(false);
  a.follow(new T.Vector3(140, 6, -100), 320); near(140, 6, -100); expect(drawn()).toBe(true);
  expect(way().distanceTo(first)).toBeLessThan(1e-9);
  // Another hour turns the sun around the same place.
  a.apply(at(700), new T.Color(), new T.Vector4());
  near(140, 6, -100); expect(way().length()).toBeCloseTo(90); expect(way().distanceTo(first)).toBeGreaterThan(5); expect(drawn()).toBe(true);
  // Back in a small world.
  a.follow(new T.Vector3(3, 2, 3), 32); expect(sun.target.position.length()).toBe(0); expect(drawn()).toBe(true);
});

it("lays each new shadow on the points of the last, so that no edge shifts when it goes along", () => {
  const camera = new T.OrthographicCamera(-47, 47, 47, -47, .2, 195), aim = new T.Vector3(.4, .7, -.3).normalize().multiplyScalar(90);
  // Where a fixed corner of a wall falls between the shadow's points, for a visitor who walks.
  const falls = (x: number, z: number) => {
    const c = onShadowPoints(new T.Vector3(x, 3, z), aim, 1024);
    camera.position.copy(c).add(aim); camera.lookAt(c); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const p = new T.Vector3(121, 4, -88).project(camera); return [p.x, p.y].map(v => { const t = (v + 1) * 512; return t - Math.floor(t); });
  };
  const first = falls(120, -90);
  for (const [x, z] of [[131.7, -84.2], [140.3, -99.9], [109, -70.55]]) falls(x, z).forEach((v, i) => { const d = Math.abs(v - first[i]); expect(Math.min(d, 1 - d)).toBeLessThan(.001); });
});

it("thins the sun's shadow out before its edge, and leaves a lamp's alone", () => {
  const chunk = T.ShaderChunk.shadowmap_pars_fragment, from = chunk.indexOf("float getPointShadow"), end = chunk.indexOf("\n\t}", from), point = chunk.slice(from, end);
  expect(from).toBeGreaterThan(0); expect(point).toContain("return mix( 1.0, shadow, shadowIntensity );");
  expect(chunk.split("shadowIntensity * thin").length - 1).toBe(3); expect(point).not.toContain("thin");
  expect(() => fadedShadow("void main() {}")).toThrow();
});

it("casts shadows in every world whose maker didn't say otherwise", () => {
  const casts = (more: object, light?: "soft" | "bare", climate?: Climate, minutes = 720) => {
    const sun = new T.DirectionalLight(), a = new Atmosphere(new T.Scene(), new T.Group(), sun, new T.HemisphereLight());
    a.computer = true;
    a.apply({ ...studio(), atmosphere: { ...noon, minutes, ...more }, ...(light ? { light } : {}), ...(climate ? { climate } : {}) }, new T.Color(), new T.Vector4());
    const seen = (overview: boolean) => { a.before({ shadowMap: { enabled: false } } as T.WebGLRenderer, overview); return sun.castShadow; };
    expect(seen(true)).toBe(false); return seen(false);
  };
  expect([casts({}), casts({}, "soft"), casts({ shadows: true }, "soft"), casts({ space: true }), casts({ space: true, shadows: true })]).toEqual([true, false, true, true, true]);
  expect(casts({ space: true }, "bare")).toBe(false);
  expect([casts({}, "bare"), casts({ shadows: true }, "bare")]).toEqual([false, false]);
  expect(casts({}, undefined, undefined, 0)).toBe(false);
  expect(casts({}, undefined, { kind: "Rain", amount: 100, fog: 65, channel: 0, sound: 0 })).toBe(false);
});

it("lets a builder switch them off and keep the sun, and a visitor on a slow device leave them out", async () => {
  const rows = new Map<string, UiAction>(), blockout = { state: layout(at(720)) };
  appearance({ blockout } as Forge, a => rows.set(a.id, a), async change => { const c = structuredClone(blockout.state); change(c); blockout.state = layout(c); }, () => {}).sky();
  const row = rows.get("fg-day-shadow")!, press = async (id = "fg-day-shadow") => { await rows.get(id)!.act(); return [row.on!(), blockout.state.light]; };
  blockout.state.atmosphere!.shadows = false; // as every world from before says
  expect(row.on!()).toBe(true);
  const power = resolveSky(blockout.state).sunPower;
  expect(await press()).toEqual([false, "bare"]); expect(resolveSky(blockout.state).sunPower).toBe(power);
  expect(await press("fg-day-light-deep")).toEqual([false, "bare"]);
  expect(await press()).toEqual([true, undefined]);
  // The soft light has the switch it always had.
  expect(await press("fg-day-light-soft")).toEqual([false, "soft"]); expect(await press()).toEqual([true, "soft"]);
  // Under a flat sky they are there as well, and so is the switch.
  delete blockout.state.atmosphere; delete blockout.state.light; expect([row.hidden?.() ?? false, row.on!()]).toEqual([false, true]);
  expect(await press()).toEqual([false, "bare"]); expect(await press()).toEqual([true, undefined]);

  const sun = new T.DirectionalLight(), a = new Atmosphere(new T.Scene(), new T.Group(), sun, new T.HemisphereLight()), renderer = { shadowMap: { enabled: false } } as T.WebGLRenderer;
  a.apply(at(720), new T.Color(), new T.Vector4());
  a.computer = true; a.before(renderer, false); expect(sun.castShadow).toBe(true);
  // Into a headset and out again nothing changes: a change would build every lit material anew at the crossing.
  a.before({ ...renderer, xr: { isPresenting: true } } as T.WebGLRenderer, false); expect(sun.castShadow).toBe(true);
  a.shadowsHere = false; a.before(renderer, false); expect([sun.castShadow, renderer.shadowMap.enabled]).toEqual([false, false]);
  // On a headset or a phone they are there as well, under any sky, until the visitor says no.
  const seen = () => { a.before(renderer, false); return sun.castShadow; };
  a.shadowsHere = undefined; a.computer = false; expect(seen()).toBe(true);
  a.apply({ ...at(720), atmosphere: undefined } as never, new T.Color(), new T.Vector4()); expect([seen(), a.shadowsShown()]).toEqual([true, true]);
  a.apply({ ...at(720), atmosphere: undefined, light: "bare" } as never, new T.Color(), new T.Vector4()); expect(seen()).toBe(false);
  a.apply(at(720), new T.Color(), new T.Vector4()); a.shadowsHere = false; expect([seen(), a.shadowsShown()]).toEqual([false, false]);
});

it("takes only a real computer for one, and a headset's flat page for a headset", () => {
  const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0", page = (agent: string, bitBrowser = false) => ({ agent, bitBrowser, brave: false });
  for (const os of ["X11; Linux x86_64", "Windows NT 10.0; Win64; x64", "Macintosh; Intel Mac OS X 10_15_7"]) expect(onComputer(page(`Mozilla/5.0 (${os}) ${chrome} Safari/537.36`), 0, "desk")).toBe(true);
  const none: [string, boolean?, number?, ("desk" | "touch")?][] = [
    [`Mozilla/5.0 (Linux; Android 14; Quest 3S) ${chrome} OculusBrowser/41.0 VR Safari/537.36`],
    // The headset's browser asked for a computer's page, and BitBrowser with no name in its text.
    [`Mozilla/5.0 (X11; Linux x86_64) ${chrome} OculusBrowser/41.0 VR Safari/537.36`],
    [`Mozilla/5.0 (X11; Linux x86_64) ${chrome} BitBrowser/1.5 Wolvic/1.5 Safari/537.36`], [`Mozilla/5.0 (X11; Linux x86_64) ${chrome} Safari/537.36`, true],
    [`Mozilla/5.0 (Linux; Android 15; Pixel 9) ${chrome} Mobile Safari/537.36`],
    // An iPad says it is a Mac, and a phone asked for a computer's page says Linux: the finger gives them away.
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", false, 5],
    [`Mozilla/5.0 (X11; Linux x86_64) ${chrome} Safari/537.36`, false, 5, "touch"], [""],
  ];
  for (const [agent, bit, touches = 0, main = "desk"] of none) expect(onComputer(page(agent, bit), touches, main), agent).toBe(false);
});

it("leaves less of the sky's light in the shade, and none less in the soft light or in rain", () => {
  const sky = (light?: "soft", minutes = 720, climate?: Climate) => resolveSky({ ...at(minutes), ...(light ? { light } : {}) }, climate);
  expect(sky().shadeSky).toBeCloseTo(.5, 1); expect(sky(undefined, 1030).shadeSky).toBeGreaterThan(.8); expect(sky(undefined, 1030).shadeSky).toBeLessThan(.87);
  expect(sky("soft").shadeSky).toBe(1); expect(sky(undefined, 720, { kind: "Rain", amount: 100, fog: 65, channel: 0, sound: 0 }).shadeSky).toBeGreaterThan(.9);
  // Every copy of the light shader has the change: three's own, the Forge's and the plants'.
  for (const chunk of [T.ShaderChunk.lights_fragment_begin, forgeLighting, leafLighting]) {
    expect(chunk.split(/irradiance \*= (?:skyHere|min\(skyHere, woodSky\));/)).toHaveLength(2); expect(chunk).toContain("directLight.color *= sunHere; skyHere *=");
  }
  expect(() => shadedSky("void main(){}")).toThrow();
});

it("never asks the shadow map for a wall that is turned away from the sun, and casts a wall whole", () => {
  for (const chunk of [T.ShaderChunk.lights_fragment_begin, forgeLighting, leafLighting]) {
    expect(chunk).toContain("if ( sunFaces > 0.0 ) sunHere = sunSolid( directionalShadowMap[ i ]"); expect(chunk).toContain("sunHere = getShadow( directionalShadowMap[ i ]");
  }
  // Both sides into the map: with the far one alone the sun comes through where a wall stands on the ground.
  const wall = new T.Mesh(), depth = new T.MeshDepthMaterial({ side: T.BackSide }); castsWhole(wall);
  const from = (camera: T.Camera) => { depth.side = T.BackSide; wall.onBeforeShadow(...[null, null, null, camera, null, depth, null] as unknown as Parameters<typeof wall.onBeforeShadow>); return depth.side; };
  expect([wall.castShadow, from(new T.OrthographicCamera())]).toEqual([true, T.DoubleSide]);
  // A flashlight's asks for the far side alone, as ever.
  const lamp = new T.PerspectiveCamera(); lamp.userData.farSide = true; expect(from(lamp)).toBe(T.BackSide);
  expect(T.ShaderChunk.shadowmap_vertex).toContain("directionalLightShadows[ i ].shadowNormalBias * SUN_OFFSET"); expect(() => solidOffset("void main(){}")).toThrow();
});

it("gives every placed model one shadow of its own, on a layer no eye has, and leaves out what is too small", async () => {
  const { PlacedModels } = await import("../src/studio-instances.js"), { shadeLayer, worthShade } = await import("../src/shadow-edge.js");
  const part = (id: number, finish: string, height: number) => ({ id, shape: "Box", finish, tint: 0xffffff, name: "p" + id, width: 500, height, depth: 500, x: 0, y: height / 2, z: 0, yaw: 0, pitch: 0, roll: 0 });
  const model = { version: 1, next: 3, parts: [part(1, "Oak", 900), part(2, "Iron", 400)] } as never, group = new T.Group(), models = new PlacedModels(group);
  const pose = (x: number, scale = 100) => ({ x, y: 0, z: 0, yaw: 0, scale }), at = new T.Vector3();
  models.apply([{ hash: "a", model, poses: [pose(0), pose(2000), pose(3000, 5), pose(200000)] }] as never, () => 0);
  let asked = 0; models.shades(at, () => { asked++; return true; });
  const shade = group.children.find((o) => o.name === "forge-shade-a") as T.InstancedMesh;
  // Two finishes, one draw. The tiny one and the one out of reach are not in it.
  expect([shade.count, shade.castShadow, asked, shade.layers.isEnabled(0), shade.layers.isEnabled(shadeLayer)]).toEqual([2, true, 1, false, true]);
  // To the lamps each part is a box of its own, so nothing lies in the shade of a box around the whole.
  const rows: number[] = [], whole: number[] = []; models.roomCasters(rows, undefined, true); models.roomCasters(whole);
  expect([rows.length / 8, whole.length / 8]).toEqual([8, 4]);
  expect(rows.slice(0, 6).map((v) => +v.toFixed(2))).toEqual([0, .45, 0, .25, .45, .25]);
  const { lampBoxesOf } = await import("../src/shadow-edge.js"), ball = lampBoxesOf([new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.MeshBasicMaterial())])[0]!;
  expect(ball.half.length()).toBeLessThanOrEqual(1.001); expect(ball.half.length()).toBeGreaterThan(.9);
  expect(lampBoxesOf([new T.Mesh(new T.TorusGeometry(1, .1), new T.MeshBasicMaterial())])).toEqual([]);
  const sun = new T.DirectionalLight(); new Atmosphere(new T.Scene(), new T.Group(), sun, new T.HemisphereLight());
  expect(sun.shadow.camera.layers.isEnabled(shadeLayer) && sun.shadow.camera.layers.isEnabled(0)).toBe(true);
  models.shades(at, () => { asked++; return true; }); expect(asked).toBe(1);
  // Taken away, its shadow goes too.
  models.apply([], () => 0); models.shades(at, () => { asked++; return true; }); expect([shade.parent, asked]).toEqual([null, 2]);
  expect([worthShade(.06, 1), worthShade(.5, 20), worthShade(.15, 45)]).toEqual([false, true, false]);
});

it("tells how a face lies in the sun's shadow map from the face alone, as the map itself has it", () => {
  // three's own: the camera of a sun looks at its target with up upwards.
  const camera = new T.OrthographicCamera(-shadowReach, shadowReach, shadowReach, -shadowReach, ...sunDepth), sun = new T.Vector3(-.4, .57, .71).normalize();
  camera.position.copy(sun).multiplyScalar(80); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const map = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), on = (v: T.Vector3) => v.clone().applyMatrix4(map).multiplyScalar(.5).addScalar(.5);
  const x = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), sun).normalize(), y = new T.Vector3().crossVectors(sun, x);
  for (const n of [[0, 1, 0], [1, .2, .9], [-1, 0, .1], [.3, -.2, 1]]) {
    const face = new T.Vector3(...n).normalize(), a = new T.Vector3(.3, .5, -.8).cross(face), b = a.clone().cross(face), o = on(new T.Vector3()), p = on(a).sub(o), q = on(b).sub(o);
    // As shadow-edge.ts reckons it.
    const slope = [face.dot(x), face.dot(y)].map((v) => v * 2 * shadowReach / (sunDepth[1] - sunDepth[0]) / face.dot(sun));
    for (const v of [p, q]) expect(slope[0]! * v.x + slope[1]! * v.y).toBeCloseTo(v.z, 6);
  }
  const s = T.ShaderChunk.shadowmap_pars_fragment;
  expect(s).toContain((2 * shadowReach / (sunDepth[1] - sunDepth[0])).toFixed(6)); expect(s).not.toMatch(/dFd[xy]\( (at|shadowCoord)/);
});
