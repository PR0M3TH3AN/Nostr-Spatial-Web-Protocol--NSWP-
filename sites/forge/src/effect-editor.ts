import { bursts, emitter, longestLife, maxRate, readRecipe, sounds, type Burst, type Effects, type Layer, type OwnEffect, type Recipe, type Site } from "./fx-data.js";
import { offered } from "./decal-data.js";
import { freeNumber } from "./effect-join.js";
import { cleanTitle, floors, layerNumbers, lightNumbers, hazeNumbers, looks, maxLayers, maxOwn, shapes, titleLength } from "./effect-fields.js";
import { layerOf, nearest, slim, styleOf, usualHaze, usualLayer, usualLight, writtenOut, type FullEffect, type FullLayer } from "./effect-style.js";
import { starters, type Starter } from "./effect-starters.js";
import type { Studio } from "./voxel/studio.js";
import { original } from "./catalog.js";

/** Which effect is open: a built-in one by its name, or one of the maker's own by its number. */
export type Key = Burst | number;
export type Range = { kind: "number"; min: number; max: number; unit: string; per: number; digits: number; curve?: true };
export type Control = { id: string; label: string; hint?: string } & (
  | Range
  | { kind: "color" }
  | { kind: "choice"; options: readonly string[]; drawn?: true; long?: true }
  | { kind: "switch" });
export type Part = { id: string; title: string; open: boolean; of: "layer" | "effect"; controls: Control[] };

const number = (id: string, label: string, unit: string, per: number, digits: number, range: readonly [number, number, ...number[]], extra: { hint?: string; curve?: true } = {}): Control =>
  ({ id, label, kind: "number", unit, per, digits, min: range[0], max: range[1], ...extra });
/** Settings whose table is effect-fields.ts. */
const own = (id: keyof typeof layerNumbers, label: string, unit = "%", per = 1, digits = 0, extra: { hint?: string; curve?: true } = {}) =>
  number(id, label, unit, per, digits, layerNumbers[id], extra);
const curve = true as const;

/**
 * Everything the panel can show, in the order it shows it. Both the desk's panel and the headset's sheet are drawn from this
 * list, and a test holds it against effect-fields.ts, so no setting can exist without a control here.
 */
