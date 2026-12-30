import type * as T from "three";
import { cardMaterial } from "./plant-card-draw.js";
import type { Card } from "./plant-card.js";
import type { CardAsk } from "./plant-card-worker.js";
import { isLow } from "./flora.js";

export type Far = { card: Card; material: ReturnType<typeof cardMaterial> };
/**
 * A tree is its full shape close by and a picture of itself beyond that. A sharp picture takes about 3 MiB of graphics
 * memory (3.75 at most), and 2.4 (3 at most) where the views from above are plainer. A world can hold any number of designs, so the
 * most planted ones have a good view from above too, the others the plainer one, and any beyond that borrow a picture
 * of their own kind: about 50 MiB, 64 at most, but for a kind that has none to borrow. A world with four designs takes about 13.
 */
export const pictureLimit = { full: 8, all: 20 };
/** The sharp picture, its views from above where there is room and where there isn't, and the quick one that is shown until it is there. */
export const pictureSize = { full: 256, above: 128, plain: 64, first: 64 };
type Plan = { above: number; from: string };
/**
 * The far pictures, taken one plant at a time in a worker. Each is asked for as soon as its plant stands somewhere, long before anyone walks
 * away from it. Until it is there the plant keeps its own full shape (planting.ts), never a rough stand-in.
 */
export class PlantCards {
  private readonly ready = new Map<string, Far>();
  private readonly asked = new Map<string, CardAsk>();
  private busy?: string;
  private worker?: Worker;
  private readonly off = typeof document === "undefined";
  /** How often the worker has failed. It gets a second chance. After that the small pictures are taken here, one at a time. */
  private failed = 0;
  /** Designs no picture can be taken of. */
  private readonly broken = new Set<string>();
  /** Plants whose picture came since the last look. */
  readonly arrived = new Set<string>();
  constructor(private readonly base: T.MeshLambertMaterial) {}

  /** A picture is still on its way. A speed test waits, or its steps would draw different trees. */
  get taking() { return this.busy !== undefined || this.asked.size > 0; }
  /** Whether its picture is there. */
  has(key: string) { return this.ready.has(this.plans.get(key)?.from ?? key); }
  get(ask: Omit<CardAsk, "tile">): Far | undefined {
    const plan = this.plans.get(ask.key), far = this.ready.get(plan?.from ?? ask.key);
    if (far || this.off) return far;
    // One that borrows only waits: the design it borrows from asks for itself, or is asked for here in its name.
    this.want(this.designs.get(plan?.from ?? ask.key) ?? ask);
    this.next();
    return undefined;
  }
  private want({ key, kind, form }: Omit<CardAsk, "tile">) {
    if (this.busy !== key && !this.asked.has(key) && !this.broken.has(key)) this.asked.set(key, { key, kind, ...(form ? { form } : {}), tile: pictureSize.first });
  }
  private readonly plans = new Map<string, Plan>();
  private readonly designs = new Map<string, Omit<CardAsk, "tile">>();
  /**
   * Which plants stand now, and how many of each. Decides once for each design, so that painting never takes the same
   * picture again, and forgets the designs that no longer stand anywhere, such as every step of a slider.
   */
  plan(designs: readonly (Omit<CardAsk, "tile"> & { count: number })[]) {
    const alive = new Map(designs.filter((d) => !isLow(d.kind)).map((d) => [d.key, d]));
    this.designs.clear();
    for (const [key, { kind, form }] of alive) this.designs.set(key, { key, kind, form });
    for (const [key, { from }] of this.plans) if (!alive.has(key) || !alive.has(from)) this.plans.delete(key);
    const own = () => [...this.plans].filter(([key, p]) => p.from === key);
    // Borrowers get their own again when there is room.
    if (own().length < pictureLimit.all) for (const [key, p] of this.plans) if (p.from !== key) this.plans.delete(key);
    for (const d of [...alive.values()].sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1))) {
      if (this.plans.has(d.key)) continue;
      const mine = own(), lender = mine.length < pictureLimit.all ? undefined : mine.map(([key]) => alive.get(key)!).filter((o) => o.kind === d.kind).sort((a, b) => b.count - a.count)[0];
      this.plans.set(d.key, lender ? { above: 0, from: lender.key } : { from: d.key, above: mine.filter(([, p]) => p.above === pictureSize.above).length < pictureLimit.full ? pictureSize.above : pictureSize.plain });
    }
    this.keep(alive);
    if (this.off) return;
    for (const [key, { from }] of this.plans) if (key === from && !this.ready.has(key)) this.want(this.designs.get(key)!);
    this.next();
  }
  private keep(alive: { has(key: string): boolean }) {
    for (const key of this.asked.keys()) if (!alive.has(key)) this.asked.delete(key);
    for (const [key, { material }] of this.ready) if (!alive.has(key)) { material.map?.dispose(); material.dispose(); this.ready.delete(key); }
  }
  add(key: string, card: Card) {
    const far = this.ready.get(key), ask = this.designs.get(key), above = this.plans.get(key)?.above ?? pictureSize.plain;
    if (far) { far.card = card; far.material.show(card); return; }
    // The first picture is a quick one. The better one waits until every plant that is asked for has its first.
    if (ask && card.tile < pictureSize.full && this.failed < 2) this.asked.set(key, { ...ask, tile: pictureSize.full, above });
    this.ready.set(key, { card, material: cardMaterial(card, this.base) });
    this.arrived.add(key);
    for (const [other, { from }] of this.plans) if (from === key) this.arrived.add(other);
  }
  private next() {
    if (this.busy !== undefined || !this.asked.size) return;
    const [key, ask] = this.asked.entries().next().value!;
    this.asked.delete(key);
    this.busy = key;
    if (this.failed > 1) { this.here(ask); return; }
    const stop = () => {
      if (this.busy !== key) return;
      this.failed++; this.busy = undefined; this.worker?.terminate(); this.worker = undefined;
      // Only the small ones from now on, if it was the second time.
      if (this.failed > 1) for (const [other, a] of this.asked) if (a.tile > pictureSize.first) this.asked.delete(other);
      if (!this.ready.has(key)) this.asked.set(key, { ...ask, tile: pictureSize.first });
      this.next();
    };
    try {
      this.worker ??= new Worker(new URL("./plant-card-worker.js", document.baseURI), { type: "module" });
      this.worker.onmessage = ({ data }: MessageEvent<{ key: string; card: Card }>) => { if (this.busy !== data.key) return; this.busy = undefined; this.add(data.key, data.card); this.next(); };
      this.worker.onerror = (e) => { e.preventDefault?.(); stop(); };
      this.worker.onmessageerror = stop;
      this.worker.postMessage(ask);
    } catch { stop(); }
  }
  /** Without a worker: about a fifth of a second for each design on a laptop, with a rest between two. */
  private here(ask: CardAsk) {
    const done = () => { this.busy = undefined; this.next(); };
    setTimeout(() => void import("./plant-card-worker.js").then(({ pictures }) => {
      if (this.designs.has(ask.key)) this.add(ask.key, pictures(ask, ask.tile));
      done();
    }).catch((e: unknown) => { this.broken.add(ask.key); console.warn("The Forge could not take this plant's picture.", e); done(); }), 250);
  }
}
