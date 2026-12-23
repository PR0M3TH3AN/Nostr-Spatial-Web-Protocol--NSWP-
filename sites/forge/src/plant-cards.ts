import type * as T from "three";
import { cardMaterial } from "./plant-card-draw.js";
import type { Card } from "./plant-card.js";
import type { CardAsk } from "./plant-card-worker.js";
import { isLow } from "./flora.js";

export type Far = { card: Card; material: T.MeshLambertMaterial };
/**
 * A far picture takes 2 MiB of graphics memory at the full size and 0.5 MiB at half of it. A world can hold any number of
 * designs, so the most planted ones have a full picture, others a small one, and any beyond that borrow a picture of
 * their own kind: 22 MiB at most, but for a kind that has none to borrow.
 */
export const pictureLimit = { full: 8, all: 20 };
type Plan = { tile: number; from: string };
/** The far pictures, taken one plant at a time in a worker. Until one is there, the plant keeps its solid far shape. */
export class PlantCards {
  private readonly ready = new Map<string, Far>();
  private readonly asked = new Map<string, CardAsk>();
  private busy?: string;
  private worker?: Worker;
  private off = typeof Worker === "undefined" || typeof document === "undefined";
  /** Plants whose picture came since the last look. */
  readonly arrived = new Set<string>();
  constructor(private readonly base: T.MeshLambertMaterial) {}

  /** A picture is still on its way. A speed test waits, or its steps would draw different trees. */
  get taking() { return this.busy !== undefined || this.asked.size > 0; }
  get(ask: Omit<CardAsk, "tile">): Far | undefined {
    const plan = this.plans.get(ask.key), far = this.ready.get(plan?.from ?? ask.key);
    if (far || this.off) return far;
    // One that borrows only waits: the design it borrows from asks for itself, or is asked for here in its name.
    const key = plan?.from ?? ask.key;
    if (this.busy !== key && !this.asked.has(key)) this.asked.set(key, { ...(this.designs.get(key) ?? ask), key, tile: this.plans.get(key)?.tile ?? 128 });
    this.next();
    return undefined;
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
      this.plans.set(d.key, lender ? { tile: 0, from: lender.key } : { from: d.key, tile: mine.filter(([, p]) => p.tile === 128).length < pictureLimit.full ? 128 : 64 });
    }
    this.keep(alive);
  }
  private keep(alive: { has(key: string): boolean }) {
    for (const key of this.asked.keys()) if (!alive.has(key)) this.asked.delete(key);
    for (const [key, { material }] of this.ready) if (!alive.has(key)) { material.map?.dispose(); material.dispose(); this.ready.delete(key); }
  }
  add(key: string, card: Card) {
    this.ready.set(key, { card, material: cardMaterial(card, this.base) });
    this.arrived.add(key);
    for (const [other, { from }] of this.plans) if (from === key) this.arrived.add(other);
  }
  private next() {
    if (this.busy !== undefined || !this.asked.size) return;
    const [key, ask] = this.asked.entries().next().value!;
    this.asked.delete(key);
    this.busy = key;
    const stop = () => { this.off = true; this.busy = undefined; this.asked.clear(); this.worker?.terminate(); this.worker = undefined; };
    try {
      this.worker ??= new Worker(new URL("./plant-card-worker.js", document.baseURI), { type: "module" });
      this.worker.onmessage = ({ data }: MessageEvent<{ key: string; card: Card }>) => { this.busy = undefined; this.add(data.key, data.card); this.next(); };
      this.worker.onerror = (e) => { e.preventDefault(); stop(); };
      this.worker.postMessage(ask);
    } catch { stop(); }
  }
}