export const parts: Part[] = [
  { id: "look", title: "Look", open: true, of: "layer", controls: [
    { id: "look", label: "Shape", kind: "choice", options: looks, drawn: true },
    { id: "tint", label: "First color", kind: "color" },
    { id: "mid", label: "Middle color", kind: "color" },
    { id: "fade", label: "Last color", kind: "color" },
    number("start", "Size when born", "cm", 10, 1, [5, 1200], { curve }),
    number("end", "Size at the end", "cm", 10, 1, [0, 1200], { curve }),
    number("opacity", "Opacity", "%", 1, 0, [0, 100]),
    own("glow", "Glow", "%", 1, 0, { hint: "Adds light to what is behind it instead of covering it" }),
  ] },
  { id: "birth", title: "Birth", open: true, of: "layer", controls: [
    number("rate", "Born per second", "", 1, 0, [1, maxRate], { curve }),
    number("life", "Lifetime", "s", 1000, 2, [100, longestLife], { curve }),
    { id: "shape", label: "Starts from a", kind: "choice", options: shapes },
    own("area", "Size of the start", "m", 1000, 2, { curve }),
  ] },
  { id: "move", title: "Movement", open: true, of: "layer", controls: [
    number("speed", "Speed", "m/s", 1000, 2, [0, 8000], { curve }),
    number("spread", "Spread", "%", 1, 0, [0, 100]),
    number("gravity", "Falls or rises", "m/s²", 1, 0, [-16, 16]),
    number("drag", "Air slows it", "%", 1, 0, [0, 100]),
    own("aim", "Direction", "°", 1, 0, { hint: "0° is up, 90° sideways, 180° down" }),
    own("bearing", "Turned to", "°"),
    number("wind", "Follows the wind", "%", 1, 0, [0, 100]),
  ] },
  { id: "detail", title: "Shape details", open: false, of: "layer", controls: [
    own("wide", "Width"), own("tall", "Height"), own("edge", "Crisp edge"),
    own("ragged", "Raggedness", "%", 1, 0, { hint: "How torn a flame or a cloud is" }),
    own("sway", "Sway", "%", 1, 0, { hint: "How much a flame leans and licks" }),
    own("heart", "Bright middle"), { id: "heartTint", label: "Color of the middle", kind: "color" },
  ] },
  { id: "life", title: "Over its life", open: false, of: "layer", controls: [
    own("midAt", "Middle color at"), own("swell", "Swells halfway"),
    own("fadeIn", "Fades in over"), own("fadeOut", "Fades out over"), own("twinkle", "Twinkles"),
  ] },
  { id: "chance", title: "Differences", open: false, of: "layer", controls: [
    own("varyLife", "In how long they live"), own("varySpeed", "In speed"), own("varySize", "In size"),
    number("seed", "Pattern number", "", 1, 0, [0, 255]),
  ] },
  { id: "drift", title: "Pull, swirl and drift", open: false, of: "layer", controls: [
    own("pull", "Pulled to the middle"), own("weave", "Weaves", "cm", 10, 0, { curve }), own("weavePace", "Weaving speed", "", 10, 1),
    own("cool", "Outer ones die sooner"), own("swirl", "Swirls around", "°/s"), own("wander", "Wanders"),
  ] },
  { id: "turn", title: "Turning and trails", open: false, of: "layer", controls: [
    { id: "tumble", label: "Each starts turned", kind: "switch" }, own("spin", "Spins", "°/s"), own("trail", "Leaves a trail"),
  ] },
  { id: "place", title: "Start height and ground", open: false, of: "layer", controls: [
    own("lift", "Starts above the ground", "m", 1000, 2, { curve }), own("high", "Height of the start", "m", 1000, 2, { curve }),
    { id: "floor", label: "At the ground", kind: "choice", options: floors }, own("bounce", "Bounce"),
  ] },
  { id: "time", title: "Timing", open: false, of: "layer", controls: [
    own("every", "One with every", "", 1, 0, { hint: "0 has a rate of its own. 8 is one with every eighth particle of the first layer" }),
    own("delay", "Waits before it shows", "s", 1000, 2, { curve }), own("puff", "Comes in puffs every", "s", 1000, 2, { curve }),
  ] },
  { id: "light", title: "Light it throws", open: false, of: "effect", controls: [
    number("light.power", "Brightness", "", 1, 0, lightNumbers.power), { id: "light.tint", label: "Color of the light", kind: "color" },
    number("light.reach", "Reach", "m", 10, 1, lightNumbers.reach), number("light.height", "Height", "m", 100, 2, lightNumbers.height),
    number("light.flicker", "Flicker", "%", 1, 0, lightNumbers.flicker), number("light.pace", "Flicker speed", "%", 1, 0, lightNumbers.pace),
  ] },
  { id: "haze", title: "Heat shimmer", open: false, of: "effect", controls: [
    number("haze.strength", "Strength", "%", 1, 0, hazeNumbers.strength), number("haze.size", "Size", "%", 1, 0, hazeNumbers.size),
  ] },
  { id: "sound", title: "Sound", open: false, of: "effect", controls: [
    { id: "sound", label: "Plays", kind: "choice", options: sounds }, number("volume", "Volume", "%", 1, 0, [0, 100]),
  ] },
  { id: "marks", title: "What it does to the world", open: false, of: "effect", controls: [
    { id: "burns", label: "Burns", kind: "switch", hint: "It can hurt, sets crates alight, and water or a gust puts it out" },
    { id: "stain", label: "Leaves behind", kind: "choice", options: ["None", ...offered], long: true },
  ] },
];
export const controls = parts.flatMap((p) => p.controls);
export const controlOf = (id: string) => controls.find((c) => c.id === id)!;

