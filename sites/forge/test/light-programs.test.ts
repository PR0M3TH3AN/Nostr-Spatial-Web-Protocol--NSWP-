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
const room = /fgRoom|fgWall|fgTransmitted|fgPane(Count|Origin|Axes|Style|Tint)|flightCeiling|fgCeiling/, probe = /fgProbe(Near|Far|Eye)/;

function everything() {
  const ground = groundMaterial(), b = new Blockout(new T.Scene(), new T.Group(), ground);
  b.apply(checked(roomScene()).studio!);
  const { shade } = b.coatings;
  // A visitor can have both off. On is how every world opens.
  shade.rooms.enabled = shade.rooms.bounce = shade.probes.here = false; shade.programs.touch();
  const inner = b as unknown as Record<"boxes" | "ground" | "wornGrid", never> & { near?: { mesh: T.Mesh } };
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
  const show = (rooms: boolean, probes: boolean) => (shade.programs as unknown as { show(p: object): void }).show({ ...shade.programs.shown, rooms, probes });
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
  const show = (rooms: boolean, probes: boolean) => (shade.programs as unknown as { show(p: object): void }).show({ ...shade.programs.shown, rooms, probes });
  show(true, false);
  for (const [who, m] of Object.entries(buildings)) {
    expect(text(m).all, who).toMatch(room);
    expect(text(m).all, who).not.toMatch(probe);
  }
  for (const m of Object.values(land)) expect(text(m).all).not.toMatch(room);
  Object.entries(buildings).forEach(([who, m], i) => expect(name(m), who).not.toBe(off[i]![0]));
  show(false, true);
  for (const [who, m] of Object.entries(all)) expect(text(m).all, who).toMatch(probe);
  show(false, false);
  expect(Object.values(all).map((m) => [name(m), text(m).all])).toEqual(off);
});

it("has the light from the first program where it is on before anything is drawn", () => {
  const b = new Blockout(new T.Scene(), new T.Group(), groundMaterial()), boxes = (b as unknown as { boxes: T.Mesh }).boxes.material as T.Material;
  const version = boxes.version;
  // Open land carries no light for rooms. The first wall brings it.
  expect(b.coatings.shade.programs.shown.rooms).toBe(false);
  b.apply(checked(roomScene()).studio!); b.coatings.shade.programs.touch();
  expect(b.coatings.shade.programs.shown.rooms).toBe(true);
  expect(boxes.version).toBeGreaterThan(version);
  expect(text(boxes).all).toMatch(room);
});

