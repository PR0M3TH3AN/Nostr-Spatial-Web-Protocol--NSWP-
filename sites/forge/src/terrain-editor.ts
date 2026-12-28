import type { Forge } from "./forge.js";
import { maxRegions, original, type GroundRegion, type Paint } from "./catalog.js";
import { groundMaterialOf } from "./terrain-library.js";
import { heightLimits, layerDefaults, layerShares, layersOf, maxGroundLayers, type GroundLayer } from "./terrain-rules.js";
import type { Slot } from "./environment.js";
import type { Studio } from "./voxel/studio.js";

/** How much of the land lies at each slope and height: `slopes` columns of 90° by `heights` rows between `low` and `high`, in mm. */
export type LandShape = { low: number; high: number; slopes: number; heights: number; cells: Float32Array };
type Points = { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number };
const SLOPES = 45, HEIGHTS = 40, SAMPLES = 24000;
/** Where the maker's own land lies, from a sample of the points it is drawn with. */
export function landShape(parts: Iterable<{ position: Points; normal: Points }>): LandShape | undefined {
  const list = [...parts];
  const total = list.reduce((n, p) => n + p.position.count, 0);
  if (!total) return;
  // An odd step, so that a grid of points isn't read along one of its lines.
  const step = Math.max(1, Math.ceil(total / SAMPLES)) | 1, at: number[] = [];
  let low = Infinity, high = -Infinity, skip = 0;
  for (const { position: p, normal: n } of list) {
    let i = skip;
    for (; i < p.count; i += step) {
      const x = n.getX(i), y = n.getY(i), z = n.getZ(i), h = p.getY(i) * 1000,
        slope = (Math.acos(Math.max(0, Math.min(1, y / (Math.hypot(x, y, z) || 1)))) * 180) / Math.PI;
      at.push(slope, h);
      if (h < low) low = h;
      if (h > high) high = h;
    }
    skip = i - p.count;
  }
  const cells = new Float32Array(SLOPES * HEIGHTS);
  for (let i = 0; i < at.length; i += 2) {
    const s = Math.min(SLOPES - 1, Math.floor((at[i]! / 90) * SLOPES)),
      h = Math.min(HEIGHTS - 1, Math.floor(((at[i + 1]! - low) / (high - low || 1)) * HEIGHTS));
    cells[s + h * SLOPES]! += 2 / at.length;
  }
  return { low, high, slopes: SLOPES, heights: HEIGHTS, cells };
}
/** The height that `share` of the land lies below, in mm. */
export function heightAt(land: LandShape, share: number) {
  let sum = 0;
  for (let h = 0; h < land.heights; h++) {
    for (let s = 0; s < land.slopes; s++) sum += land.cells[s + h * land.slopes]!;
    if (sum >= share) return land.low + ((h + 1) / land.heights) * (land.high - land.low);
  }
  return land.high;
}
const half = (mm: number) => Math.max(heightLimits[0], Math.min(heightLimits[1], Math.round(mm / 500) * 500));

