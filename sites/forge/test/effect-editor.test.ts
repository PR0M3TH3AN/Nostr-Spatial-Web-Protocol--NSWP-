import { expect, it, vi } from "vitest";
import * as T from "three";
import { Births } from "../src/effect-births.js";
import { Particles } from "../src/particles.js";
import { bursts, preset, readEffects, site, sites, type Effects } from "../src/fx-data.js";
import { hazeNumbers, layerNumbers, lightNumbers } from "../src/effect-fields.js";
import { styleOf, slim, writtenOut, usualLayer } from "../src/effect-style.js";
import { controls, EffectEditor, empty, fromTrack, parts, toTrack, typed, withOwn, type Range } from "../src/effect-editor.js";
import { starters } from "../src/effect-starters.js";
import { costOf } from "../src/effect-cost.js";
import { formatNeeded, normalize, newRecipe, recipeText, FORMAT } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import before from "./effects-before.json" with { type: "json" };
import { play } from "./effects-before.js";

function bench(start: Studio = studio()) {
  let world = start;
  const past: Studio[] = [], seen = vi.fn();
  const editor = new EffectEditor({
    world: () => world, seen,
    change: async (apply) => {
      const next = structuredClone(world);
      apply(next);
      // What the editor saves is what a saved world gives back.
      if (next.paint?.effects) next.paint.effects = readEffects(next.paint.effects);
      past.push(world);
      world = next;
    },
  });
  return { editor, past, get world() { return world; }, undo() { world = past.pop()!; } };
}

it("shows a control for every setting there is, and a setting for every control", () => {
  const shown = controls.map((c) => c.id).sort();
  const layer = [...Object.keys(preset("Fire")), ...Object.keys(layerNumbers), "look", "floor", "mid"];
  const whole = [...Object.keys(lightNumbers).map((k) => "light." + k), ...Object.keys(hazeNumbers).map((k) => "haze." + k), "burns"];
  expect(shown).toEqual([...new Set([...layer, ...whole])].sort());
  expect(new Set(shown).size).toBe(shown.length);
});

it("rebuilds the fire from an empty effect with nothing but the panel's controls", async () => {
  const b = bench(), { editor } = b, fire = styleOf(undefined, "Fire");
  await editor.make("My fire");
  expect(editor.mine[0]).toMatchObject({ name: "My fire", ...slim(empty) });
  let pressed = 0;
  // What a maker does: read each number off the built-in fire and set it on their own.
  const copy = async (ids: string[], from: (id: string) => unknown) => {
    for (const id of ids) {
      const c = controls.find((it) => it.id === id)!, want = from(id) as number | string | undefined;
      if (editor.value(id) === want) continue;
      let value = want;
      if (c.kind === "number") value = typed(c, String((want as number) / c.per));
      if (c.kind === "choice") expect(c.options).toContain(want);
      await editor.set(id, value);
      pressed++;
      expect(editor.value(id), id).toBe(want);
    }
  };
  const inLayer = parts.filter((p) => p.of === "layer").flatMap((p) => p.controls.map((c) => c.id));
  for (const [i, l] of fire.layers.entries()) {
    if (i) await editor.addLayer();
    await copy(inLayer, (id) => (l as unknown as Record<string, unknown>)[id]);
  }
  await copy(parts.filter((p) => p.of === "effect").flatMap((p) => p.controls.map((c) => c.id)), (id) => {
    const [g, f] = id.split(".");
    return f ? (fire as unknown as Record<string, Record<string, number>>)[g][f] : id === "burns" ? Number(fire.burns) : (fire as unknown as Record<string, unknown>)[id];
  });
  expect(pressed).toBeLessThan(80);
  const bare = (s: typeof fire) => ({ ...s, layers: s.layers.map(({ title: _t, ...l }) => l) });
  expect(bare(editor.style)).toEqual(bare(fire));
  // And it draws the same picture, frame for frame, as the fire of before the editor.
  const own = editor.key as number;
  expect(play({ effects: [{ ...site("Emitter"), own }], kit: b.world.paint!.effects })).toEqual(before.Fire);
  expect(play({ effects: [{ ...site("Paint"), own, follow: 0, w: 1600, path: [[1200, 0, 300], [2100, 0, 900]] }], kit: b.world.paint!.effects })).toEqual(before["painted fire"]);
});

it("copies any built-in effect to one that plays the same without it", () => {
  for (const key of bursts) {
    const from = styleOf(undefined, key), copy = readEffects({ own: [{ id: 3, name: "Copy", ...writtenOut(from) }] });
    expect(styleOf(copy, { burst: "Dust", own: 3 })).toEqual({ ...from, each: true });
  }
});

