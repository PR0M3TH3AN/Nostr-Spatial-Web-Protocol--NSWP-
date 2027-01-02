import { particleLightingEnabled, setParticleLighting } from "./particle-light.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { EffectEditor, fromTrack, parts, spoken, toTrack, type Control, type Key } from "./effect-editor.js";
import { fitsEffect, soloEffect } from "./collaboration.js";
import { costOf, costWords } from "./effect-cost.js";
import { maxOwn } from "./effect-fields.js";
import { starters, type Starter } from "./effect-starters.js";
import type { Forge } from "./forge.js";
import { bursts, site, type Burst } from "./fx-data.js";
import { desktop } from "./panel-layout.js";
import { softParticlesEnabled, setSoftParticles } from "./particle-contacts.js";
import { ParticleStage, type Hole } from "./particle-stage.js";
import type { Studio } from "./voxel/studio.js";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
/** The built-in effects in the order they are offered: Fire first, being the one that shows the most. */
export const defaults: readonly Burst[] = ["Fire", ...bursts.filter((b) => b !== "Fire")];
export type Choice = { name: string; key: Key | Starter; own?: true };

/** Hue, strength and brightness, 0 to 360 and twice 0 to 100, for a hand that has no color picker. */
export function toHue(color: number): [number, number, number] {
  const c = [color >> 16, (color >> 8) & 255, color & 255].map((v) => v / 255), [r, g, b] = c;
  const most = Math.max(...c), range = most - Math.min(...c);
  const h = !range ? 0 : most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [Math.round(h * 60) % 360, most ? Math.round((100 * range) / most) : 0, Math.round(100 * most)];
}
export function fromHue(h: number, s: number, v: number) {
  const part = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return (part(5) << 16) | (part(3) << 8) | part(1);
}

/** The particle editor without its panel: what is open, its preview, and what a press does. The desk's panel and the headset's rows share it. */
export class ParticleTool {
  readonly editor: EffectEditor;
  private stage?: ParticleStage;
  private world?: Studio;
  private watchers: (() => void)[] = [];
  private warned?: Key;
  private last?: { key: Key; name: string };
  private kit;
  /** Opened in a headset: its rows are on the wrist, and nothing lies over a screen. */
  inXR = false;
  shown = false;
  /** Where the panel leaves the view free on a flat screen. */
  hole: Hole = { x: 0, y: 0, w: 1, h: 1 };
  constructor(private f: Forge, kit: WorldKit, change: (apply: (s: Studio) => void) => Promise<void>) {
    this.kit = kit;
    this.editor = new EffectEditor({ world: () => f.blockout.state, seen: () => this.seen(), inHand: () => f.fx.draft.own,
      // In co-op a change is in the world only once it came back from the host, and the next one starts from there.
      async change(apply) { await f.team?.settled(); await change(apply); await f.team?.settled(); },
      joined: (from, name, key) => { this.last = { key, name }; if (this.shown) kit.controls.say(`Your change is kept in “${name}”. The ready-made ${from} stays as it was.`); } });
  }
  watch(it: () => void) { this.watchers.push(it); }
  /** Shows what the settings say now, and tells the panel. */
  seen(quiet = false) {
    if (!this.shown) return;
    this.world = this.f.blockout.state;
    this.editor.refresh();
    // Another effect starts clean, without the smoke of the last one. A ready-made one that became one's own is the same effect.
    const { key, name } = this.editor, was = this.last;
    this.last = { key, name };
    if (!quiet && this.f.team?.active && !this.editor.sample) {
      const index = typeof key === "number" ? this.editor.mine.findIndex(e => e.id === key) : key;
      const recipe = typeof index === "number" ? this.editor.mine[index] : this.editor.kit.recipes?.[index];
      if (recipe && !fitsEffect(index, recipe)) {
        if (this.warned !== key) this.kit.controls.say(soloEffect);
        this.warned = key;
      } else this.warned = undefined;
    }
    this.view.play(this.editor.shown, !!was && was.key !== key && was.name !== name);
    if (!quiet) for (const it of this.watchers) it();
    if (!quiet && this.f.inXR) this.kit.controls.add();
  }
  /** Undo, a co-op builder or another tool may have changed the world meanwhile. */
  refresh() {
    if (this.shown && this.world !== this.f.blockout.state) this.seen();
  }
  get view() { return (this.stage ??= new ParticleStage(this.f.fx.probe)); }
  get cost() { return costOf(this.editor.shown); }
  get liveCost() {
    const { count, submittedFill, instanceBytes } = this.view.batch;
    return `Preview · ${count} drawn · ~${(submittedFill * 100).toFixed(1)}% fill · ${(instanceBytes / 1024).toFixed(1)} KiB/frame`;
  }
  get litSmoke() { return particleLightingEnabled(); }
  toggleLighting() { setParticleLighting(!this.litSmoke); }
  get soft() { return softParticlesEnabled(); }
  toggleSoft() { setSoftParticles(!this.soft); }
  get choices(): Choice[] {
    return [
      ...this.editor.mine.map((e): Choice => ({ name: e.name, key: e.id, own: true })),
      { name: defaults[0], key: defaults[0] }, ...starters.map((s): Choice => ({ name: s.name, key: s })),
      ...defaults.slice(1).map((key): Choice => ({ name: key, key })),
    ];
  }
  chosen(it: Choice) { return typeof it.key === "object" ? this.editor.sample === it.key : !this.editor.sample && this.editor.key === it.key; }

