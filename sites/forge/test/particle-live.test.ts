// What a second look at the particle panel mended, with the panel open: test/particles-joined.test.ts has the format and co-op.
import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import { original } from "../src/catalog.js";
import { apply } from "../src/effect-commands.js";
import { EffectEditor, empty, withOwn } from "../src/effect-editor.js";
import { starters } from "../src/effect-starters.js";
import { styleOf } from "../src/effect-style.js";
import { floors, layerNumbers, looks, shapes } from "../src/effect-fields.js";
import { effectTools } from "../src/fx-tools.js";
import { preset, site, type OwnEffect, type Site } from "../src/fx-data.js";
import { particleEditor } from "../src/particle-switch.js";
import { heightOf, ParticleStage } from "../src/particle-stage.js";
import { particleTools } from "../src/particle-tool.js";
import { LocalReflection } from "../src/local-reflection.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { toolRail } from "../src/tool-rail.js";
import { forge } from "./particle-fixture.js";
import { smallPage } from "./small-dom.js";

const mist: OwnEffect = { ...empty, id: 1, name: "Mist" }, candle = starters.find((s) => s.name === "Candle")!;
const world = (own: OwnEffect[] = [], effects: Site[] = [], recipes?: object): Studio => ({ ...studio(), effects, paint: { ...original, effects: { ...(own.length ? { own } : {}), ...(recipes ? { recipes } : {}) } } });
/** An editor whose world changes only when the host in co-op says so. */
function together(from = world()) {
  let s = from;
  const editor = new EffectEditor({ world: () => s, change: async (go) => { const next = structuredClone(s); go(next); await gate; if (!refused) s = next; }, seen() {}, joined: (a, b) => said.push(a + ">" + b) });
  const said: string[] = [];
  let gate: Promise<void> = Promise.resolve(), refused = false;
  return { editor, said, now: () => s, set: (go: (s: Studio) => void) => { s = structuredClone(s); go(s); }, refuse: () => { refused = true; },
    hold() { let open!: () => void; gate = new Promise((r) => { open = r; }); return open; } };
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); particleEditor.open = true; });