/** A slider's place, 0 to 1000. Sizes and times are finer near zero, where a little makes the most difference. */
export function toTrack(c: Range, v: number) {
  const t = (v - c.min) / (c.max - c.min);
  return Math.round(1000 * (c.curve ? Math.sqrt(Math.max(0, t)) : t));
}
export function fromTrack(c: Range, at: number) {
  const t = Math.min(1, Math.max(0, at / 1000));
  return Math.round(c.min + (c.curve ? t * t : t) * (c.max - c.min));
}
export const spoken = (c: Range, v: number) => Number((v / c.per).toFixed(c.digits)).toString();
/** A typed number in the control's own unit, kept to what the setting can be. */
export function typed(c: Range, words: string) {
  const v = Number(words.replace(",", ".").replace(/[^\d.+-]/g, ""));
  return words.trim() && Number.isFinite(v) ? Math.min(c.max, Math.max(c.min, Math.round(v * c.per))) || 0 : undefined;
}

/** The start of every new effect and layer: a small, soft, glowing cloud of dots, which shows whatever is changed first. */
export const empty: Recipe = { ...layerOf(emitter as Recipe), shape: "Ball", area: 350, lift: 550, rate: 36, life: 2200, speed: 160, spread: 60, drag: 0, wind: 0,
  start: 140, end: 30, varySize: 60, tint: 0xffb060, fade: 0x6a7dff, opacity: 85, glow: 45, fadeIn: 15, fadeOut: 50, wander: 20 };
export type Host = {
  world(): Studio;
  /** Makes one step that Undo takes back. Resolved, it is in the world, or was refused there in words of its own. */
  change(apply: (s: Studio) => void): Promise<void>;
  /** Something to look at has changed. */
  seen(): void;
  /** The number of the effect that waits in the maker's hand to be placed. Undo may have taken it out of the world meanwhile. */
  inHand?(): number | undefined;
  /** A ready-made effect is one of the world's own from here on, under this name and number. It is the same effect to look at. */
  joined?(from: string, name: string, id: number): void;
};

export class EffectEditor {
  key: Key = "Fire";
  layer = 0;
  /** Layers left out of the preview while the maker looks at the others. Never saved. */
  hidden = new Set<number>();
  /** A default effect that comes ready made. It is only looked at, and joins the world's own with its first change or use. */
  sample?: Starter;
  private asWorld?: { of: Recipe; kit: Effects };
  // A drag is disposable. Never use its recipe as the base for another
  // edit. Only accepted, queued changes build on each other.
  private pending?: Recipe;
  private drag?: { id: string; value: number | string; world: Studio; key: Key; sample?: Starter; layer: number; preview: Recipe };
  private get trying() { return this.drag?.preview ?? this.pending; }
  private set trying(value: Recipe | undefined) { this.cancel(); this.pending = value; }
  cancel() { this.drag = undefined; }
  get dragging() { return this.drag?.id; }
  /** A ready-made effect on its way to being the world's own, and the number it gets. */
  private taking?: { of: Starter; id: Promise<number | undefined> };
  private waiting: Promise<void> = Promise.resolve();
  constructor(private host: Host) {}

