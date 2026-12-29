import { afterEach, expect, it, vi } from "vitest";
import { Group, Vector3 } from "three";
import { Forge } from "../src/forge.js";
import { defaultMotion, motionOf, type Motion } from "../src/motion.js";
import { BedLine, bedWords, swimWords } from "../src/swimming.js";
import { normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { layout, studio } from "../src/voxel/studio.js";

const EYE = 1.6, dt = 1 / 72;
type World = { bed: (x: number) => number; water?: number; motion?: Motion; dive?: number; roof?: number };
/** A shore along x, in metres: the real `follow` and `canStand`, over ground given by a formula. */
function visitor(w: World, o: { xr?: boolean; x?: number } = {}) {
  const r = { ...normalize({ seed: 1 }), studio: { ...studio(), ...(w.motion ? { motion: w.motion } : {}), ...(w.dive ? { dive: w.dive } : {}) } } as Recipe;
  const free = { clear: () => true }, rig = new Vector3(), said: string[] = [], x0 = o.x ?? 0;
  const level = (x: number) => w.water !== undefined && w.bed(x) < w.water ? w.water * 1000 : -Infinity;
  const f = Object.assign(Object.create(Forge.prototype), {
    recipe: () => r, view: {}, group: new Group(), placeSigns() {}, built: true, lastHead: null, lastFoot: null, walkingTarget: null, settle: null,
    vertical: undefined, volumes: { ...free, step() {} }, displays: free, planting: free, touchStroke: 0, rising: false, diving: false, tap: false, hands: [],
    fx: { ...free, platform: () => null }, eyeClear: () => true, clearOfTrees: () => true, clearPreviews() {}, note() {},
    kit: { gamePosition: () => rig, controls: { say: (t: string) => said.push(t) }, sound() {} },
    blockout: { rescale() {}, stairHeight: () => undefined, bodyClear: () => true, water: { waterLevel: (x: number) => level(x / 1000), surfaceLevel: (x: number) => level(x / 1000) + 200 * Math.sin(x) } },
    footing: (_r: Recipe, x: number, _z: number, from: number) => { const y = w.bed(x); return w.roof !== undefined && from >= w.roof ? w.roof : y <= from ? y : null; },
    groundOffset: w.bed(x0),
  });
  for (const [k, v] of Object.entries({ playing: true, inXR: !!o.xr, rightHand: 0, switching: false, usingPrimary: false })) Object.defineProperty(f, k, { value: v, configurable: true });
  f.vertical = new (class { speed = 0; })();
  const head = new Vector3(x0, EYE, 0); rig.set(x0, 0, 0);
  const frame = (n = 1) => { for (let i = 0; i < n; i++) f.follow(head, dt); };
  return {
    f, said, frame, feet: () => f.groundOffset as number, swimming: () => f.customMotion as boolean, x: () => head.x,
    /** Travel: the world carries them. Returns whether they got there. */
    walk(to: number) { const way = Math.sign(to - head.x); for (let i = 0; i < 5000 && (to - head.x) * way > .001; i++) { const x = head.x + way * Math.min(.03, Math.abs(to - head.x)); if (!f.canStand(x, 0)) { frame(); if (i > 4000) return false; continue; } rig.x += x - head.x; head.x = x; frame(); } return Math.abs(to - head.x) < .01; },
    /** Their own steps, or a lean. */
    lean(to: number) { const n = Math.ceil(Math.abs(to - head.x) / .01), from = head.x; for (let i = 1; i <= n; i++) { head.x = from + (to - from) * i / n; frame(); } },
  };
}
// `follow` needs the real integrator.
const real = async (v: ReturnType<typeof visitor>) => { const { VerticalMotion } = await import("../src/motion.js"); v.f.vertical = new VerticalMotion(); v.frame(3); return v; };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Land at 0, falling 1 in 4 to a bed 3 m down. The water stands at -0.2. */
const shore = { bed: (x: number) => Math.max(-3, Math.min(0, -x / 4)), water: -.2 };

it("is on in every world that says nothing, and nothing is written into its file", () => {
  const text = recipeText({ seed: 3, studio: studio() });
  expect(text).not.toContain("motion");
  expect(motionOf(normalize(JSON.parse(text)).studio)).toEqual({ gravity: 100, buoyancy: 100, swim: true, ground: true });
  expect(recipeText(JSON.parse(text))).toBe(text);
  expect(motionOf(undefined).swim).toBe(true);
});

it("stays off where somebody turned it off, also with everything else as it comes, and where only gravity was changed before", () => {
  const off = layout({ ...studio(), motion: { ...defaultMotion, swim: false } });
  expect(off.motion).toEqual({ gravity: 100, buoyancy: 100, swim: false, ground: true });
  const again = normalize(JSON.parse(recipeText({ seed: 3, studio: off })));
  expect(motionOf(again.studio).swim).toBe(false);
  expect(motionOf({ motion: { gravity: 40, buoyancy: 100, swim: false, ground: true } }).swim).toBe(false);
});

it("leaves the dive game walking on the bed, unless its world says otherwise", () => {
  expect(motionOf({ dive: 4 }).swim).toBe(false);
  expect(motionOf({ dive: 4, motion: defaultMotion }).swim).toBe(true);
});

it("changes nothing on dry land or in water one can stand in", async () => {
  const hills = (x: number) => .4 * Math.sin(x), pool = { bed: (x: number) => hills(x) - (Math.abs(x) < 4 ? .5 : 0), water: -.1 };
  for (const w of [{ bed: hills }, pool]) for (const xr of [false, true]) {
    const on = await real(visitor(w, { xr, x: -9 })), off = await real(visitor({ ...w, motion: { ...defaultMotion, swim: false } }, { xr, x: -9 })), a: number[] = [], b: number[] = [];
    for (let x = -9; x < 9; x += .5) { on.walk(x); off.walk(x); a.push(on.feet()); b.push(off.feet()); expect(on.swimming()).toBe(false); }
    expect(a).toEqual(b);
    expect(on.said).toEqual([]);
  }
});

it("takes over in deep water, floats, and lets go at the shore without a key", async () => {
  for (const xr of [false, true]) {
    const v = await real(visitor(shore, { xr }));
    expect(v.walk(4)).toBe(true);
    expect(v.swimming()).toBe(false);
    expect(v.walk(14)).toBe(true);
    v.frame(300);
    expect(v.swimming()).toBe(true);
    if (xr) expect(v.feet()).toBeCloseTo(-1.4, 1); else expect(Math.abs(v.feet() + 1.4)).toBeLessThan(.3);
    expect(v.walk(0)).toBe(true);
    v.frame(120);
    expect(v.swimming()).toBe(false);
    expect(v.feet()).toBeCloseTo(0, 1);
  }
});

it("comes out over a jetty that stands half a metre over the water, and passes below it when diving", async () => {
  const jetty = { bed: (x: number) => x > 0 ? -3 : .3, water: -.2 };
  const v = await real(visitor(jetty, { x: 3 }));
  v.frame(300);
  expect(v.swimming()).toBe(true);
  expect(v.walk(-1)).toBe(true);
  v.frame(120);
  expect([v.swimming(), Math.round(v.feet() * 10)]).toEqual([false, 3]);
  const deep = await real(visitor(jetty, { x: 3 }));
  deep.frame(200); deep.f.diving = true; deep.frame(200);
  expect(deep.feet()).toBeLessThan(-2.5);
  expect(deep.f.canStand(-.5, 0)).toBe(false);
});

it("turns a fall into deep water into swimming, in a headset too", async () => {
  for (const xr of [false, true]) {
    const v = await real(visitor({ bed: (x) => x > 0 ? -4 : 2, water: -.2 }, { xr, x: -.5 }));
    v.lean(.4);
    v.frame(400);
    expect(v.swimming()).toBe(true);
    expect(v.feet()).toBeGreaterThan(-1.8);
  }
});

it("never answers a headset wearer's own step or lean by lifting them", async () => {
  // Standing where it is just shallow enough, they lean out over deeper water, and back.
  const v = await real(visitor({ bed: (x) => -1.2 - Math.max(0, x) * .4, water: 0 }, { xr: true, x: 0 })), feet = v.feet();
  v.lean(.5); v.frame(200);
  expect(v.swimming()).toBe(false);
  expect(v.feet()).toBeLessThanOrEqual(feet);
  // The stick does start it.
  expect(v.walk(.8)).toBe(true); v.frame(200);
  expect(v.swimming()).toBe(true);
  const w = await real(visitor({ bed: (x) => x < 0 ? .2 : -3, water: 0 }, { xr: true, x: 1 }));
  w.walk(.3); w.frame(200);
  const at = w.feet();
  w.lean(-.1); w.frame(200);
  expect(w.feet()).toBeCloseTo(at, 1);
});

it("doesn't lift anyone in a cellar or a cave below the water", async () => {
  const v = await real(visitor({ bed: () => -4, water: 0, roof: -1 }));
  v.frame(200);
  expect(v.swimming()).toBe(false);
  expect(v.feet()).toBe(-4);
});

it("says once how to go up and down, in the words of what one holds", async () => {
  const v = await real(visitor(shore));
  v.walk(14); v.frame(50); v.walk(0); v.frame(50); v.walk(14); v.frame(50);
  expect(v.said.length).toBeLessThanOrEqual(1);
  expect(swimWords("desk")).toContain("Space");
  expect(swimWords("touch")).toContain("Rise");
  expect(swimWords("headset")).toContain("left grip");
});

/** Somebody in Edit, with a clock and a store of their own, in water 3 m deep unless said otherwise. */
function editor() {
  const kept = new Map<string, string>(), said: string[] = [], hear = new Set<(t: string) => void>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  const controls = { say(t: string) { said.push(t); for (const fn of hear) fn(t); }, onSay(fn: (t: string) => void) { hear.add(fn); return () => void hear.delete(fn); } };
  const e = { said, hear, controls, now: 0, deep: true, seen: true, line: new BedLine(), told: () => kept.size > 0,
    wait(ms: number) { for (let i = 0; i < ms; i += 20) e.line.look(e.now += 20, controls, () => e.deep, () => e.seen); } };
  return e;
}

it("tells an editor in deep water once on this device that Explore is for swimming", () => {
  const e = editor();
  e.wait(500); expect(e.said).toEqual([]);
  e.wait(10_000); expect(e.said).toEqual([bedWords]); expect(e.told()).toBe(true); expect(e.hear.size).toBe(0);
  e.deep = false; e.wait(1000); e.deep = true; e.wait(10_000);
  e.line = new BedLine(); e.wait(10_000);
  expect(e.said).toEqual([bedWords]);
});

it("doesn't count that line as said when another one covered it or the page was hidden", () => {
  for (const spoil of [(e: ReturnType<typeof editor>) => e.controls.say("Saved."), (e: ReturnType<typeof editor>) => { e.seen = false; }]) {
    const e = editor(), lines = () => e.said.filter(t => t === bedWords).length;
    e.wait(1500); expect(lines()).toBe(1);
    spoil(e); e.wait(1000); e.seen = true;
    expect(e.told()).toBe(false);
    e.deep = false; e.wait(1000); e.deep = true; e.wait(10_000);
    expect(lines()).toBe(2); expect(e.told()).toBe(true);
  }
});

it("says that line only in Edit, on foot, in deep water, where swimming is on", async () => {
  const run = async (w: World, o: { playing?: boolean; table?: boolean; card?: boolean } = {}) => {
    const e = editor(), v = await real(visitor(w, { x: 14 }));
    let now = 0; vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("document", { hidden: false, querySelector: (q: string) => o.card && q === "dialog[open]" ? {} : null });
    v.f.kit.controls = e.controls; v.f.bedLine = new BedLine(); v.f.swimming = undefined;
    Object.defineProperty(v.f, "playing", { value: !!o.playing, configurable: true });
    if (o.table) v.f.view = { active: true };
    for (let i = 0; i < 400; i++) { now += 20; v.frame(); }
    expect(v.f.customMotion).toBe(!!o.playing);
    return e.said.includes(bedWords);
  };
  expect(await run(shore)).toBe(true);
  expect(await run(shore, { playing: true })).toBe(false);
  expect(await run(shore, { table: true })).toBe(false);
  // The welcome is still up, as on a phone's first visit.
  expect(await run(shore, { card: true })).toBe(false);
  expect(await run({ ...shore, motion: { ...defaultMotion, swim: false } }).catch(() => "threw")).toBe(false);
  expect(await run({ ...shore, water: -2 })).toBe(false);
  expect(await run({ bed: () => -4, water: 0, roof: -1 })).toBe(false);
});