/** Where a new material goes to begin with: steep for rock, high for snow, low for sand, all as it lies in this land. */
export function firstPlace(id: string, land?: LandShape): Pick<GroundLayer, "slope" | "height" | "heightFade"> {
  const group = groundMaterialOf(id)?.group;
  const tall = land && land.high - land.low > 3000;
  if (group === "Snow and ice") return { slope: [0, 50], ...(tall ? { height: [half(heightAt(land, 0.7)), heightLimits[1]] as [number, number] } : {}) };
  if (group === "Sand") return tall ? { height: [heightLimits[0], half(heightAt(land, 0.25))] } : { slope: [0, 15] };
  if (group === "Grass and growth") return { slope: [0, 25] };
  if (group === "Soil and rubble" || /soil|dirt|gravel|accent/.test(id)) return { slope: [18, 38] };
  if (id === "world-grass") return { slope: [0, 25] };
  if (id === "world-sand") return { slope: [0, 15] };
  return { slope: [35, 90] };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Give an area its own list. A painted area keeps its name and drops the older rules, which the list now holds. */
export function putLayers(p: Paint, area: number, layers: GroundLayer[]) {
  if (!area) p.layers = layers;
  else {
    const { name, geology, bedding } = p.regions![area - 1]!;
    p.regions![area - 1] = { name, ...(geology ? { geology } : {}), ...(bedding !== undefined ? { bedding } : {}), layers } as GroundRegion;
  }
}

const metres = (mm: number) => Math.round(mm / 100) / 10 + " m";
/** Where a layer shows, in a few words. */
export function whereText(l: GroundLayer, bottom: boolean) {
  if (l.off) return "Hidden";
  if (bottom) return "Under everything else";
  const [a, b] = l.slope ?? [0, 90], [low, high] = l.height ?? heightLimits, out: string[] = [];
  if (a > 0 && b < 90) out.push(a + "° to " + b + "°");
  else if (a > 0) out.push("Steeper than " + a + "°");
  else if (b < 90) out.push("Flatter than " + b + "°");
  const from = low > heightLimits[0], to = high < heightLimits[1];
  if (from && to) out.push(metres(low) + " to " + metres(high));
  else if (from) out.push("above " + metres(low));
  else if (to) out.push("below " + metres(high));
  if (!out.length) return "Everywhere";
  const text = out.join(", ");
  return text[0]!.toUpperCase() + text.slice(1);
}

type Edit = (s: Studio) => void;
/**
 * What the terrain material editor holds and does, for the panel at a desk or on a phone and for the wrist alike. While a
 * handle moves only the picture changes (`preview`); letting go saves one step that Undo takes back (`commit`).
 */
export class TerrainEditor {
  /** 0 is the whole world, 1–3 a painted area. */
  area = 0;
  /** The chosen material, from the bottom of the list. */
  chosen = 0;
  /** Called after anything changed. */
  onchange?: () => void;
  land?: LandShape;
  private looked?: string | null;
  /** Open the material editor on one of the world's own materials, with a way back here. */
  openMaterial?: (slot: Slot) => void;
  private draft?: { area: number; list: GroundLayer[] };
  private edits: Edit[] = [];
  private busy = false;
  /** The list that is being saved. A handle may move on meanwhile, and then the picture is the handle's. */
  private sent?: unknown;
  private seen?: unknown;
  private due = 0;
  /** `refresh`: the tools and the wrist read their rows again. */
  constructor(readonly f: Forge, private readonly refresh: () => void = () => {}) {}

  get paint(): Paint { return this.f.blockout.state.paint ?? original; }
  get areas() { return this.paint.regions ?? []; }
  get natural() { return this.f.blockout.state.surface === "natural"; }
  /** Bottom first, as saved. What is being dragged, or still on its way to being saved, counts already. */
  get list(): GroundLayer[] { return this.draft?.area === this.area ? this.draft.list : layersOf(this.paint, this.area); }
  /** Whether this area has a list of its own, or still the rules it had before there were lists. */
  get own() { return this.area ? !!this.areas[this.area - 1]?.layers : !!this.paint.layers; }
  get follows() {
    const a = this.areas[this.area - 1];
    return !!this.area && !!a && Object.keys(a).every((k) => k === "name");
  }
  get layer(): GroundLayer | undefined { return this.list[this.chosen]; }
  areaName(i = this.area) { return i ? this.areas[i - 1]?.name ?? "Area " + i : "Whole world"; }

  open(area = this.area) {
    this.choose(area);
    this.look(true);
    // The one on top is most often the one to look at first.
    this.chosen = this.list.length - 1;
    this.changed();
  }
  choose(area: number) {
    if (area !== this.area) { this.commit(); this.chosen = Infinity; }
    const brush = this.brushing;
    this.area = area;
    this.settle();
    // The brush goes along to another area, and is put down for the whole world, which has none.
    if (brush && this.area) { if (brush === "paint") this.f.blockout.regionSet = this.area; }
    else if (brush) this.brush();
    this.changed();
  }
  pick(i: number) { this.chosen = i; this.settle(); this.changed(); }
  /** Undo, a kit or another builder may have taken away what was chosen. */
  private settle() {
    if (this.area > this.areas.length) this.area = 0;
    this.chosen = Math.max(0, Math.min(this.list.length - 1, this.chosen));
  }
  /** Read the shape of the land, when it is another than last time. */
  look(again = false) {
    if (!again && this.looked === this.f.root) return false;
    this.looked = this.f.root;
    this.land = landShape(this.f.groundPoints());
    return true;
  }
  private changed() { this.onchange?.(); }

  // ---- The list
  preview(list: GroundLayer[]) {
    this.draft = { area: this.area, list };
    this.show();
  }
  patch(change: Partial<GroundLayer>, i = this.chosen): GroundLayer[] {
    return this.list.map((l, n) => {
      if (n !== i) return l;
      const next = { ...l, ...change } as Record<string, unknown>;
      // Nothing is saved that only says what a layer does anyway.
      for (const k of Object.keys(next)) if (next[k] === undefined || next[k] === (layerDefaults as Record<string, unknown>)[k]) delete next[k];
      if (same(next.slope, [0, 90])) delete next.slope;
      if (same(next.height, heightLimits)) delete next.height;
      return next as GroundLayer;
    });
  }
  /** Show the list now, and save it once the hand has rested: for the wrist, whose sliders say every place they pass. */
  nudge(list: GroundLayer[]) {
    this.preview(list);
    this.due = performance.now() + 400;
    this.changed();
  }
  /** Save the list as one step. Without one, what is being dragged. */
  commit(list = this.draft?.area === this.area ? this.draft.list : undefined) {
    this.due = 0;
    if (!list) return;
    const area = this.area;
    if (!this.edits.length && !this.busy && this.natural && same(list, layersOf(this.paint, area))) return this.forget();
    this.sent = this.draft = { area, list };
    this.show();
    this.edit((s) => {
      s.surface = "natural";
      putLayers((s.paint ??= structuredClone(original)), area, structuredClone(list));
    });
    this.changed();
  }
  /** Let go of what is being dragged. */
  forget() {
    if (this.edits.length || this.busy) return;
    this.draft = undefined;
    this.show();
    this.changed();
  }
  set(change: Partial<GroundLayer>, i = this.chosen) { this.commit(this.patch(change, i)); }
  add(material: string) {
    if (this.list.length >= maxGroundLayers) return;
    const list = [...this.list, { material, ...firstPlace(material, this.land) }];
    this.chosen = list.length - 1;
    this.commit(list);
  }
  remove(i = this.chosen) {
    if (this.list.length < 2) return;
    const list = this.list.filter((_, n) => n !== i);
    if (this.chosen >= i) this.chosen = Math.max(0, this.chosen - 1);
    this.commit(list);
  }
  move(from: number, to: number) {
    to = Math.max(0, Math.min(this.list.length - 1, to));
    if (from === to) return;
    const list = [...this.list], [l] = list.splice(from, 1);
    list.splice(to, 0, l!);
    const was = this.chosen;
    this.chosen = was === from ? to : was > from && was <= to ? was - 1 : was < from && was >= to ? was + 1 : was;
    this.commit(list);
  }
  use(layers: GroundLayer[]) {
    this.chosen = layers.length - 1;
    this.commit(structuredClone(layers));
  }
  /** Which material lies at a slope and height: the one with the largest share. */
  at(slope: number, height: number) {
    const s = layerShares(this.list, slope, height);
    return s.indexOf(Math.max(...s));
  }
  /** Back to what the area had before it had a list: the world's own rules, or the world's materials in a painted area. */
  reset() {
    const area = this.area;
    this.draft = undefined;
    this.edit((s) => {
      if (!s.paint) return;
      if (!area) delete s.paint.layers;
      else s.paint.regions![area - 1] = { name: s.paint.regions![area - 1]!.name };
    });
  }
  surface(s: Studio["surface"]) { this.edit((v) => { v.surface = s; }); }

  // ---- Painted areas
  get canAdd() { return this.areas.length < maxRegions; }
  /** An area of the land with materials of its own, which begins as a copy of the ones on screen. */
  async addArea() {
    if (!this.canAdd) return;
    this.commit();
    const layers = structuredClone(this.list), n = this.areas.length + 1, names = this.areas.map((a) => a.name);
    let name = "Area " + n;
    for (let i = n + 1; names.includes(name); i++) name = "Area " + i;
    await this.edit((s) => {
      s.surface = "natural";
      ((s.paint ??= structuredClone(original)).regions ??= []).push({ name, layers });
    });
    if (this.areas.length < n) return;
    this.choose(n);
    this.brush("paint");
  }
  rename(name: string) {
    const area = this.area;
    name = name.trim();
    if (!area || name === this.areaName()) return;
    if (!/^[A-Za-z0-9][A-Za-z0-9 '_-]{0,23}$/.test(name)) return this.f.refuse("Use 1–24 letters, numbers or spaces.");
    return this.edit((s) => { s.paint!.regions![area - 1]!.name = name; });
  }
  removeArea() {
    const gone = this.area;
    if (!gone) return;
    this.draft = undefined;
    if (this.brushing) this.brush();
    this.area = 0;
    this.chosen = Infinity;
    return this.edit((s) => {
      if (!s.paint?.regions) return;
      s.paint.regions.splice(gone - 1, 1);
      if (!s.paint.regions.length) delete s.paint.regions;
      // Where it was painted the world shows again, and later areas move down one.
      for (const m of s.marks ?? []) if (m.kind === "region" && m.set) m.set = m.set === gone ? 0 : m.set > gone ? m.set - 1 : m.set;
    });
  }
  /** What the brush in hand does here: put this area onto the land, or the whole world's materials back. */
  get brushing(): "paint" | "erase" | undefined {
    const b = this.f.blockout;
    if (b.tool !== "land" || b.layer !== "region") return;
    return b.regionSet === this.area && this.area ? "paint" : b.regionSet === 0 ? "erase" : undefined;
  }
  brush(what?: "paint" | "erase") {
    const { f } = this, b = f.blockout;
    if (!what) f.setMode("off");
    else {
      // On the wrist its own page stays open.
      if (!f.inXR) f.panel = "nature";
      f.setMode("off", "land");
      b.layer = "region";
      b.regionSet = what === "paint" ? this.area : 0;
    }
    f.note();
    this.refresh();
    this.changed();
  }

  // ---- Saving, one step after the other
  private edit(apply: Edit) {
    this.edits.push(apply);
    return this.run();
  }
  private async run(): Promise<void> {
    // While the world is still working on the last change, this one waits its turn (`update`).
    if (this.busy || !this.f.ready) return;
    this.busy = true;
    try {
      while (this.edits.length && this.f.ready) {
        const apply = this.edits.shift()!, s = structuredClone(this.f.blockout.state);
        apply(s);
        await this.f.change(s);
      }
    } catch (e) {
      this.edits.length = 0;
      this.f.refuse((e as Error).message);
    } finally {
      this.busy = false;
      if (!this.edits.length && this.draft === this.sent) this.draft = undefined;
      this.settle();
      this.show();
      this.changed();
    }
  }
  /** Each picture. */
  update() {
    if (this.due && performance.now() > this.due) this.commit();
    if (this.edits.length) void this.run();
    const s = this.f.blockout.state;
    if (this.seen === s) return;
    const land = this.seen !== undefined && !this.draft;
    this.seen = s;
    if (land) { this.settle(); this.changed(); }
  }
  /** Draw the ground with the list as it stands, saved or not. */
  private show() {
    let p = this.paint;
    const d = this.draft;
    if (d && (!d.area || p.regions?.[d.area - 1])) {
      p = { ...p, ...(p.regions ? { regions: [...p.regions] } : {}) };
      putLayers(p, d.area, d.list);
    }
    this.f.blockout.showLand(p);
  }
}
