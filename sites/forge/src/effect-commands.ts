import { costOf, costWords } from "./effect-cost.js";
import { controlOf, EffectEditor, parts, typed, type Key } from "./effect-editor.js";
import { starters, type Starter } from "./effect-starters.js";
import { styleOf } from "./effect-style.js";
import type { EffectStep } from "./effect-list.js";
import { bursts, site, type Burst, type Site } from "./fx-data.js";
import { removeFixture } from "./fx-tools.js";
import { transformEffect } from "./transform-selection.js";
import type { Studio } from "./voxel/studio.js";
import type { Content } from "./workshop-names.js";

// What the agent's commands of effect-list.ts do. All of it goes through the particle editor without its panel, so a person
// and an agent can never end up with two kinds of effect.

// File numbers can be reused. The workshop supplies visit-long handles,
// including a private copy while trying the steps of a command.
type OwnName = (id: number) => string;
const tidy = (mm: number) => Math.round(mm) / 1000, hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
const isParticles = (s: Site) => s.kind === "Emitter" || s.kind === "Paint";
const alike = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
type Ground = (x: number, z: number) => number;

/** Which effect these words mean: the world's own first, then the built-in ones, then the ready-made ones. */
function findIn(s: Studio, own: OwnName, words: string | undefined): Key | Starter {
  if (!words) throw Error("effect is missing.");
  const mine = s.paint?.effects?.own ?? [], number = /^own-(\d+)$/i.exec(words), named = mine.filter((e) => alike(e.name, words));
  if (number) {
    const target = mine.find(e => alike(own(e.id), words));
    if (!target) throw Error("That effect is no longer here. List effects again.");
    return target.id;
  }
  if (named.length > 1) throw Error(`Two effects are called ${words}: say ${named.map((e) => own(e.id)).join(" or ")}.`);
  const it = named[0]?.id ?? bursts.find((b) => alike(b, words)) ?? starters.find((o) => alike(o.name, words));
  if (it === undefined) throw Error(`There is no effect ${words.slice(0, 40)}. \`effects\` lists them.`);
  return it;
}
const looking = (s: Studio) => new EffectEditor({ world: () => s, change: () => Promise.reject(Error("Only looking.")), seen() {} });
const called = (s: Studio, own: OwnName, e: Pick<Site, "burst" | "own">) => { const it = e.own === undefined ? undefined : s.paint?.effects?.own?.find((o) => o.id === e.own); return it ? { effect: own(it.id), name: it.name } : { effect: e.burst }; };

/** The answer to `effects`. `nameOf`: what a placed one is called. */
export function describe(s: Studio, words: string | undefined, nameOf: (e: Site) => string, own: OwnName): Content {
  const kit = s.paint?.effects;
  if (words === undefined) return {
    own: (kit?.own ?? []).map((e) => ({ effect: own(e.id), name: e.name, layers: 1 + (e.also?.length ?? 0), headset: costOf(styleOf(kit, { burst: "Smoke", own: e.id })).level })),
    builtIn: bursts.map((b) => ({ effect: b, ...(kit?.recipes?.[b] ? { changed: true } : {}) })), readyMade: starters.map((o) => o.name),
    placed: (s.effects ?? []).filter(isParticles).map((e) => ({ placed: nameOf(e), ...called(s, own, e), how: e.kind === "Paint" ? "painted" : e.mode, x: tidy(e.x), y: tidy(e.y), z: tidy(e.z), ...(e.own && e.yaw ? { turn: e.yaw } : {}), ...(e.kind === "Paint" ? { wide: tidy(e.w) } : {}) })),
  };
  const editor = looking(s), key = findIn(s, own, words);
  editor.open(key);
  const values = (of: "layer" | "effect") => Object.fromEntries(parts.filter((p) => p.of === of).flatMap((p) => p.controls).filter((c) => editor.applies(c.id)).map((c) => {
    const v = editor.value(c.id);
    return [c.id, c.kind === "number" ? Number(v) / c.per : c.kind === "color" ? (v === undefined ? "none" : hex(Number(v))) : c.kind === "switch" ? !!v : v];
  }));
  const { style } = editor, cost = costOf(style), said = costWords(cost);
  return { effect: typeof key === "number" ? own(key) : typeof key === "object" ? key.name : key, name: editor.name, placed: editor.uses,
    layers: style.layers.map((_, i) => { editor.layer = i; return { layer: i + 1, name: editor.titleOf(i), set: values("layer") }; }), whole: values("effect"),
    headset: { level: cost.level, says: said.numbers, ...(said.advice ? { advice: said.advice } : {}) } };
}