  open(key?: Key | Starter) {
    const { f } = this;
    if (f.playing || f.transitioning) return;
    if (!this.shown) {
      f.closeStudio();
      f.setMode("off");
      this.shown = true;
      this.inXR = f.inXR;
      // One big panel over the view at a time (full-panel.ts), and whatever closes those closes this one.
      f.fullPanel?.close();
      if (!f.inXR) f.fullPanel = this;
      f.group.visible = false;
      this.view.show(this.kit.scene);
      if (this.inXR) { f.panel = "particles"; f.wrist.open(); }
    }
    if (key !== undefined) this.editor.open(key);
    this.view.play(this.editor.shown, true, true);
    this.seen();
    this.kit.controls.add();
  }
  choose(key: Key | Starter) {
    this.editor.open(key);
    this.view.look();
    this.view.play(this.editor.shown, true, true);
  }
  close() {
    if (!this.shown) return;
    this.editor.cancel();
    this.world = undefined;
    this.warned = undefined;
    this.shown = false;
    if (this.f.fullPanel === this) this.f.fullPanel = undefined;
    this.stage?.hide();
    this.f.group.visible = !this.f.away;
    if (this.f.panel === "particles") this.f.panel = "entities";
    for (const it of this.watchers) it();
    this.kit.controls.add();
  }
  /** Goes back to the world with the effect in hand: one tap for each, or a stroke for a patch. */
  async place(kind: "Emitter" | "Paint") {
    const { f, editor } = this, { fx } = f;
    const from = editor.sample?.name;
    await editor.settle();
    // Closed meanwhile, or the world didn't take it: whoever refused it has said why.
    if (!this.shown || editor.sample) return;
    const named = editor.site();
    this.close();
    f.panel = "entities";
    f.setMode("off", "effect");
    fx.poseIndex = fx.selected = -1;
    fx.anchor = fx.testing = false;
    fx.preview = undefined;
    fx.draft = { ...site(kind), ...named };
    fx.choose?.(-1);
    this.kit.controls.add();
    // What is placed is chosen, turned, copied and edited in the properties beside the world. On a phone they would lie over it.
    if (!f.inXR && f.openInspector && matchMedia(desktop).matches) f.openInspector(undefined, true);
    this.kit.controls.say(kind === "Paint" ? "Drag over the ground or a wall to paint " + editor.name + "." : "Tap where " + editor.name + " should be." + (from ? " It’s your own copy of " + from + "." : ""));
  }
  /** True while the preview is what one sees, and the world rests. */
  frame(dt: number) {
    if (!this.shown) return false;
    const { f, view, kit } = this, camera = f.editorCamera;
    // Whatever takes the world back closes it.
    if (f.playing || f.inXR !== this.inXR || f.bench?.active || f.blockout.tool || f.mode !== "off" || f.pen.enabled || f.elevation.open ||
        f.view.landing || (this.inXR && f.panel !== "particles")) {
      this.close();
      return false;
    }
    this.refresh();
    if (!camera) return true;
    f.group.visible = false;
    view.show(kit.scene);
    view.place(camera, kit.head, f.inXR, this.hole);
    view.tick(dt, camera);
    return true;
  }
}