  get kit(): Effects { return this.host.world().paint?.effects ?? {}; }
  get mine(): OwnEffect[] { return this.kit.own ?? []; }
  get name() { return this.sample ? this.sample.name : typeof this.key === "number" ? this.mine.find((e) => e.id === this.key)?.name ?? "" : this.key; }
  get builtIn() { return !this.sample && typeof this.key !== "number"; }
  /** A built-in effect that this world has changed. */
  get changed() { return !this.sample && typeof this.key !== "number" && !!this.kit.recipes?.[this.key]; }
  /** The effect as it plays now, with every setting, also the one being dragged. */
  get style(): FullEffect {
    if (this.sample) {
      const of = this.trying ?? this.sample.recipe;
      if (this.asWorld?.of !== of) this.asWorld = { of, kit: { own: [{ ...of, id: 1, name: this.sample.name }] } };
      const style = styleOf(this.asWorld.kit, { burst: "Smoke", own: 1 });
      if (this.layer >= style.layers.length) this.layer = 0;
      return style;
    }
    // Undo or somebody else's edit can take away what is open.
    if (typeof this.key === "number" && !this.mine.some((e) => e.id === this.key)) { this.key = "Fire"; this.layer = 0; this.trying = undefined; }
    const { kit, key } = this;
    const style = !this.trying ? styleOf(kit, this.site()) : styleOf(this.put(kit, key, this.trying), this.site());
    if (this.layer >= style.layers.length) this.layer = 0;
    return style;
  }
  get current(): FullLayer { return this.style.layers[this.layer]; }
  /** What the preview plays: without the layers that are hidden for now. */
  get shown(): FullEffect {
    const { style } = this;
    if (!this.hidden.size) return style;
    // The first layer sets the pace of those born with it, so it stays and only turns invisible.
    return { ...style, layers: style.layers.map((l, i) => this.hidden.has(i) ? { ...l, opacity: 0 } : l) };
  }
  site(): Pick<Site, "burst" | "own"> {
    if (typeof this.key !== "number") return { burst: this.key };
    const mine = this.mine.find((e) => e.id === this.key);
    return { burst: mine ? nearest(mine) : "Smoke", own: this.key };
  }
  open(key: Key | Starter) {
    this.sample = typeof key === "object" ? key : undefined;
    if (typeof key !== "object") this.key = key;
    this.layer = 0; this.trying = undefined;
    this.hidden.clear();
    this.host.seen();
  }
  pick(layer: number) { this.cancel(); this.layer = layer; this.host.seen(); }
  hide(layer: number) {
    if (!this.hidden.delete(layer)) this.hidden.add(layer);
    this.host.seen();
  }

  value(id: string): number | string | undefined {
    const { style } = this, [group, field] = id.split(".");
    if (field) {
      const set = (style as unknown as Record<string, Record<string, number> | undefined>)[group];
      // One that is switched off still says how it would be, at no strength.
      return set?.[field] ?? (group === "light" ? { ...usualLight, power: 0 } as Record<string, number> : { ...usualHaze, strength: 0 } as Record<string, number>)[field];
    }
    if (id === "burns") return Number(style.burns);
    if (id === "sound" || id === "stain" || id === "volume") return style[id];
    return (this.current as unknown as Record<string, number | string | undefined>)[id];
  }
  /** Settings that would do nothing now stay out of the way. */
  applies(id: string): boolean {
    const l = this.current;
    switch (id) {
      case "area": return l.shape !== "Point";
      case "ragged": return l.look === "Flame" || l.look === "Cloud";
      case "sway": return l.look === "Flame";
      case "edge": return l.look !== "Flame" && l.look !== "Bubble";
      case "heartTint": return l.heart > 0;
      case "midAt": return l.mid !== undefined;
      case "bearing": return l.aim > 0;
      case "weave": case "weavePace": return l.pull > 0;
      case "bounce": return l.floor === "Bounce";
      case "every": return this.layer > 0;
      case "rate": return !(this.layer > 0 && l.every > 0);
      case "puff": return !(this.layer > 0 && l.every > 0);
      case "volume": return this.style.sound !== "Silent";
      case "haze.size": return !!this.style.haze;
      default: return !(id.startsWith("light.") && id !== "light.power") || !!this.style.light;
    }
  }
  /** What the setting would be if nobody had touched it, to go back to. */
  usual(id: string) {
    const [group, field] = id.split(".");
    if (!this.builtIn) return field ? undefined : (usualLayer(this.current.shape) as Record<string, unknown>)[id] as number | string | undefined;
    const plain = styleOf(undefined, this.key as Burst);
    if (field) return (plain as unknown as Record<string, Record<string, number> | undefined>)[group]?.[field];
    if (id === "burns") return Number(plain.burns);
    if (id === "sound" || id === "stain" || id === "volume") return plain[id];
    return (plain.layers[this.layer] as unknown as Record<string, number | string | undefined> | undefined)?.[id];
  }

