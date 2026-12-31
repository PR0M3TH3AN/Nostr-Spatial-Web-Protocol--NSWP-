// The guard bunker's light in rooms going off, on and off again, with its damaged walls, their close-up detail and the evening in the picture.
//
// What broke there once: a material that doesn't say it wants that light (LightPrograms.own) stays without it, a program without it that calls the
// light's functions isn't built at all, and one that three.js comes back to keeps the inputs of the program that was built last.
import { readFileSync } from "node:fs";
import * as T from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { damageShape } from "../src/damage-shapes.js";

// Match place-switches before any static import freezes the Studio limits.
vi.hoisted(() => {
  for (const key of ["__forgeLibrary", "__readSurveyVan", "__surveyVan"]) vi.stubGlobal(key, true);
});

type Shader = T.WebGLProgramParametersWithUniforms;
type Shown = { who: string; m: T.Material };
let b: import("../src/blockout.js").Blockout, room: import("../src/close-room-stop.js").CloseRoom, group: T.Group, full: import("../src/close-room-stop.js").CloseSetup, none: typeof full, row: import("nswp-sdk/ui").UiAction;

beforeAll(async () => {
  vi.stubGlobal("__questTour", true); vi.stubGlobal("__roomFittings", true);
  vi.stubGlobal("location", { pathname: "/", search: "?tour=guard", href: "https://forge.invalid/?tour=guard" });
  const scene = await (await import("../bake-place-scene.js")).guardScene();
  b = scene.b; group = scene.model;
  const { CloseRoom, closeFull, closeNone } = await import("../src/close-room-stop.js"), { RoomAtmosphere } = await import("../src/room-atmosphere.js");
  [full, none] = [closeFull, closeNone];
  // As the stop does it (quest-stops.ts): the finished light comes, is shown, and the walls ask what they are to carry.
  const { place } = b.coatings.shade.rooms;
  const { gather, readPlace } = await import("../src/place-file.js");
  place.add(gather(await readPlace(readFileSync(new URL("../places/guard-evening.light", import.meta.url)))));
  b.placeLit = place.show("evening");
  // The workshop's, in the page.
  b.coatings.reflection ??= new (await import("../src/local-reflection.js")).LocalReflection();
  room = new CloseRoom(group, b, (list) => Promise.resolve(list.map(damageShape)));
  const fine = b.coatings.fine!;
  // As if its sheets had come: no worker here.
  fine.uniforms.fineSheet.value = new T.DataArrayTexture(new Uint8Array(4), 1, 1, 1); fine.close.uniforms.closeSheets.value = true;
  (fine as unknown as { enabled: boolean }).enabled = true;
  room.apply(full);
  await new Promise((r) => setTimeout(r));
  // The wet floor comes into the room when it is first asked for, and is there from then on.
  room.apply({ ...full, mirror: "light" });
  room.apply(full);
  room.under(new RoomAtmosphere(group, b, { root: new T.Group(), models: scene.models } as never));
  row = (await import("../src/room-light-row.js")).roomLightRow(b, "travel");
}, 120000);
afterAll(() => { vi.unstubAllGlobals(); });