const words = (c: Control, v: number | string | undefined) => {
  if (c.kind !== "number") return String(v ?? "None");
  const { unit } = c, said = spoken(c, Number(v ?? c.min));
  return !unit ? said : unit === "%" || unit === "°" || unit === "°/s" ? said + unit : said + " " + unit;
};
export { words as valueWords };

/** The same editor as rows for the wrist, made from the same list of settings as the panel on a desk. */
export function particleTools(f: Forge, kit: WorldKit, add: (a: UiAction) => void, change: (apply: (s: Studio) => void) => Promise<void>) {
  const tool = (f.particles = new ParticleTool(f, kit, change)), { editor } = tool, c = kit.controls;
  f.openParticles = (key) => tool.open(key);
  /** The one list or color that is folded out. */
  let unfolded = "";
  const inHand = () => f.inXR && tool.shown;
  const row = (id: string, it: Omit<UiAction, "id">, show = () => true) =>
    add({ careful: false, ...it, id: "fg-particle-" + id, section: "forge", hidden: () => !inHand() || !show() });
  const again = () => c.add();
  const say = (work: Promise<void> | void) => void Promise.resolve(work).then(again, (e: Error) => f.refuse(e.message));

  row("name", { kind: "line", label: () => editor.name + " · " + costWords(tool.cost).level, detail: () => costWords(tool.cost).numbers, act() {} });
  row("place", { label: "Place it", tone: "primary", act: () => tool.place("Emitter") });
  row("paint", { label: "Paint a patch", act: () => tool.place("Paint") });
  row("pause", { label: () => (tool.view.paused ? "Play" : "Pause"), act() { tool.view.paused = !tool.view.paused; again(); } });
  row("wind", { label: "Wind", on: () => tool.view.wind, act() { tool.view.wind = !tool.view.wind; again(); } });
  row("litSmoke", { label: "Scene lighting for smoke", detail: () => tool.litSmoke ? "On in world · This device" : "Off · This device",
    on: () => tool.litSmoke, act() { tool.toggleLighting(); again(); } });
  row("soft", { label: "Soft intersections", detail: () => tool.soft ? "After · On for this device" : "Before · Off for this device",
    on: () => tool.soft, act() { tool.toggleSoft(); again(); } });
  // "Done" at the top of every sheet only puts the sheet away.
  row("done", { label: "Back to the world", act: () => { tool.close(); f.wrist.home(); again(); } });

  // Which effect.
  row("pick-new", { label: "New effect", act: () => say(editor.make("New effect")) });
  row("pick-copy", { label: () => "Copy " + editor.name, act: () => say(editor.copy()) });
  for (let i = 0; i < maxOwn + starters.length + defaults.length; i++) {
    const it = () => tool.choices[i];
    row("pick-" + i, { label: () => it()?.name ?? "", on: () => !!it() && tool.chosen(it()), act: () => { tool.choose(it().key); again(); } }, () => !!it());
  }
  row("pick-original", { label: "Back to the original", careful: true, act: () => say(editor.reset()) }, () => editor.changed);
  row("pick-delete", { label: () => "Delete " + editor.name, tone: "warn", careful: true, act: () => say(editor.remove()) }, () => !editor.sample && !editor.builtIn);
  // Its layers.
  for (let i = 0; i < 6; i++) {
    row("layer-" + i, { label: () => editor.titleOf(i), on: () => editor.layer === i, act: () => editor.pick(i) }, () => i < editor.style.layers.length);
  }
  row("layer-hide", { label: () => (editor.hidden.has(editor.layer) ? "Show " : "Hide ") + editor.titleOf(editor.layer) + " in the preview", act: () => editor.hide(editor.layer) }, () => editor.style.layers.length > 1);
  row("layer-add", { label: "Add a layer", act: () => say(editor.addLayer()) }, () => editor.style.layers.length < 6);
  row("layer-copy", { label: "Copy this layer", act: () => say(editor.copyLayer()) }, () => editor.style.layers.length < 6);
  row("layer-remove", { label: () => "Delete " + editor.titleOf(editor.layer), tone: "warn", careful: true, act: () => say(editor.removeLayer()) }, () => editor.style.layers.length > 1);

  // Every setting, on the page of its section.
  for (const part of parts) for (const it of part.controls) {
    const id = "set-" + part.id + "-" + it.id.replace(".", "-"), applies = () => editor.applies(it.id);
    const open = () => unfolded === it.id;
    if (it.kind === "number")
      row(id, { label: it.label, kind: "slider", slider: { value: () => toTrack(it, Number(editor.value(it.id) ?? it.min)), max: () => 1000, text: () => words(it, editor.value(it.id)) },
        act: (v) => say(editor.set(it.id, fromTrack(it, Number(v)))) }, applies);
    else if (it.kind === "switch")
      row(id, { label: it.label, on: () => !!editor.value(it.id), act: () => say(editor.set(it.id, editor.value(it.id) ? 0 : 1)) }, applies);
    else if (it.kind === "choice") {
      row(id, { label: () => it.label + " · " + words(it, editor.value(it.id)) + (open() ? "" : " ›"), act() { unfolded = open() ? "" : it.id; again(); } }, applies);
      it.options.forEach((o, i) => row(id + "-to-" + i, { label: () => "   " + o, on: () => editor.value(it.id) === o,
        act: () => { unfolded = ""; say(editor.set(it.id, o)); } }, () => open() && applies()));
    } else {
      const now = () => editor.value(it.id) as number | undefined;
      row(id, { label: () => it.label + (now() === undefined ? " · none" : ""), kind: "swatch", color: () => hex(now() ?? 0x333333), act() { unfolded = open() ? "" : it.id; again(); } }, applies);
      const from = () => toHue(now() ?? editor.current.tint);
      for (const [i, [label, max, unit]] of ([["Hue", 359, "°"], ["Strength", 100, "%"], ["Brightness", 100, "%"]] as const).entries())
        row(id + "-ink-" + i, { label, kind: "slider", slider: { value: () => from()[i], max: () => max, text: () => from()[i] + unit },
          act: (v) => { const next = from(); next[i] = Number(v); say(editor.set(it.id, fromHue(...next))); } }, () => open() && applies());
      if (it.id === "mid") row(id + "-none", { label: "No middle color", act: () => say(editor.set("mid", undefined)) }, () => open() && now() !== undefined);
    }
  }
  return tool;
}
/** The wrist's pages for them, in the order of the panel. */
export const particlePages: { panel: "particles"; key: string; label: string; rows: RegExp }[] = [
  { panel: "particles", key: "particle-pick", label: "Choose an effect", rows: /^fg-particle-pick-/ },
  { panel: "particles", key: "particle-layer", label: "Layers", rows: /^fg-particle-layer-/ },
  ...parts.map((p) => ({ panel: "particles" as const, key: "particle-" + p.id, label: p.title, rows: new RegExp("^fg-particle-set-" + p.id + "-") })),
];