it("keeps the ready-made effects to settings the panel has, light enough for a headset", () => {
  for (const { name, recipe } of starters) {
    const kit = readEffects({ own: [{ id: 1, name, ...recipe }] }), style = styleOf(kit, { burst: "Smoke", own: 1 });
    expect(readEffects(JSON.parse(JSON.stringify(kit)))).toEqual(kit);
    const cost = costOf(style);
    expect(cost.level, name + " " + cost.cover).not.toMatch(/eavy/);
    expect(play({ effects: [{ ...site("Emitter"), own: 1 }], kit }, 4).most, name).toBeGreaterThan(5);
  }
});

it("changes one effect at a time, one Undo for each, and never the world while something is dragged", async () => {
  const b = bench(), { editor } = b, start = b.world;
  editor.try("rate", 400);
  expect(editor.style.layers[0].rate).toBe(400);
  expect(b.world).toBe(start);
  await editor.set("rate", 401);
  expect(b.past).toHaveLength(1);
  expect(b.world.paint!.effects!.recipes!.Fire).toEqual({ ...preset("Fire"), rate: 401 });
  // Only numbers that every Forge knows: such a world stays one that older ones open.
  expect(formatNeeded(b.world)).toBe(0);
  // Its embers still follow the world's own until one of the layers is touched.
  expect(b.world.paint!.effects!.recipes!.Fire!.also).toBeUndefined();
  editor.pick(1);
  await editor.set("tint", 0x00ff00);
  expect(editor.style.layers.map((l) => l.tint)).toEqual([0xff8721, 0x00ff00, 0xbcb2a7]);
  expect(formatNeeded(b.world)).toBe(48);
  b.undo(); b.undo();
  expect(b.world).toBe(start);
  expect(editor.style).toEqual(styleOf(undefined, "Fire"));
  // Undo of making an effect closes it instead of showing something that is gone.
  await editor.make("Gone");
  b.undo();
  expect(editor.style).toEqual(styleOf(undefined, "Fire"));
});

it("loses none of several changes that come faster than the world can save them", async () => {
  const b = bench(), { editor } = b;
  await editor.make("Quick");
  await Promise.all([editor.set("rate", 40), editor.set("speed", 800), editor.set("tint", 0x7dff9a)]);
  expect(editor.mine[0]).toMatchObject({ rate: 40, speed: 800, tint: 0x7dff9a });
  b.undo();
  expect(b.world.paint!.effects!.own![0]).toMatchObject({ rate: 40, speed: 800, tint: empty.tint });
  // Also the first ones to a ready-made effect, which make it the world's own: one of it, not one for each.
  editor.open(starters[0]);
  await Promise.all([editor.set("tint", 0x40ff70), editor.set("rate", 12)]);
  expect(editor.mine.map((e) => e.name)).toEqual(["Quick", "Candle 2"]);
  expect(editor.mine[1]).toMatchObject({ rate: 12, tint: 0x40ff70 });
  expect(editor.key).toBe(editor.mine[1].id);
});

it("adds, hides, copies and takes away layers", async () => {
  const { editor } = bench();
  editor.hide(0);
  expect(editor.shown.layers.map((l) => l.opacity)).toEqual([0, 90, 38]);
  await editor.removeLayer();
  // The flames set the pace of embers and smoke. Without them each keeps its own.
  expect(editor.style.layers.map((l) => [l.look, l.rate, l.every])).toEqual([["Soft", 24, 0], ["Soft", 12, 0]]);
  expect(editor.style.layers[0]).toMatchObject({ pull: 0, lift: 0, glow: 0 });
  await editor.reset();
  expect(editor.style).toEqual(styleOf(undefined, "Fire"));
  await editor.make("Mine", starters[4].recipe);
  await editor.copyLayer();
  expect(editor.style.layers.map((l) => l.title)).toEqual(["Ring", "Sparks", "Drawn in", "Ring copy"]);
  for (let i = 0; i < 5; i++) await editor.addLayer();
  expect(editor.style.layers).toHaveLength(6);
});

it("puts a ready-made effect in the world with its first change, and not by looking at it", async () => {
  const b = bench(), { editor } = b;
  editor.open(starters[1]);
  editor.try("rate", 10);
  expect(b.past).toHaveLength(0);
  editor.pick(1);
  await editor.set("opacity", 12);
  expect(editor.name).toBe("Snow 2");
  expect(editor.layer).toBe(1);
  expect(b.world.paint!.effects!.own).toHaveLength(1);
  editor.open(starters[1]);
  await editor.settle();
  expect(editor.name).toBe("Snow 3");
});

it("keeps what is placed playing when its effect is taken away", async () => {
  const b = bench(), { editor } = b;
  await editor.make("Glow", { ...empty, light: { tint: 1, power: 40, reach: 20, height: 0, flicker: 0, pace: 0 } });
  b.world.effects = [{ ...site("Emitter"), own: editor.key as number, burst: "Smoke" }];
  await editor.set("rate", 20);
  expect(b.world.effects[0].burst).toBe("Fire");
  expect(editor.uses).toBe(1);
  await editor.remove();
  expect(b.world.effects![0]).toEqual(sites([site("Emitter")])![0]);
  expect(editor.key).toBe("Fire");
});