it("stays where it is when the world didn't take a new effect, and doesn't open Fire", async () => {
  const t = together(); t.refuse();
  t.editor.open(candle);
  await t.editor.set("rate", 40);
  expect([t.editor.sample?.name, t.editor.name]).toEqual(["Candle", "Candle"]);
  t.editor.open("Smoke");
  await t.editor.make("New effect");
  expect(t.editor.key).toBe("Smoke");
});
it("puts nothing in the hand when a ready-made effect didn't get into the world", async () => {
  const { f } = await forge(), rows: UiAction[] = [];
  vi.spyOn(f, "change").mockResolvedValue(undefined);
  const tool = particleTools(f, { scene: new THREE.Scene(), head: new THREE.Vector3(), controls: { add() {}, say() {} } } as never, (a) => rows.push(a), async (go) => { go(structuredClone(f.blockout.state)); });
  tool.open(candle);
  await tool.place("Emitter");
  expect([tool.shown, f.blockout.tool, f.fx.draft.own]).toEqual([true, null, undefined]);
});
it("keeps what somebody else changed in the same effect meanwhile", async () => {
  const t = together(world([mist, { ...mist, id: 2, name: "Two", also: [{ ...empty, title: "A" }, { ...empty, title: "B" }] }], [], { Fire: preset("Fire") }));
  t.editor.open(1);
  const first = t.editor.set("rate", 55);
  t.set((s) => { s.paint!.effects!.own![0].life = 900; });
  await first;
  expect(t.now().paint!.effects!.own![0]).toMatchObject({ rate: 55, life: 900 });
  t.editor.open(2); t.editor.layer = 1;
  const second = t.editor.set("rate", 44);
  t.set((s) => { s.paint!.effects!.own![1].also![1].life = 800; s.paint!.effects!.own![1].speed = 5; });
  await second;
  expect(t.now().paint!.effects!.own![1]).toMatchObject({ speed: 5, also: [{ rate: 44, life: empty.life }, { rate: empty.rate, life: 800 }] });
  t.editor.open("Fire");
  const third = t.editor.set("light.power", 20);
  t.set((s) => { s.paint!.effects!.recipes!.Fire!.rate = 61; });
  await third;
  const fire = styleOf(t.now().paint!.effects, "Fire");
  expect([fire.layers[0].rate, fire.light?.power, fire.layers.length]).toEqual([61, 20, 3]);
});
it("doesn't trip over an effect that somebody else deleted meanwhile", async () => {
  const t = together(world([mist]));
  t.editor.open(1);
  const late = t.editor.set("rate", 55);
  t.set((s) => { delete s.paint!.effects!.own; });
  await expect(late).resolves.toBeUndefined();
  expect(t.now().paint!.effects!.own).toBeUndefined();
});
it("never gives a new effect the number of one that waits in the hand", async () => {
  // Its number is drawn by chance. Here the lowest free one, which is the hardest case.
  vi.spyOn(Math, "random").mockReturnValue(0);
  const s = world(), editor = new EffectEditor({ world: () => s, change: async (go) => go(s), seen() {}, inHand: () => 1 });
  await editor.make("Glow");
  expect(s.paint!.effects!.own!.map((e) => e.id)).toEqual([2]);
  expect(withOwn({ own: [mist] }, undefined, [], undefined, 1)!.own![0].id).toBe(2);
  const made = await apply(world(), [{ do: "make", name: "Glow" }], () => 0, () => "", (id) => "own-" + id, () => {}, undefined, 1);
  expect(made.studio.paint!.effects!.own![0].id).toBe(2);
});
it("places the nearest built-in effect once Undo took away the one in the hand", async () => {
  const { f } = await forge();
  await f.change(world([mist]));
  f.fx.draft = { ...site("Emitter"), burst: "Embers", own: 1 };
  expect(f.fx.place(new THREE.Vector3())!.at(-1)!.own).toBe(1);
  await f.undo();
  expect(f.fx.place(new THREE.Vector3())!.at(-1)).not.toHaveProperty("own");
});
it("gives what a maker makes of a ready-made effect a name of its own, and says so once", async () => {
  // Its number is drawn by chance. Here the lowest free one, which is the hardest case.
  vi.spyOn(Math, "random").mockReturnValue(0);
  const t = together();
  t.editor.open(candle);
  await t.editor.set("rate", 40); await t.editor.set("life", 700);
  expect([t.editor.name, t.said]).toEqual(["Candle 2", ["Candle>Candle 2"]]);
  const steps = [{ do: "set", effect: "Candle", set: { rate: 40 } }, { do: "set", effect: "Candle", set: { life: 0.7 } }, { do: "place", effect: "Candle", x: 1, z: 1 }] as const;
  const made = await apply(world(), steps as never, () => 0, () => "", (id) => "own-" + id, () => {});
  expect(made.studio.paint!.effects!.own!.map((e) => [e.name, e.rate, e.life])).toEqual([["Candle 2", 40, 700]]);
  expect(made.studio.effects![0].own).toBe(1);
});
it("starts a new effect as something to look at: a cloud that glows, not a thin line", () => {
  const [l] = styleOf({ own: [mist] }, { burst: "Smoke", own: 1 }).layers;
  expect(l.shape).not.toBe("Point");
  expect(l.area).toBeGreaterThan(200);
  expect(l.tint).not.toBe(l.fade);
  expect(l.rate * l.life / 1000).toBeGreaterThan(40);
});

