// What a headset's graphics chip can't do: too few numbers from a wall's corners to its pixels, and a program that it turns down.
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { newRecipe } from "../src/voxel/recipe.js";

vi.hoisted(() => {
  vi.stubGlobal("__roomFittings", true);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 9 }) : () => pen), set: () => true });
  Object.assign(globalThis, { document: { hidden: true, baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) } });
});
const { Forge } = await import("../src/forge.js"), { cornersCarry, pixelWork } = await import("../src/pixel-work.js"), { closeFull, closeRows } = await import("../src/close-room-stop.js");
afterEach(() => cornersCarry(undefined));

function forge(maxVaryings?: number) {
  const say = vi.fn(), rows: { id: string; label: string | (() => string); on?: () => boolean }[] = [];
  const kit = { scene: new THREE.Scene(), head: new THREE.Vector3(0, 1.65, 0), audio: { context: { state: "suspended" } }, editView: (go: () => void) => go(), ...(maxVaryings && { drawnWith: { renderer: { capabilities: { maxVaryings } } } }),
    sign: () => new THREE.Sprite(), controls: { say, add: (...all: typeof rows) => void rows.push(...all), means: () => ({ done() {} }) }, sound() {}, note() {} };
  return { f: new Forge(kit as never, newRecipe(1)), kit, say, row: (id: string) => { const r = rows.find((r) => r.id === id)!; return typeof r.label === "string" ? r.label : r.label(); } };
}

it("asks the device how much its corners can hand on before it makes the first wall", () => {
  for (const [vectors, so] of [[31, true], [15, false], [undefined, false]] as const) {
    cornersCarry(so ? undefined : 31);
    const { f } = forge(vectors), shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    expect([pixelWork.finishRows, pixelWork.lampRows]).toEqual([so, so]);
    (f.blockout.sketches.mesh.material as THREE.Material).onBeforeCompile(shader as never, undefined as never);
    expect(shader.fragmentShader.includes("flat varying vec4 coatKnobs")).toBe(so);
  }
}, 30000);

it("shows on every row that a part is off which the chip turned down", () => {
  const { f, kit, say, row } = forge(), { coatings, guides } = f.blockout, { rooms, programs } = coatings.shade;
  const stop = closeRows(kit as never, f, () => undefined, { ...closeFull, mirror: "full" });
  rooms.reflections = rooms.enabled = rooms.bounce = true; guides.value = 1; f.previewMode.lighting = "indirect" as never;
  expect([row("fg-close-mirror"), row("fg-close-quality")]).toEqual(["Wet floor and glaze · Room and lamps", "Wall shading · Full"]);
  coatings.fine!.things = true;
  for (const heard of programs.declined) heard(["noMirrors", "cheapClose", "noLines", "rooms", "probes", "paint", "metal"]);
  expect([coatings.fine!.things, row("fg-things")]).toEqual([false, "Fine detail on things · Off"]);
  expect([row("fg-close-mirror"), row("fg-close-quality")]).toEqual(["Wet floor and glaze · Off", "Wall shading · Cheaper"]);
  expect([rooms.reflections, rooms.enabled, rooms.bounce, guides.value, coatings.shade.probes.asked, stop.comes.cheaper]).toEqual([false, false, false, 0, false, true]);
  expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/^This device's graphics chip can't draw this here: reflections of the room, .*It stays off\.$/));
}, 30000);