it("makes the walls once for a place that lights up on arrival, and keeps them through a comparison", () => {
  const place = new Blockout(new T.Scene(), new T.Group(), groundMaterial()), { shade } = place.coatings, b = { state: {}, coatings: { shade } } as never;
  place.apply(checked(roomScene()).studio!);
  expect(shade.rooms.needed).toBe(true);
  shade.rooms.enabled = shade.rooms.bounce = false;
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
  return { want, programs, scene, compiled, wall, picture, view, renderer, lit: (m: T.Material) => m.defines?.FG_ROOMS === 1 };
}
/** The stage above on a chip that turns down every program with one of these parts, or takes for ever over it. */
function strict(...names: string[]) {
  const s = stage(), over = (m: T.Material) => names.some((n) => m.defines?.[n] !== undefined), chip = { slow: false, lost: false };
  const compile = s.renderer.compileAsync.bind(s.renderer), had = s.renderer.properties.get as (m: T.Material) => object, made = new Map<T.Material, object>();
  Object.assign(s.renderer, {
    getContext: () => ({ LINK_STATUS: 1, ACTIVE_UNIFORMS: 2, ACTIVE_ATTRIBUTES: 3, getProgramParameter: (p: { m: T.Material }, what: number) => (what === 1 ? !chip.lost && !over(p.m) : 0), getProgramInfoLog() {}, isContextLost: () => chip.lost }),
    properties: { get: (m: T.Material) => made.get(m) ?? had(m) },
    compileAsync: async (o: T.Mesh) => {
      await compile(o as never, s.view.camera);
      if (chip.slow) await new Promise(() => {});
      made.set(o.material as T.Material, { currentProgram: { program: { m: o.material }, usedTimes: 1, getUniforms() {} } });
    },
  });
  return { ...s, chip };
}

it("keeps what is drawn when the chip turns the other program down, says what it can't, and doesn't ask for that again", async () => {
  const s = strict("FG_ROOMS"), a = s.wall(), heard: string[][] = [];
  s.programs.declined.add((parts) => { heard.push([...parts]); });
  s.programs.compiled();
  s.want.rooms = true;
  await s.picture(1);
  const late = s.wall(false);
  await s.picture(30);
  expect([s.lit(a), s.lit(late), a.version, s.programs.shown.rooms, s.programs.preparing]).toEqual([false, false, 0, false, false]);
  // It isn't what was asked for, so whoever waits for that to measure it goes on waiting.
  expect([s.programs.settled, heard, s.compiled.length]).toEqual([false, [["rooms"]], 1]);
  // Its row went off, and is pressed again.
  s.want.rooms = false; await s.picture(2);
  expect(s.programs.settled).toBe(true);
  s.want.rooms = true; await s.picture(30);
  expect([s.lit(a), heard.length, s.compiled.length]).toEqual([false, 2, 1]);
  // Nor with more besides. What it can do comes all the same.
  s.want.probes = true;
  const probed = s.programs.own(new T.MeshLambertMaterial(), "rooms", "probes");
  s.scene.add(new T.Mesh(new T.BoxGeometry(), probed)); await s.renderer.compileAsync(new T.Mesh(undefined, probed), s.view.camera);
  await s.picture(30);
  expect([probed.defines, s.lit(a), s.programs.shown]).toEqual([{ FG_PROBES: 1 }, false, { rooms: false, probes: true }]);
});

it("asks again for a part alone that was turned down together with another", async () => {
  const want: Record<string, boolean> = { rooms: false, probes: false, noMirrors: true, cheapClose: true }, programs = new LightPrograms(() => ({ rooms: false, probes: false, ...want }));
  const m = programs.own(new T.MeshLambertMaterial(), "noMirrors", "cheapClose"), t = strict();
  Object.assign(t.renderer, { getContext: () => ({ LINK_STATUS: 1, getProgramParameter: (p: { m: T.Material }, what: number) => (what === 1 ? !!(p.m.defines?.FG_NO_MIRRORS || p.m.defines?.FG_CHEAP_CLOSE) : 0), getProgramInfoLog() {} }) });
  t.scene.add(new T.Mesh(new T.BoxGeometry(), m)); await t.renderer.compileAsync(new T.Mesh(undefined, m), t.view.camera);
  const frames: (() => void)[] = []; vi.stubGlobal("window", { requestAnimationFrame: (f: () => void) => frames.push(f) });
  const picture = async (n: number) => { for (; n--;) { programs.follow(t.view, true); for (const f of frames.splice(0)) f(); for (let i = 0; i < 8; i++) await Promise.resolve(); } };
  programs.compiled();
  Object.assign(want, { noMirrors: false, cheapClose: false }); await picture(30);
  expect(m.defines).toEqual({ FG_NO_MIRRORS: 1, FG_CHEAP_CLOSE: 1 });
  want.noMirrors = true; await picture(30);
  expect([m.defines, programs.settled]).toEqual([{ FG_NO_MIRRORS: 1 }, true]);
});

it("goes on drawing what it has for as long as a chip takes over the other program", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  try {
    const s = strict(), a = s.wall();
    s.chip.slow = true;
    s.programs.compiled();
    s.want.rooms = true;
    await s.picture(3);
    for (let i = 0; i < 300; i++) { vi.advanceTimersByTime(500); await s.picture(1); }
    expect([s.lit(a), a.version, s.programs.preparing, s.compiled.length]).toEqual([false, 0, true, 1]);
  } finally { vi.useRealTimers(); }
});

it("keeps what is drawn while the graphics are interrupted, and asks once more after a while", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  try {
    const s = strict(), a = s.wall();
    s.chip.lost = true;
    s.programs.compiled();
    s.want.rooms = true;
    await s.picture(30);
    expect([s.lit(a), s.programs.preparing, s.compiled.length]).toEqual([false, false, 1]);
    s.chip.lost = false;
    vi.advanceTimersByTime(5100);
    await s.picture(30);
    expect([s.lit(a), s.compiled.length]).toEqual([true, 2]);
  } finally { vi.useRealTimers(); }
});

it("makes one other program, beside the picture, for a finish whose picture has holes", async () => {
  const { coatings, walls: [boxes], programs } = furnished(), s = stage();
  const look = () => [boxes!.version, boxes!.defines?.FG_NO_MAPS, boxes!.defines?.FG_OPACITY];
  s.scene.add(new T.Mesh(new T.BoxGeometry(), boxes)); await s.renderer.compileAsync(new T.Mesh(undefined, boxes), s.view.camera);
  s.compiled.length = 0;
  programs.compiled();
  const picture = async (n: number) => { for (; n--;) { programs.follow(s.view, true); await s.picture(1); } }, [version] = look() as [number];
  const maps = { Color: btoa("\x80".repeat(3072)), Opacity: btoa("\x80".repeat(1024)) };
  coatings.maps.set({ slot: "gray", repeat: 1000, mix: 100, maps } as never); programs.touch();
  // Not marked before its program is there: marked now it would be made within a picture, and then once more.
  expect(look()).toEqual([version, 1, undefined]);
  await picture(30);
  expect([look(), s.compiled.length]).toEqual([[version + 1, undefined, 1], 1]);
  coatings.maps.set(); programs.touch();
  expect(look()).toEqual([version + 1, undefined, 1]);
  await picture(30);
  expect([look(), s.compiled.length]).toEqual([[version + 2, 1, undefined], 2]);
});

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