  /** The recipe of what is open, to change. A built-in fire gets its embers and smoke written in as soon as a layer changes. */
  private recipe(layers = false): Recipe {
    this.cancel();
    const { style, key } = this;
    if (this.sample) return structuredClone(this.trying ?? this.sample.recipe);
    if (typeof key === "number") return structuredClone(this.trying ?? this.mine.find((e) => e.id === key)!);
    const it = structuredClone(this.trying ?? this.kit.recipes?.[key] ?? { ...styleRecipe(style, key) });
    if (layers && !it.also && style.layers.length > 1) it.also = style.layers.slice(1).map(slim);
    return it;
  }
  private put(kit: Effects, key: Key, r: Recipe): Effects {
    if (typeof key !== "number") return { ...kit, recipes: { ...kit.recipes, [key]: r } };
    // Somebody else may have deleted the last one meanwhile.
    return kit.own ? { ...kit, own: kit.own.map((e) => (e.id === key ? { ...r, id: e.id, name: e.name } : e)) } : kit;
  }
  private edited(id: string, value: number | string | undefined) {
    const [group, field] = id.split("."), whole = !!field || ["burns", "sound", "stain", "volume"].includes(id);
    const r = this.recipe(!whole && this.layer > 0);
    if (field) {
      const base = group === "light" ? { ...usualLight, power: 0 } : { ...usualHaze, strength: 0 };
      Object.assign(r, { [group]: { ...base, ...this.style[group as "light"], [field]: value } });
    } else if (whole) Object.assign(r, { [id]: value });
    else {
      const l = (this.layer ? r.also![this.layer - 1] : r) as unknown as Record<string, unknown>;
      if (value === undefined) delete l[id];
      else l[id] = value;
    }
    return r;
  }
  /** Reapply just one field on release. A peer can have changed another
   * field, but a replaced layer, drawing or history step cancels the drag. */
  private compatible(d: NonNullable<EffectEditor["drag"]>) {
    if (d.key !== this.key || d.sample !== this.sample || d.layer !== this.layer) return false;
    if (d.world === this.host.world()) return true;
    const target = (s: Studio) => {
      const kit = s.paint?.effects;
      const own = kit?.own?.find(e => e.id === d.key);
      if (typeof d.key === "number" && !own) return;
      const layers = styleOf(kit, typeof d.key === "number" ? { burst:"Smoke", own:d.key } : d.key).layers;
      return JSON.stringify([own?.name, layers.map(l => l.title)]);
    };
    const before = target(d.world);
    return before !== undefined && before === target(this.host.world());
  }
  try(id: string, value: number | string) {
    const prior = this.drag;
    this.cancel();
    if (prior && prior.id === id && !this.compatible(prior)) return;
    const preview = this.edited(id, value);
    this.drag = { id, value, preview, world: this.host.world(), key:this.key, sample:this.sample, layer:this.layer };
  }
  refresh() {
    const d = this.drag;
    if (!d) return;
    if (!this.compatible(d)) this.cancel();
    else if (d.world !== this.host.world()) this.try(d.id, d.value);
  }
  set(id: string, value: number | string | undefined) {
    const d = this.drag;
    this.cancel();
    if (d?.id === id && !this.compatible(d)) { this.host.seen(); return Promise.resolve(); }
    return this.keep(this.edited(id, value));
  }
  private async keep(r: Recipe) {
    const { sample, layer, key, kit: { own, recipes } } = this;
    // What this change was made from: the one before it, though that isn't in the world yet, or the world.
    const from = this.pending ?? (typeof key === "number" ? own?.find((e) => e.id === key) : recipes?.[key]);
    this.trying = r;
    try {
      if (!sample) return await this.save((kit) => this.put(kit, key, besideTheirs(key, from, r, kit)));
      if (this.taking?.of === sample) {
        const id = await this.taking.id;
        return id === undefined ? undefined : await this.save((kit) => this.put(kit, id, r));
      }
      const id = this.add(sample.name, r), taking = (this.taking = { of: sample, id });
      try {
        const to = await id;
        // Unless something else was opened meanwhile. A change that came after this one stays in sight.
        if (to !== undefined && this.sample === sample) {
          const { trying } = this;
          this.host.joined?.(sample.name, this.mine.find((e) => e.id === to)!.name, to);
          this.open(to);
          if (trying !== r) this.trying = trying;
          this.layer = layer;
        }
      } finally { if (this.taking === taking) this.taking = undefined; }
    } finally {
      if (this.pending === r) this.pending = undefined;
      this.host.seen();
    }
  }
  /** Before a sample is placed it has to be the world's. */
  settle() {
    const { sample } = this;
    if (!sample) return Promise.resolve();
    // Used before and not changed since: that one, not a second of the same.
    const plain = ({ id: _i, name: _n, ...rest }: Partial<OwnEffect>) => JSON.stringify(readRecipe(rest as Recipe)), as = plain(sample.recipe);
    const before = this.trying ? undefined : this.mine.find((e) => plain(e) === as);
    if (!before) return this.keep(this.recipe());
    this.open(before.id);
    return Promise.resolve();
  }
  private save(make: (kit: Effects) => Effects, also?: (s: Studio) => void) {
    // One after another, so two quick changes never start from the same world.
    const now = this.waiting.then(async () => {
      await this.host.change((s) => {
        const paint = s.paint ?? structuredClone(original);
        s.paint = { ...paint, effects: make(paint.effects ?? {}) };
        also?.(s);
        // What only knows the built-in effects takes the nearest one for a maker's own.
        for (const e of s.effects ?? []) {
          const mine = e.own === undefined ? undefined : s.paint.effects!.own?.find((o) => o.id === e.own);
          if (mine) e.burst = nearest(mine);
        }
      });
      this.host.seen();
    });
    // One that was refused doesn't hold up those after it.
    this.waiting = now.catch(() => {});
    return now;
  }

