// Walls carry the light that fills rooms, and the probe view, only while somebody has them on.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { wheelMaterial } from "../src/glazing.js";
import { woodMaterial } from "../src/fixture-batch.js";
import { thinSample } from "../src/surface-samples.js";
import { PlacedLayer } from "../src/placed-layer.js";
import { LocalReflection } from "../src/local-reflection.js";
import { lighting } from "../src/fx-data.js";
import { LightPrograms } from "../src/light-programs.js";
import { checked } from "../src/library.js";
import { roomScene } from "../../../trials/forge-room-scene.mjs";

beforeEach(() => { vi.stubGlobal("__roomFittings", true); });
afterEach(() => { vi.unstubAllGlobals(); });

const text = (m: T.Material) => {
  const lib = m instanceof T.MeshStandardMaterial ? T.ShaderLib.physical : m instanceof T.MeshPhongMaterial ? T.ShaderLib.phong : T.ShaderLib.lambert;
  const shader = { ...lib, uniforms: {}, defines: m.defines } as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return { all: shader.vertexShader + shader.fragmentShader, uniforms: Object.keys(shader.uniforms) };
};
// What three.js tells programs apart by, as far as a material can say it.
const name = (m: T.Material) => m.customProgramCacheKey() + JSON.stringify(m.defines ?? {});
// The coloured glass itself is drawn with fgPaneColor and its helpers. That was there before the light.
const room = /fgRoom|fgWall|fgTransmitted|fgPane(Count|Origin|Axes|Style|Tint)|flightCeiling|fgCeiling/, probe = /fgProbe/;

function everything() {
  const ground = groundMaterial(), b = new Blockout(new T.Scene(), new T.Group(), ground);
  b.apply(checked(roomScene()).studio!);
  const { shade } = b.coatings, inner = b as unknown as Record<"boxes" | "ground" | "wornGrid", never> & { near?: { mesh: T.Mesh } };
  const metal = new T.MeshPhysicalMaterial(), range = { value: new T.Vector2(3, 1) };
  shade.loose(metal);
  const buildings: Record<string, T.Material> = {
    boxes: (inner.boxes as T.Mesh).material as T.Material, traced: b.sketches.mesh.material as T.Material, roofs: b.roofs.cap.material,
    glass: wheelMaterial(new LocalReflection(), shade, lighting), gate: wheelMaterial(new LocalReflection(), shade, lighting, new T.Matrix4()),
    wood: woodMaterial(shade), board: woodMaterial(shade, true), pieces: new PlacedLayer(shade).mesh.material, model: metal,
  };
  if (inner.near) buildings.near = inner.near.mesh.material as T.Material;
  buildings.sample = thinSample("candle", shade, range).material;
  return { b, shade, buildings, land: { ground, plain: inner.ground as T.Material, worn: inner.wornGrid as T.Material } as Record<string, T.Material> };
}

it("builds every wall, model and floor without either light while they are off", () => {
  const { buildings, land } = everything();
  expect(Object.keys(buildings).length).toBeGreaterThan(9);
  for (const [who, m] of Object.entries({ ...buildings, ...land })) {
    const { all } = text(m);
    expect(all.match(room)?.[0], who).toBeUndefined();
    expect(all.match(probe)?.[0], who).toBeUndefined();
  }
});

it("hands each what the light needs with either program, as three.js keeps the last ones when it goes back to an earlier program", () => {
  const { shade, buildings, land } = everything(), all = Object.entries({ ...buildings, ...land });
  const show = (rooms: boolean, probes: boolean) => (shade.programs as unknown as { show(p: object): void }).show({ rooms, probes });
  show(false, false);
  const off = all.map(([, m]) => text(m).uniforms);
  show(true, true);
  all.forEach(([who, m], i) => expect(text(m).uniforms.filter((u) => !off[i]!.includes(u)), who).toEqual([]));
});

it("gives each its light, and its own name, once it is on, and the old text back afterwards", () => {
  const { shade, buildings, land } = everything(), all = { ...buildings, ...land };
  const off = Object.values(all).map((m) => [name(m), text(m).all]);
  // Something was made with the light off, so only a real change of program can bring it.
  shade.rooms.enabled = true;
  expect(Object.values(all).map((m) => [name(m), text(m).all])).toEqual(off);
  const show = (rooms: boolean, probes: boolean) => (shade.programs as unknown as { show(p: object): void }).show({ rooms, probes });
  show(true, false);
  for (const [who, m] of Object.entries(buildings)) {
    expect(text(m).all, who).toMatch(room);
    expect(text(m).all, who).not.toMatch(probe);
  }
  for (const m of Object.values(land)) expect(text(m).all).not.toMatch(room);
  Object.entries(buildings).forEach(([who, m], i) => expect(name(m), who).not.toBe(off[i]![0]));
  show(false, true);
  for (const [who, m] of Object.entries(all)) if (!["roofs", "model"].includes(who)) expect(text(m).all, who).toMatch(probe);
  show(false, false);
  expect(Object.values(all).map((m) => [name(m), text(m).all])).toEqual(off);
});