/** What the preprocessor leaves of the shader. The parts that go out hold one line each and nothing nested. */
const left = (m: T.Material) => {
  const on: boolean[] = [];
  return text(m).all.split("\n").filter((line) => {
    const is = /^\s*#ifdef (FG_NO_\w+|FG_CHEAP_CLOSE)\s*$/.exec(line);
    if (is) { on.push(m.defines?.[is[1]!] !== undefined); return false; }
    if (on.length && /^\s*#else\s*$/.test(line)) { on.push(!on.pop()!); return false; }
    if (on.length && /^\s*#endif\s*$/.test(line)) { on.pop(); return false; }
    return on.every(Boolean);
  }).join("\n");
};

function furnished(ask?: (it: { b: Blockout; coatings: Blockout["coatings"]; probe: LocalReflection }) => void) {
  const b = new Blockout(new T.Scene(), new T.Group(), groundMaterial()), { coatings } = b, probe = (coatings.reflection = new LocalReflection());
  const walls = [(b as unknown as { boxes: T.Mesh }).boxes.material as T.Material, b.sketches.mesh.material as T.Material];
  b.apply(checked(roomScene()).studio!);
  coatings.shade.rooms.enabled = true;
  b.measure(false);
  ask?.({ b, coatings, probe });
  return { coatings, probe, walls, programs: coatings.shade.programs };
}

it("leaves out of a wall's first program what its place has no use for, and only that", () => {
  const mirrors = ["uniform bool roomReady;", "uniform bool roomAuto,roomJoin;", "uniform bool fgRoomCapture;"], maps = ["uniform vec4 fgPack;"], lines = ["uniform float showGuides;"], all = [...mirrors, ...maps, ...lines];
  const kept = (ask?: Parameters<typeof furnished>[0]) => furnished(ask).walls.map((m) => all.filter((what) => left(m).includes(what)));
  expect(kept()).toEqual([[], []]);
  expect(kept(({ coatings }) => { coatings.shade.rooms.reflections = true; })).toEqual([mirrors, mirrors]);
  expect(kept(({ probe }) => probe.schedule({ kind: "Probe", x: 0, y: 0, z: 0, w: 1000, h: 1000, d: 1000 } as never))).toEqual([mirrors, mirrors]);
  expect(kept(({ coatings }) => { coatings.maps.set({ slot: "gray", repeat: 1000, mix: 100, maps: { Color: btoa("\x80".repeat(3072)) } } as never); coatings.shade.programs.touch(); })).toEqual([maps, maps]);
  expect(kept(({ b }) => b.measure(true))).toEqual([lines, lines]);
});

it("hands a wall the numbers of what was left out too, as three.js keeps them when it goes back", () => {
  const { coatings, walls } = furnished(), without = walls.map((m) => text(m).uniforms);
  coatings.shade.rooms.reflections = true;
  walls.forEach((m, i) => expect(text(m).uniforms).toEqual(without[i]));
});

it("lets a room take its picture only once the walls can show it, so that it comes up gently and not at once", () => {
  const { coatings, probe, programs } = furnished(), { rooms } = coatings.shade;
  programs.compiled();
  Object.defineProperty(rooms, "reflectionJob", { value: { interior: {} } });
  const b = { coatings, state: {} } as unknown as Blockout;
  coatings.shade.contacts.sources.push({} as never);
  rooms.reflections = true;
  const room = () => probe.room({} as T.WebGLRenderer, new T.Group(), b, .016, () => []);
  room();
  expect([programs.settled, probe.auto]).toEqual([false, undefined]);
  programs.now();
  expect(programs.settled).toBe(true);
  // Now it begins. What it draws with isn't here.
  expect(room).toThrow();
  expect(probe.auto).toBeDefined();
});

it("keeps the planning lines in the programs once they were drawn, however often somebody walks through what they build", () => {
  const want = { rooms: false, probes: false, noLines: true, noMaps: true }, programs = new LightPrograms(() => ({ ...want })), m = programs.own(new T.MeshLambertMaterial(), "noLines", "noMaps");
  expect(m.defines).toEqual({ FG_NO_LINES: 1, FG_NO_MAPS: 1 });
  want.noLines = want.noMaps = false; programs.touch(); programs.compiled();
  expect(m.defines).toBeUndefined();
  want.noLines = true;
  expect(programs.settled).toBe(true);
  want.noMaps = true;
  expect(programs.settled).toBe(false);
});

it("makes only those anew that the change is for", async () => {
  const s = stage(), wall = s.wall(), glass = s.programs.own(new T.MeshLambertMaterial(), "rooms"), lined = s.programs.own(new T.MeshLambertMaterial(), "rooms", "noMaps");
  for (const m of [glass, lined]) { s.scene.add(new T.Mesh(new T.BoxGeometry(), m)); await s.renderer.compileAsync(new T.Mesh(undefined, m), s.view.camera); }
  s.compiled.length = 0;
  s.programs.compiled();
  const versions = [wall, glass].map((m) => m.version);
  Object.assign(s.want, { noMaps: true });
  await s.picture(30);
  expect(lined.defines).toEqual({ FG_NO_MAPS: 1 });
  expect(s.compiled).toHaveLength(1);
  expect([wall, glass].map((m) => m.version)).toEqual(versions);
});