  // Layers.
  addLayer(from?: Layer) {
    if (this.style.layers.length >= maxLayers) return Promise.resolve();
    const r = this.recipe(true), l: Layer = slim(from ?? { ...layerOf(empty), title: "Layer " + (this.style.layers.length + 1) });
    r.also = [...(r.also ?? []), l];
    this.layer = r.also.length;
    return this.keep(r);
  }
  copyLayer() { return this.addLayer({ ...this.current, title: suffixed(this.titleOf(this.layer), " copy") }); }
  removeLayer() {
    if (this.style.layers.length < 2) return Promise.resolve();
    const all = this.style.layers.map((l) => ({ ...l })), [gone] = all.splice(this.layer, 1);
    // Whatever came with the first layer needs a pace of its own once that is gone.
    if (!this.layer) for (const l of all) if (l.every) { l.rate = Math.max(1, Math.round(gone.rate / l.every)); l.every = 0; }
    this.hidden.clear();
    this.layer = Math.max(0, this.layer - 1);
    return this.layers(all);
  }
  /** Rewrites the stack in a new order. The first layer sets the pace. */
  private layers(all: FullLayer[]) {
    // Replace only layer fields. The resolved style omits lights and haze
    // at zero, but dropping those explicit zeros would relight built-in Fire.
    const r = this.recipe(true);
    for (const k of Object.keys(layerOf(r))) Reflect.deleteProperty(r, k);
    Object.assign(r, this.builtIn ? all[0] : slim(all[0]));
    if (this.builtIn || all.length > 1) r.also = all.slice(1).map(slim);
    else delete r.also;
    return this.keep(r);
  }
  titleOf(i: number) {
    const l = this.style.layers[i];
    return l?.title ?? (i || !this.builtIn ? "Layer " + (i + 1) : this.key === "Fire" ? "Flames" : String(this.key));
  }
  renameLayer(words: string) { return this.set("title", cleanTitle(words)); }