it("has the light from the first program where it is on before anything is drawn", () => {
  const b = new Blockout(new T.Scene(), new T.Group(), groundMaterial()), boxes = (b as unknown as { boxes: T.Mesh }).boxes.material as T.Material;
  const version = boxes.version;
  b.coatings.shade.rooms.enabled = true;
  expect(b.coatings.shade.programs.shown.rooms).toBe(true);
  expect(boxes.version).toBeGreaterThan(version);
  expect(text(boxes).all).toMatch(room);
});

it("makes the walls once for a place that lights up on arrival, and keeps them through a comparison", () => {
  const { shade } = new Blockout(new T.Scene(), new T.Group(), groundMaterial()).coatings, b = { state: {}, coatings: { shade } } as never;
  expect(shade.rooms.needed).toBe(false);
  shade.rooms.expect();
  expect([shade.rooms.needed, shade.programs.shown.rooms, !!shade.rooms.running]).toEqual([true, true, false]);
  shade.rooms.preview(b, false);
  expect(shade.rooms.needed).toBe(true);
  shade.rooms.preview(b, null);
  expect(shade.rooms.needed).toBe(false);
});

function stage() {
  const want = { rooms: false, probes: false }, programs = new LightPrograms(() => want), scene = new T.Scene(), compiled: T.Material[] = [];
  const frames: (() => void)[] = [], drawn = new WeakSet<T.Material>();
  vi.stubGlobal("window", { requestAnimationFrame: (f: () => void) => frames.push(f) });
  const link = { getUniforms() {} };
  const renderer = {
    xr: { getSession: () => null }, properties: { get: (m: T.Material) => (drawn.has(m) ? { currentProgram: link } : {}) },
    compileAsync: async (o: T.Mesh) => { compiled.push(o.material as T.Material); drawn.add(o.material as T.Material); },
  } as unknown as T.WebGLRenderer;
  const wall = (seen = true) => {
    const m = programs.own(new T.MeshLambertMaterial(), "rooms");
    scene.add(new T.Mesh(new T.BoxGeometry(), m));
    if (seen) drawn.add(m);
    return m;
  };
  const view = { renderer, scene, camera: new T.PerspectiveCamera() };
  const picture = async (n = 1, quiet = true) => {
    for (; n--;) { programs.follow(view, quiet); for (const f of frames.splice(0)) f(); for (let i = 0; i < 8; i++) await Promise.resolve(); }
  };
  return { want, programs, scene, compiled, wall, picture, lit: (m: T.Material) => m.defines?.FG_ROOMS === 1 };
}

it("makes what is on screen ready beforehand and changes it all over in one picture, also what came meanwhile", async () => {
  const s = stage(), a = s.wall(), b = s.wall(), hidden = s.wall();
  s.programs.compiled();
  s.scene.children[2]!.visible = false;
  s.want.rooms = true;
  await s.picture(3, false);
  expect(s.programs.preparing).toBe(false);
  await s.picture(2);
  expect(s.programs.preparing).toBe(true);
  expect([a, b, hidden].map(s.lit)).toEqual([false, false, false]);
  const late = s.wall(false), version = a.version;
  expect(s.lit(late)).toBe(true);
  await s.picture(30);
  expect(s.programs.shown.rooms).toBe(true);
  expect([a, b, hidden, late].map(s.lit)).toEqual([true, true, true, true]);
  expect(s.compiled).toHaveLength(3);
  expect(s.compiled.every(s.lit)).toBe(true);
  expect(a.version).toBe(version + 1);
  s.want.rooms = false;
  await s.picture(30);
  expect([a, b, hidden, late].map(s.lit)).toEqual([false, false, false, false]);
  expect(a.defines).toBeUndefined();
});

it("leaves all as it was when it is switched back before it is ready", async () => {
  const s = stage(), a = s.wall();
  s.programs.compiled();
  s.want.rooms = true;
  await s.picture(1);
  const late = s.wall(false);
  s.want.rooms = false;
  await s.picture(30);
  expect([s.programs.preparing, s.programs.shown.rooms, s.lit(a), s.lit(late)]).toEqual([false, false, false, false]);
});