/** Every material that is drawn in the bunker, once. */
function drawn() {
  const all = new Map<T.Material, string>();
  group.traverse((o) => { for (const m of [(o as T.Mesh).material ?? []].flat()) if (!all.has(m)) all.set(m, `${o.name || o.type} ${m.type}`); });
  return [...all].map(([m, who]): Shown => ({ who, m }));
}
/** Without what our own flags leave out. Any other condition keeps all of its branches. */
function chosen(text: string, given: object) {
  const set = new Set(Object.keys(given)), stack: { mine: boolean; on: boolean; had: boolean }[] = [], out: string[] = [];
  for (const line of text.split("\n")) {
    const [, word, rest = ""] = line.match(/^\s*#\s*(\w+)(.*)/) ?? [], live = stack.every((x) => x.on), flag = rest.match(/\bFG_\w+/)?.[0], is = !!flag && set.has(flag) !== (word === "ifndef" || /!\s*defined/.test(rest));
    if (word?.startsWith("if")) stack.push(flag && !/&&|\|\|/.test(rest) ? { mine: true, on: is, had: is } : { mine: false, on: true, had: false });
    else if (word === "endif") stack.pop();
    else if (word === "else" || word === "elif") { const top = stack.at(-1)!; if (top.mine) { top.on = !top.had && (word === "else" || !flag || is); top.had ||= top.on; } }
    else if (live) { if (word === "define") set.add(rest.trim().split(/\W/)[0]!); out.push(line); }
  }
  return out.join("\n");
}
/** Its shader as three.js would build it, with the inputs that go with it. */
function made({ m }: Shown) {
  const lib = m instanceof T.ShaderMaterial ? { vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: m.uniforms }
    : { ...(m instanceof T.MeshPhysicalMaterial || m instanceof T.MeshStandardMaterial ? T.ShaderLib.physical : m instanceof T.MeshPhongMaterial ? T.ShaderLib.phong : m instanceof T.MeshBasicMaterial ? T.ShaderLib.basic : m instanceof T.LineBasicMaterial ? T.ShaderLib.basic : m instanceof T.PointsMaterial ? T.ShaderLib.points : T.ShaderLib.lambert) };
  const s = { ...lib, uniforms: { ...lib.uniforms }, defines: m.defines } as Shader;
  m.onBeforeCompile(s, {} as T.WebGLRenderer);
  const bare = (text: string) => { let had; do { had = text; text = text.replace(/^[ \t]*#include +<([\w.]+)>/gm, (_, k: keyof typeof T.ShaderChunk) => T.ShaderChunk[k] ?? ""); } while (text !== had); return chosen(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ""), m.defines ?? {}); };
  return { vertex: bare(s.vertexShader), fragment: bare(s.fragmentShader), inputs: new Set(Object.keys(s.uniforms)), lit: m.defines?.FG_ROOMS !== undefined };
}
const own = /^(fg|close|dmg|fine|coat|room|wet|beam|pool)[A-Z]/;
const asked = (text: string) => [...text.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+([^;]+);/g)].flatMap((x) => x[1]!.split(",").map((n) => n.trim().replace(/\s*\[.*/s, ""))).filter((n) => own.test(n));
const missing = (text: string) => [...new Set([...text.matchAll(/\b((?:fg|close|dmg|fine|beam)[A-Z]\w*)\s*\(/g)].map((x) => x[1]!))].filter((f) => !new RegExp(`(?:\\b(?:void|bool|int|float|[iu]?vec\\d|mat\\d)\\s+|#define\\s+)${f}\\s*\\(`).test(text));
/** As a switch does it: the rooms' light goes off or on, and the walls ask for their programs anew. Whether the finished light comes along is for the place's file to say. */
const show = (on: boolean) => { const { rooms, probes, programs } = b.coatings.shade; probes.here = false; rooms.enabled = rooms.bounce = on; programs.now(); };

it("lights the damage and the close-up walls whenever it lights the walls, and only calls the light where it is there", () => {
  const damage = ["forge-damage", "forge-damage-far"].map((n) => ({ who: n, m: (group.getObjectByName(n) as T.Mesh).material as T.Material })), all = drawn(), wall = { who: "walls", m: ((b as unknown as { boxes: T.Mesh }).boxes.material) as T.Material };
  for (const name of ["forge-damage", "forge-damage-far", "forge-damage-dust", "forge-damage-lid", "forge-wet-floor", "forge-light-pool"]) expect(all.some(({ who }) => who.startsWith(name + " ")), name).toBe(true);
  expect(all.length).toBeGreaterThan(15);
  for (const lit of [false, true, false, true]) {
    show(lit);
    for (const one of [wall, ...damage]) {
      const { vertex, fragment, lit: is } = made(one);
      expect(is, one.who).toBe(lit);
      expect(/#define FG_PLACE\b/.test(fragment), one.who).toBe(lit);
      expect(/closeCone/.test(fragment), one.who).toBe(true);
      expect(/fgSharePlane\(/.test(vertex), one.who).toBe(lit);
    }
    for (const one of all) for (const stage of ["vertex", "fragment"] as const) expect(missing(made(one)[stage]), `${one.who}, ${stage}, light ${lit ? "on" : "off"}`).toEqual([]);
  }
});

it("hands each material in the bunker what it asks for, whichever of its programs was built last", () => {
  const all = drawn();
  for (const close of [full, none]) {
    room.apply(close);
    show(false);
    const off = all.map(made);
    show(true);
    const on = all.map(made);
    all.forEach(({ who }, i) => {
      for (const program of [off[i]!, on[i]!]) for (const last of [off[i]!, on[i]!])
        expect(asked(program.vertex + program.fragment).filter((n) => !last.inputs.has(n)), `${who}, light ${program.lit ? "on" : "off"}, built last with it ${last.lit ? "on" : "off"}`).toEqual([]);
    });
  }
  room.apply(full);
});

it("offers no switch for that light where there is no other", () => {
  const hidden = () => (row.hidden as () => boolean)(), { rooms } = b.coatings.shade;
  b.placeLit = true;
  expect(hidden()).toBe(true);
  // Any other place with its finished light is the same, and says so by itself. Without that light the switch is there.
  b.placeLit = false;
  expect(hidden()).toBe(true);
  rooms.place.dispose();
  expect(hidden()).toBe(false);
  rooms.enabled = rooms.bounce = true;
  row.act();
  expect([rooms.enabled, rooms.bounce, (row.on as () => boolean)()]).toEqual([false, false, false]);
  row.act();
  expect((row.on as () => boolean)()).toBe(true);
});