it("saves an own effect in a world, as format 48, and refuses what isn't one", () => {
  const world: Studio = { ...studio(), effects: [{ ...site("Emitter"), own: 2 }], paint: { ...normalize(newRecipe(1)).studio?.paint, effects: { own: [{ id: 2, name: "Portal", ...starters[4].recipe }] } } as Studio["paint"] };
  const saved = normalize({ ...newRecipe(1), studio: { ...world, paint: undefined } as Studio });
  expect(saved.format).toBe(48);
  expect(FORMAT).toBeGreaterThanOrEqual(48);
  expect(JSON.parse(recipeText(saved)).studio.effects[0].own).toBe(2);
  const bad = (own: unknown) => () => readEffects({ own } as Effects);
  expect(bad([{ id: 1, name: "a", ...empty, look: "Script" }])).toThrow("Unknown effect option.");
  expect(bad([{ id: 1, name: "a", ...empty, glow: 101 }])).toThrow("outside limits");
  expect(bad([{ id: 1, name: "a", ...empty }, { id: 1, name: "b", ...empty }])).toThrow("one number");
  expect(bad([{ id: 1, name: "a", ...empty, also: Array(6).fill(empty) }])).toThrow("6 layers");
  expect(bad([{ id: 1, name: "a", ...empty, extra: "x" }])()).not.toHaveProperty("own.0.extra");
});

it("keeps a maker's own effects when a kit is put on the world", () => {
  const mine = { own: [{ id: 1, name: "Mine", ...empty }] };
  const kit: Effects = { own: [{ id: 1, name: "Theirs", ...empty, rate: 99 }], stamp: { ...site("Emitter"), own: 1 } };
  const both = withOwn(kit, mine)!;
  expect(both.own!.map((e) => e.name)).toEqual(["Mine", "Theirs"]);
  expect([both.own![0]!.id, both.own![1]!.id === 1, both.stamp!.own]).toEqual([1, false, both.own![1]!.id]);
  expect(withOwn(undefined, mine)).toEqual(mine);
  expect(withOwn(kit, {})).toBe(kit);
});

it("reads typed numbers in the control's own unit and gives small sizes most of the slider", () => {
  const size = controls.find((c) => c.id === "start") as Range & (typeof controls)[number];
  expect(typed(size, "12.5 cm")).toBe(125);
  expect(typed(size, "9999")).toBe(1200);
  expect(typed(size, "")).toBeUndefined();
  expect(fromTrack(size, 500)).toBeLessThan(350);
  for (const v of [5, 80, 600, 1200]) expect(Math.abs(fromTrack(size, toTrack(size, v)) - v)).toBeLessThan(4);
  expect(usualLayer("Cone", "Fire").look).toBe("Flame");
});

it("says what an effect costs as the engine counts it from two metres away", () => {
  for (const [name, style] of [...bursts.map((b) => [b, styleOf(undefined, b)] as const),
    ...starters.filter((s) => !["Snow", "Rain", "Explosion", "Confetti"].includes(s.name)).map((s) => [s.name, styleOf({ own: [{ id: 1, name: s.name, ...s.recipe }] }, { burst: "Smoke", own: 1 })] as const)]) {
    const batch = new Particles(), births = new Births(style), point = new T.Vector3();
    const eye = new T.PerspectiveCamera(2 * Math.atan(1 / 0.95) * 180 / Math.PI, 1, 0.05, 100);
    eye.position.set(0, 0.5, 2);
    eye.updateMatrixWorld();
    let seq = 0, alive = 0, filling = 0;
    for (let i = 0; i < 900; i++) {
      seq = births.tick(batch, 1 / 72, { loop: true, started: !i, amount: 1, lod: 1, scale: 1, fade: 1, seq, point, front: 0 });
      batch.configureView(eye);
      batch.tick(1 / 72, 0, 0);
      if (i >= 700) { alive += batch.live / 200; filling += batch.filling / 200; }
    }
    const cost = costOf(style);
    expect(Math.abs(cost.alive - alive), name + " alive " + alive + " said " + cost.alive).toBeLessThan(3 + alive * 0.25);
    // Bigger things move, so some leave the view or come nearer. It stays the same order of cost.
    if (filling > 0.05) expect(cost.cover / filling, name + " fills " + filling + " said " + cost.cover).toBeGreaterThan(0.6);
    if (filling > 0.05) expect(cost.cover / filling, name + " fills " + filling + " said " + cost.cover).toBeLessThan(1.7);
  }
});