export class StepError extends Error { constructor(readonly step: number, words: string) { super(words); } }
export type Done = { studio: Studio; order: (string | undefined)[]; effects: { step: number; effect: string; name: string; headset: string }[]; /** Places in the list of effects. */ placed: { step: number; at: number }[]; /** Where the one in the person's hand stands in that list now. */ held: number };

/** Carries the steps out on a copy of this layout. Throws a StepError where one can't be done. */
export async function apply(from: Studio, steps: readonly EffectStep[], ground: Ground, nameOf: (e: Site) => string, own: OwnName, retire: (id: number) => void, held?: string, inHand?: number): Promise<Done> {
  const s = structuredClone(from), names = new Map<Site, string>((s.effects ?? []).map((e, i) => [e, nameOf(from.effects![i])]));
  // Changed in one step, a ready-made effect is meant by its name in the steps after it too.
  const taken = new Map<string, number>();
  const editor = new EffectEditor({ world: () => s, change: async (go) => go(s), seen() {}, inHand: () => inHand, joined: (from) => { taken.set(from.toLowerCase(), editor.key as number); } });
  const find = (words: string | undefined) => {
    const it = findIn(s, own, words), id = typeof it === "object" ? taken.get(it.name.toLowerCase()) : undefined;
    return id !== undefined && s.paint?.effects?.own?.some((e) => e.id === id) ? id : it;
  };
  const touched = new Map<number, { step: number }>(), made: { step: number; site: Site }[] = [];
  const floor = (x: number, z: number) => { const y = ground(x, z); if (!Number.isFinite(y)) throw Error(`There is no ground at ${x}, ${z}.`); return Math.round(y * 1000); };
  const stands = (i: EffectStep) => {
    const site = (s.effects ?? []).find((e) => names.get(e) === i.placed);
    if (!i.placed || !site || !isParticles(site)) throw Error("There is no such placed effect. `effects` lists them.");
    if (i.placed === held) throw Error("The person has that one in hand.");
    return site;
  };
  const spot = (i: EffectStep) => { if (i.x === undefined || i.z === undefined) throw Error("x and z are missing."); return { x: i.x, z: i.z }; };
  const turned = (e: Site, degrees: number) => {
    if (e.kind === "Emitter" && !e.own) throw Error("A built-in effect looks the same all round. Copy it, and give the copy a direction.");
    transformEffect(e, "turn", Math.round(degrees) - e.yaw);
  };
  /** The world's own effect that is open now, with a ready-made one taken into the world first. */
  const use = async (i: EffectStep) => { editor.open(find(i.effect)); await editor.settle(); return editor.site(); };
  const layer = (i: EffectStep) => {
    const n = (i.layer ?? 1) - 1, all = editor.style.layers.length;
    if (n >= all) throw Error(`${editor.name} has ${all} ${all === 1 ? "layer" : "layers"}.`);
    editor.layer = n;
  };
  const named = (i: EffectStep) => { if (i.name === undefined) throw Error("name is missing."); return i.name; };
  const put = (step: number, site: Site) => { (s.effects ??= []).push(site); made.push({ step, site }); };
  for (const [step, i] of steps.entries()) try {
    switch (i.do) {
      case "make": await editor.make(named(i)); break;
      case "copy": editor.open(find(i.effect)); await editor.copy(); if (i.name !== undefined) await editor.rename(i.name); break;
      case "set": {
        editor.open(find(i.effect));
        const all = Object.entries(i.set ?? {});
        if (!all.length) throw Error("set is missing.");
        for (const [id, v] of all) {
          layer(i);
          const c = controlOf(id);
          let value: number | string | undefined;
          if (c.kind === "number") value = typed(c, String(v));
          else if (c.kind === "switch") value = Number(v);
          else if (c.kind === "choice") value = String(v);
          else if (id === "mid" && v === "none") value = undefined;
          else { if (!/^#[0-9a-f]{6}$/i.test(String(v))) throw Error("Write a color as #rrggbb."); value = parseInt(String(v).slice(1), 16); }
          await editor.set(id, value);
        }
        const idle = all.map(([id]) => id).filter((id) => { editor.layer = (i.layer ?? 1) - 1; return !editor.applies(id); });
        if (idle.length) throw Error(`${idle.join(", ")} would do nothing with the other settings of this layer.`);
        break;
      }
      case "rename": if (typeof find(i.effect) !== "number") throw Error("Only an effect of the world's own has a name to change. Copy this one first."); await use(i); await editor.rename(named(i)); break;
      case "reset": { const key = find(i.effect); if (typeof key !== "string") throw Error("Only a built-in effect can be put back."); editor.open(key); await editor.reset(); break; }
      case "delete": {
        const key = find(i.effect);
        if (typeof key !== "number") throw Error("Only an effect of the world's own can be deleted.");
        editor.open(key);
        await editor.remove();
        retire(key);
        touched.delete(key);
        continue;
      }
      case "add_layer": case "copy_layer": {
        editor.open(find(i.effect)); layer(i);
        const had = editor.style.layers.length;
        await (i.do === "add_layer" ? editor.addLayer() : editor.copyLayer());
        if (editor.style.layers.length === had) throw Error("An effect has up to six layers.");
        if (i.name !== undefined) { editor.layer = editor.style.layers.length - 1; await editor.renameLayer(i.name); }
        break;
      }
      case "rename_layer": editor.open(find(i.effect)); layer(i); await editor.renameLayer(named(i)); break;
      case "delete_layer": editor.open(find(i.effect)); layer(i); if (editor.style.layers.length < 2) throw Error("The last layer stays. Delete the effect instead."); await editor.removeLayer(); break;
      case "place": {
        const { x, z } = spot(i), what = await use(i), e: Site = { ...site("Emitter"), ...what, x: Math.round(x * 1000), z: Math.round(z * 1000), y: i.y === undefined ? floor(x, z) + 30 : Math.round(i.y * 1000) };
        if (i.turn !== undefined) turned(e, i.turn);
        put(step, e);
        break;
      }
      case "paint": {
        if (!i.path) throw Error("path is missing.");
        const what = await use(i), [[x, z]] = i.path, up = (y: number) => y + 30, e: Site = { ...site("Paint"), ...what, x: Math.round(x * 1000), z: Math.round(z * 1000), y: up(floor(x, z)), ...(i.wide === undefined ? {} : { w: Math.round(i.wide * 1000) }) };
        // A long side follows the ground in steps, as a hand would draw it.
        const long = i.path.slice(1).reduce((n, [a, b], k) => n + Math.hypot(a - i.path![k][0], b - i.path![k][1]), 0), stride = Math.max(1, long / (80 - i.path.length || 1));
        e.path = i.path.slice(1).flatMap(([a, b], k) => {
          const [c, d] = i.path![k], many = Math.max(1, Math.ceil(Math.hypot(a - c, b - d) / stride));
          return Array.from({ length: many }, (_, n) => { const t = (n + 1) / many, px = c + (a - c) * t, pz = d + (b - d) * t; return [Math.round(px * 1000) - e.x, up(floor(px, pz)) - e.y, Math.round(pz * 1000) - e.z]; });
        }).slice(0, 80);
        put(step, e);
        break;
      }
      case "move": case "copy_placed": {
        const old = stands(i), e = i.do === "move" ? old : structuredClone(old);
        if (i.do === "copy_placed") { spot(i); delete e.support; delete e.studioFace; if (old.support || old.studioFace) throw Error("That one is painted on a moving thing. Paint a new one instead."); }
        if ((old.support || old.studioFace) && [i.x, i.y, i.z].some((v) => v !== undefined)) throw Error("That one is painted on a moving thing and goes along with it.");
        if (i.x !== undefined || i.z !== undefined || i.y !== undefined) {
          const above = e.y - floor(e.x / 1000, e.z / 1000), x = i.x ?? e.x / 1000, z = i.z ?? e.z / 1000;
          Object.assign(e, { x: Math.round(x * 1000), z: Math.round(z * 1000), y: i.y === undefined ? floor(x, z) + above : Math.round(i.y * 1000) });
        }
        if (i.turn !== undefined) turned(e, i.turn);
        if (i.do === "copy_placed") put(step, e);
        break;
      }
      case "change_placed": { const e = stands(i), what = await use(i); delete e.own; Object.assign(e, what); break; }
      case "delete_placed": { const e = stands(i); removeFixture(s.effects!, s.effects!.indexOf(e)); if (!s.effects!.length) delete s.effects; continue; }
    }
    if (!["move", "copy_placed"].includes(i.do) && !editor.sample && typeof editor.key === "number") touched.set(editor.key, { step });
  } catch (e) { throw new StepError(step, e instanceof Error ? e.message : String(e)); }
  const kit = s.paint?.effects;
  return { studio: s, order: (s.effects ?? []).map(e => names.get(e)), held: s.effects?.findIndex((e) => !!held && names.get(e) === held) ?? -1, placed: made.map(({ step, site }) => ({ step, at: s.effects?.indexOf(site) ?? -1 })).filter((p) => p.at >= 0),
    effects: [...touched].flatMap(([id, { step }]) => { const e = kit?.own?.find((o) => o.id === id); return e ? [{ step, effect: own(id), name: e.name, headset: costOf(styleOf(kit, { burst: "Smoke" as Burst, own: id })).level }] : []; }) };
}