  // Effects.
  get room() { return this.mine.length < maxOwn; }
  /** A new effect of the maker's own: empty, a starter, or a copy of the one that is open. */
  make(name: string, from: Recipe = empty) { return this.add(name, from).then((id) => { if (id !== undefined) this.open(id); }); }
  /** The number it has in the world, or none if it didn't get there: refused, or kept until everybody in co-op has reloaded. */
  private add(name: string, from: Recipe): Promise<number | undefined> {
    if (!this.room) throw Error("A world holds " + maxOwn + " effects of your own.");
    const { id: _i, name: _n, ...rest } = structuredClone(from) as OwnEffect;
    let id: number, as: string;
    return this.save((kit) => {
      const own = kit.own ?? [];
      if (own.length >= maxOwn) throw Error("A world holds " + maxOwn + " effects of your own.");
      id = freeId(reserved(kit, this.host.world().effects, this.host.inHand?.()));
      // A ready-made one stays in the list as it came, so what a maker makes of it gets a name of its own.
      as = fresh(cleanTitle(name), own, starters);
      return { ...kit, own: [...own, { id, name: as, ...rest }] };
      // Somebody else's new effect may have taken the number first. The name says which one is ours.
    }).then(() => (this.mine.find((e) => e.id === id && e.name === as) ?? this.mine.find((e) => e.name === as))?.id);
  }
  copy() { return this.make(suffixed(this.name, " copy"), writtenOut({ ...this.style, layers: this.style.layers.map((l, i) => ({ ...l, title: this.titleOf(i) })) })); }
  rename(words: string) {
    const name = cleanTitle(words), { key } = this;
    if (this.sample || typeof key !== "number" || name === this.name) return Promise.resolve();
    return this.save((kit) => (kit.own ? { ...kit, own: kit.own.map((e) => (e.id === key ? { ...e, name } : e)) } : kit));
  }
  /** How many placed effects play the one that is open. */
  get uses() {
    const { key } = this;
    if (this.sample) return 0;
    return (this.host.world().effects ?? []).filter((e) => (e.kind === "Emitter" || e.kind === "Paint") && (typeof key === "number" ? e.own === key : e.own === undefined && e.burst === key)).length;
  }
  /** Takes one of the maker's own away. What plays it goes on with the built-in effect nearest to it. Undo brings both back. */
  remove() {
    const { key } = this;
    if (this.sample || typeof key !== "number") return Promise.resolve();
    return this.save((kit) => {
      const { own = [], ...rest } = kit, left = own.filter((e) => e.id !== key);
      return left.length ? { ...rest, own: left } : rest;
    }, (s) => { for (const e of s.effects ?? []) if (e.own === key) delete e.own; if (s.paint!.effects!.stamp?.own === key) delete s.paint!.effects!.stamp!.own; })
      .then(() => { if (!this.mine.some((e) => e.id === key)) this.open("Fire"); });
  }
  /** A built-in effect as it came. */
  reset() {
    const { key } = this;
    if (this.sample || typeof key === "number") return Promise.resolve();
    this.trying = undefined;
    return this.save((kit) => {
      const { [key]: _gone, ...left } = kit.recipes ?? {};
      const { recipes: _all, ...rest } = kit;
      return Object.keys(left).length ? { ...rest, recipes: left } : rest;
    });
  }
}
/**
 * A maker's change of an effect that somebody else may have changed since it was begun: what the maker didn't touch stays as it is
 * in the world now. `before` is what the change was made from. Where one of them added, removed or moved a layer, the maker's layers hold.
 */