const at = (x: number, z: number, more: Partial<Site> = {}): Site => ({ ...site("Emitter"), x, y: 0, z, ...more });
const ray = (from: [number, number, number], to: [number, number, number]) => new THREE.Ray(new THREE.Vector3(...from), new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).normalize());
it("finds the placed effect that is pointed at", async () => {
  const { f } = await forge();
  await f.change(world([], [at(0, 0), at(2000, 0), { ...site("Paint"), x: 0, y: 0, z: 3000, path: [[2000, 0, 0]] }, { ...site("Lamp"), x: 0, y: 0, z: -3000 }]));
  const eye: [number, number, number] = [0, 1.6, 6];
  expect(f.fx.pick(ray(eye, [0, 0.1, 0]))).toBe(0);
  expect(f.fx.pick(ray(eye, [2, 0.4, 0]))).toBe(1);
  expect(f.fx.pick(ray([1, 3, 3], [1, 0, 3]))).toBe(2);
  expect(f.fx.pick(ray(eye, [-2, 0, 0]))).toBe(-1);
  // A patch that lies in front of a fire doesn't hide it.
  await f.change(world([], [at(0, 0), { ...site("Paint"), x: -1000, y: 0, z: 500, path: [[2000, 0, 0]] }]));
  expect(f.fx.pick(ray(eye, [0, 0.1, 0]))).toBe(0);
  await f.undo();
  expect(f.fx.pick(ray([0, 3, -3], [0, 0, -3]))).toBe(-1);
  // Behind a wall it isn't there to press.
  expect(f.fx.pick(ray(eye, [0, 0.1, 0]), new THREE.Vector3(0, 1.2, 4))).toBe(-1);
});
it("takes a placed effect in hand with a press on it, with Select and while another one is out", async () => {
  const { f } = await forge();
  await f.change(world([], [at(0, 0), at(2000, 0)]));
  effectTools(f, { add() {}, say() {} } as never, () => {}, async () => {});
  const press = (x: number, z: number) => { f.hit(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0)); return (f as unknown as { takeEffect(at: THREE.Vector3 | null): boolean }).takeEffect(new THREE.Vector3(x, 0, z)); };
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  f.setMode("off", "select");
  expect(press(1, 0)).toBe(false);
  expect(press(2, 0)).toBe(true);
  expect([f.blockout.tool, f.fx.selected, f.panel]).toEqual(["effect", 1, "entities"]);
  expect(press(0, 0)).toBe(true);
  expect(f.fx.selected).toBe(0);
  // A stroke of a new patch may begin beside a fire.
  f.fx.selected = -1; f.fx.draft = site("Paint");
  expect(press(0, 0)).toBe(false);
  f.setMode("raise" as never);
  expect(press(0, 0)).toBe(false);
});
it("shows the few settings of the effect first, and all the other tools behind one row", async () => {
  const { f } = await forge(), rows: UiAction[] = [];
  await f.change(world([mist], [at(0, 0, { burst: "Embers", own: 1 })]));
  effectTools(f, { add() {}, say() {} } as never, (a) => rows.push(a), async () => {});
  const words = (a: UiAction) => typeof a.label === "function" ? a.label() : a.label, seen = () => rows.filter((a) => !a.hidden?.()).map((a) => a.id.slice(6));
  f.fx.choose!(0);
  expect(seen()).toEqual(["", "item", "edit-effect", "copy", "remove", "yaw", "burst", "mode", "more"]);
  expect(words(rows.find((a) => a.id === "fg-fx-edit-effect")!)).toBe("Edit Mist ›");
  await rows.find((a) => a.id === "fg-fx-more")!.act();
  expect(seen().length).toBeGreaterThan(25);
  f.fx.choose!(-1);
  expect(seen()).not.toContain("new-Lamp");
  await rows.find((a) => a.id === "fg-fx")!.act();
  expect(seen()).toContain("new-Lamp");
});
it("a closed build never offers a color of the built-in effect on one of the maker's own", async () => {
  particleEditor.open = false;
  const { f } = await forge(), rows: UiAction[] = [];
  await f.change(world([mist], [at(0, 0, { burst: "Embers", own: 1 }), at(900, 0)]));
  effectTools(f, { add() {}, say() {} } as never, (a) => rows.push(a), async () => {});
  await rows.find((a) => a.id === "fg-fx")!.act();
  await rows.find((a) => a.id === "fg-fx-tab-Particles")!.act();
  const color = rows.find((a) => a.id === "fg-fx-color-start")!;
  f.fx.selected = 0; expect(color.hidden!()).toBe(true);
  f.fx.selected = 1; expect(color.hidden!()).toBe(false);
});
it("makes the pictures of a painted patch ready too, before it is seen", async () => {
  const { f } = await forge(), ready = vi.spyOn(f.fx.batch, "expect");
  await f.change(world([], [{ ...site("Paint"), burst: "Steam" }]));
  expect(ready).toHaveBeenCalled();
});
it("keeps Particles in sight at the foot of the tools, whatever is folded", () => {
  const page = smallPage();
  for (const [k, v] of Object.entries(page.globals)) vi.stubGlobal(k, v);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const rail = document.createElement("div"), buttons = new Map<string, HTMLElement>();
  toolRail(rail, (key) => { if (!buttons.has(key)) buttons.set(key, document.createElement("button")); return buttons.get(key)!; }, () => 500);
  const last = [...(rail as unknown as { children: { children: unknown[] }[] }).children].at(-1)!;
  expect([...last.children]).toEqual([buttons.get("Particles"), buttons.get("Settings")]);
});
it("plays a stranger's effects at the ends of every range, in numbers that can be drawn and without holding up the page", async () => {
  let seed = 9;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647, end = <T,>(all: readonly T[]) => all[Math.floor(random() * all.length)];
  const old = { rate: [1, 576], life: [100, 20000], speed: [0, 8000], spread: [0, 100], gravity: [-16, 16], drag: [0, 100], wind: [0, 100], start: [5, 1200], end: [0, 1200], opacity: [0, 100], seed: [0, 255], tint: [0, 0xffffff], fade: [0, 0xffffff] };
  const layer = (at: (range: readonly number[]) => number) => ({ ...empty, ...Object.fromEntries([...Object.entries(old), ...Object.entries(layerNumbers)].map(([k, range]) => [k, at(range)])), shape: end(shapes), look: end(looks), floor: end(floors) });
  const kinds = [() => layer((r) => r[0]), () => layer((r) => r[1]), ...Array.from({ length: 6 }, () => () => layer((r) => r[Math.floor(random() * 2)]))];
  const { f } = await forge(), camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 3); camera.updateMatrixWorld();
  let most = 0;
  for (const kind of kinds) {
    const own = Array.from({ length: 6 }, (_, i) => ({ ...kind(), id: i + 1, name: "E" + i, also: Array.from({ length: 5 }, kind) })) as unknown as OwnEffect[];
    await f.change(world(own, Array.from({ length: 24 }, (_, i) => (i % 3 ? at(i * 300 - 3600, 0, { own: 1 + (i % 6) }) : { ...site("Paint"), own: 1 + (i % 6), x: i * 300 - 3600, y: 0, z: 0, w: 32000, path: Array.from({ length: 80 }, (_, k) => [k * 100, 0, k % 2 * 200]) }))));
    const g = f.fx.batch.mesh.geometry, from = performance.now();
    for (let i = 0; i < 150; i++) f.fx.tick(1 / 30, null, camera.position, false, false, () => false, undefined, camera);
    expect((performance.now() - from) / 150).toBeLessThan(60);
    expect([f.fx.list.length, f.recipe().format]).toEqual([24, 48]);
    most = Math.max(most, f.fx.batch.live);
    for (const key of ["centerFX", "pigment", "diameter"]) {
      const a = g.getAttribute(key), part = (a.array as Float32Array).slice(0, f.fx.batch.count * a.itemSize);
      expect(part.every(Number.isFinite), key).toBe(true);
    }
  }
  expect(most).toBeGreaterThan(500);
});
it("steps back from an effect that grows out of the preview, and stays where it is for one that shrinks", () => {
  const stage = new ParticleStage(new LocalReflection()), eye = new THREE.PerspectiveCamera(60, 1.5, 0.05, 100);
  const play = (speed: number) => { stage.play(styleOf({ own: [{ ...mist, speed }] }, { burst: "Smoke", own: 1 })); for (let i = 0; i < 120; i++) stage.tick(1 / 60, eye); stage.place(eye, new THREE.Vector3(), false, { x: 0, y: 0, w: 1, h: 1 }); return stage.root.scale.x; };
  const usual = play(220), fast = play(1500);
  expect(fast).toBeLessThan(usual * 0.6);
  expect(play(220)).toBeCloseTo(fast, 4);
  // A little taller, and it steps back too.
  expect(play(1620)).toBeLessThan(fast * 0.98);
});
it("keeps the tips of a fire in the picture, however fast it burns", () => {
  const eye = new THREE.PerspectiveCamera(60, 1.5, 0.05, 100);
  for (const speed of [1400, 2000, 3420, 6000]) {
    const stage = new ParticleStage(new LocalReflection()), style = styleOf({ recipes: { Fire: { ...preset("Fire"), speed } } }, { burst: "Fire" }), tips: number[] = [];
    stage.play(style);
    const { slots } = stage.batch as unknown as { slots: { p: THREE.Vector3; age: number; ttl: number }[] };
    for (let i = 0; i < 1000; i++) {
      stage.tick(1 / 60, eye);
      if (i > 300) tips.push(Math.max(...slots.slice(0, stage.batch.live).filter((s) => s.age >= 0 && s.age < s.ttl * 0.92).map((s) => s.p.y)) / heightOf(style));
    }
    tips.sort((a, b) => a - b);
    expect(tips[Math.floor(tips.length * 0.9)]!, "at " + speed).toBeLessThan(1);
  }
});
