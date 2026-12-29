import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => { (globalThis as Record<string, unknown>).__particles = true; });
import { controls } from "../src/effect-editor.js";
import { Particles } from "../src/particles.js";
import { styleOf } from "../src/effect-style.js";
import { site } from "../src/fx-data.js";
import { effectAxes } from "../src/transform-selection.js";
import { commands, type Answer } from "../src/workshop.js";
import * as T from "three";
import { made } from "./workshop-page.js";

// What an agent does with particle effects (effect-list.ts, effect-commands.ts): the same as a person at the panel, one Undo each.
function bench() {
  const b = made();
  let id = 0;
  const effect = (...steps: object[]) => b.run("effect", { id: "e" + ++id, steps }) as Promise<Answer & { effects: { effect: string; name: string }[]; placed: { placed: string }[] }>;
  return { ...b, effect, list: () => b.run("effects") as Promise<Answer & { own: { effect: string; name: string }[]; placed: { placed: string; effect: string; x: number; z: number; turn?: number }[] }> };
}

afterEach(() => { vi.restoreAllMocks(); });
it("offers every setting of the panel, in the unit the panel shows", () => {
  const list = commands.find((c) => c.name === "effect")!, set = list.inputSchema.properties!.steps.items!.properties!.set.properties!;
  expect(Object.keys(set).sort()).toEqual(controls.map((c) => c.id).sort());
  expect(set.life).toMatchObject({ minimum: 0.1, maximum: 20 });
  expect(JSON.stringify(list)).not.toMatch(/colour|price|share|library/i);
});

it("changes the fire's color and height, and one Undo brings each back", async () => {
  const b = bench();
  expect(await b.effect({ do: "set", effect: "Fire", set: { tint: "#2060ff" } })).toMatchObject({ ok: true });
  expect(await b.effect({ do: "set", effect: "Fire", set: { speed: 5, life: 1.2 } })).toMatchObject({ ok: true });
  const fire = () => styleOf(b.state().paint?.effects, "Fire").layers[0];
  expect(fire()).toMatchObject({ tint: 0x2060ff, speed: 5000, life: 1200 });
  b.undo();
  expect(fire()).toMatchObject({ tint: 0x2060ff, speed: styleOf(undefined, "Fire").layers[0].speed });
  b.undo();
  expect(b.state().paint?.effects?.recipes).toBeUndefined();
});

it("makes an effect, places, paints, moves, turns, copies and deletes it, and says what is there", async () => {
  // Its number is drawn by chance. Here the lowest free one, which is the hardest case.
  vi.spyOn(Math, "random").mockReturnValue(0);
  const b = bench();
  const first = await b.effect({ do: "make", name: "Marsh light" }, { do: "set", effect: "Marsh light", set: { shape: "Box", area: 2, glow: 80, "light.power": 20 } }, { do: "place", effect: "Marsh light", x: 2, z: 3 });
  expect(first).toMatchObject({ ok: true, effects: [{ effect: "own-1", name: "Marsh light" }] });
  const { placed } = first.placed[0];
  expect(b.state().effects).toMatchObject([{ kind: "Emitter", own: 1, x: 2000, z: 3000 }]);
  expect(await b.effect({ do: "move", placed, x: 5, turn: 90 })).toMatchObject({ ok: true });
  expect((await b.list()).placed).toMatchObject([{ placed, effect: "own-1", name: "Marsh light", x: 5, z: 3, turn: 90 }]);
  await b.effect({ do: "copy_placed", placed, x: 8, z: 3 });
  const patch = await b.effect({ do: "paint", effect: "Marsh light", path: [[0, 0], [4, 0]], wide: 1 });
  expect(b.state().effects).toHaveLength(3);
  expect(b.state().effects![2]).toMatchObject({ kind: "Paint", own: 1, w: 1000 });
  expect(b.state().effects![2].path!.at(-1)).toEqual([4000, expect.any(Number), 0]);
  await b.effect({ do: "delete_placed", placed });
  // The others keep the names they had.
  expect((await b.list()).placed.map((p) => p.placed)).toContain(patch.placed[0].placed);
  await b.effect({ do: "delete", effect: "own-1" });
  expect(b.state().effects!.every((e) => e.own === undefined)).toBe(true);
  b.undo();
  expect(b.state().effects!.every((e) => e.own === 1)).toBe(true);
  expect(b.state().paint!.effects!.own).toHaveLength(1);
});

it("takes a ready-made effect into the world once, however often it is placed", async () => {
  const b = bench();
  await b.effect({ do: "place", effect: "Snow", x: 0, z: 0 });
  await b.effect({ do: "place", effect: "snow", x: 4, z: 0 });
  expect(b.state().paint!.effects!.own!.map((e) => e.name)).toEqual(["Snow 2"]);
  expect(await b.run("effects", { effect: "Snow 2" })).toMatchObject({ ok: true, effect: "own-1", placed: 2, layers: [{ name: "Flakes" }, { name: "Fine snow" }], headset: { level: "Fine" } });
});

it("does all the steps or none, and says which one can't be done", async () => {
  const b = bench(), was = b.state();
  expect(await b.effect({ do: "make", name: "One" }, { do: "set", effect: "One", set: { sway: 40 } })).toMatchObject({ ok: false, step: 1, nothingChanged: true, error: expect.stringContaining("sway") });
  expect(await b.effect({ do: "place", effect: "Fire", x: 0, z: 0, turn: 30 })).toMatchObject({ ok: false, step: 0, error: expect.stringContaining("all round") });
  expect(await b.effect({ do: "delete", effect: "Fire" })).toMatchObject({ ok: false });
  expect(await b.effect({ do: "set", effect: "Fire", set: { opacity: 300 } })).toMatchObject({ ok: false, error: expect.stringContaining("0 to 100") });
  expect(await b.run("effect", { try: true, steps: [{ do: "make", name: "Only asked" }] })).toMatchObject({ ok: true, try: true });
  expect(b.state()).toEqual(was);
});

it("turns an effect of the world's own, and leaves the built-in ones as they were", () => {
  expect(effectAxes(site("Emitter"))).toBe("xyz");
  expect(effectAxes({ ...site("Emitter"), own: 1 })).toBe("xyzr");
  const batch = new Particles(), at = new T.Vector3(), layer = { ...styleOf(undefined, "Smoke").layers[0], shape: "Point" as const, aim: 90, speed: 2000, spread: 0, drag: 0, varySpeed: 0, wind: 0, gravity: 0 };
  const flown = (turn: number) => { batch.reset(); batch.add(layer, at, undefined, 1, 5, at, 1, 1, turn); for (let i = 0; i < 30; i++) batch.tick(1 / 60, 0, 0); return new T.Vector3().fromBufferAttribute(batch.mesh.geometry.getAttribute("centerFX") as T.BufferAttribute, 0); };
  const ahead = flown(0), aside = flown(Math.PI / 2);
  expect(ahead.length()).toBeGreaterThan(0.05);
  expect(aside.distanceTo(new T.Vector3(ahead.z, ahead.y, -ahead.x))).toBeLessThan(1e-5);
});