function besideTheirs(key: Key, before: Recipe | undefined, mine: Recipe, now: Effects): Recipe {
  const theirs: Recipe | undefined = typeof key === "number" ? now.own?.find((e) => e.id === key) : now.recipes?.[key];
  if (!theirs || theirs === before) return mine;
  const usual = (): Recipe => styleRecipe(styleOf(undefined, key as Burst), key as Burst);
  const base = before ?? (typeof key === "number" ? undefined : usual());
  if (!base) return mine;
  const rest = (r: Recipe) => r.also ?? (typeof key === "number" ? [] : styleOf({ recipes: { [key]: r } }, key).layers.slice(1).map(slim));
  const { also: _a, ...top } = mine, { also: _b, ...below } = base, { also: _c, ...present } = theirs;
  const out = over(below, top, present) as unknown as Recipe;
  if (!mine.also && !theirs.also) return out;
  const [a, b, c] = [base, mine, theirs].map(rest);
  const also = same(b, a) ? c : a.length === b.length && b.length === c.length ? b.map((l, i) => over(a[i], l, c[i]) as unknown as Layer) : b;
  return also.length || typeof key !== "number" ? { ...out, also } : out;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function over(base: object, mine: object, now: object) {
  const [a, b, c] = [base, mine, now] as Record<string, unknown>[], out: Record<string, unknown> = { ...c };
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[k], b[k])) continue;
    if (b[k] === undefined) delete out[k];
    else out[k] = [a[k], b[k], c[k]].every((v) => v && typeof v === "object") ? over(a[k] as object, b[k] as object, c[k] as object) : b[k];
  }
  return out;
}
/** A built-in effect as a world would first save it: what every effect always had, and nothing about the rest. */
function styleRecipe(style: FullEffect, key: Burst): Recipe {
  const usualOnes = usualLayer(style.layers[0].shape, key) as Record<string, unknown>;
  const first = Object.fromEntries(Object.entries(style.layers[0]).filter(([k, v]) => !(k in usualOnes) || usualOnes[k] !== v)) as unknown as Layer;
  return { ...first, stain: style.stain, sound: style.sound, volume: style.volume };
}
function suffixed(name: string, suffix: string) {
  return [...name].slice(0, titleLength - suffix.length).join("").trimEnd() + suffix;
}
/** `besides`: others that stand in the same list. */
function fresh(name: string, own: OwnEffect[], besides: readonly { name: string }[] = []) {
  const taken = new Set([...own, ...besides].map(e => e.name).concat(bursts).map(n => n.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = suffixed(name, " " + n);
  return free;
}
// A damaged older draft may still refer to a missing design. Reusing
// that number would change every such placement without the maker asking.
function reserved(before?: Effects, sites?: Site[], inHand?: number) {
  const used = new Set(before?.own?.map(o => o.id));
  if (before?.stamp?.own) used.add(before.stamp.own);
  for (const e of sites ?? []) if (e.own) used.add(e.own);
  if (inHand) used.add(inHand);
  return used;
}
// By chance: another device may be making one at this moment, and with the lowest free number both would have the same.
const freeId = (used: Set<number>) => freeNumber(used, 1 + Math.floor(Math.random() * 9999));

/** Resolve the original stamp once, after every incoming design has a local number. */
export function withOwn(kit: Effects | undefined, before: Effects | undefined, sites?: Site[], say?: (words:string)=>void, inHand?: number): Effects | undefined {
  const own = [...(before?.own ?? [])];
  if (!kit) return own.length ? { own } : undefined;
  const used = reserved(before, sites, inHand), ids = new Map<number, number>();
  if (!used.size && (!kit.stamp?.own || kit.own?.some(e => e.id === kit.stamp!.own))) return kit;
  const { own: incoming, stamp, ...other } = kit;
  const rest: Effects = other;
  let skipped = false;
  for (const e of incoming ?? []) {
    const same = own.find(o => o.name === e.name && JSON.stringify(readRecipe(o)) === JSON.stringify(readRecipe(e)));
    if (same) { ids.set(e.id, same.id); continue; }
    if (own.length >= maxOwn) { skipped = true; continue; }
    const id = used.has(e.id) ? freeId(used) : e.id;
    used.add(id);
    ids.set(e.id, id);
    own.push({ ...e, name: fresh(e.name, own), id });
  }
  if (own.length) rest.own = own;
  if (!stamp?.own) {
    if (stamp) rest.stamp = stamp;
  } else {
    const id = ids.get(stamp.own);
    if (id) rest.stamp = { ...stamp, own: id };
    else { say?.("The kit stamp was left out because its effect could not be added."); return rest; }
  }
  if (skipped) say?.("Some kit effects were left out because this world already has 24 designs.");
  return rest;
}
