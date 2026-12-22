import type * as T from "three";
import { cardMaterial } from "./plant-card-draw.js";
import type { Card } from "./plant-card.js";
import type { CardAsk } from "./plant-card-worker.js";

export type Far = { card: Card; material: T.MeshLambertMaterial };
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
  get(ask: CardAsk): Far | undefined {
    const far = this.ready.get(ask.key);
    if (far || this.off) return far;
    if (this.busy !== ask.key) this.asked.set(ask.key, ask);
    this.next();
    return undefined;
  }
  /** Forgets plants that no longer stand anywhere, such as every step of a slider. */
  keep(alive: ReadonlySet<string>) {
    for (const key of this.asked.keys()) if (!alive.has(key)) this.asked.delete(key);
    for (const [key, { material }] of this.ready) if (!alive.has(key)) { material.map?.dispose(); material.dispose(); this.ready.delete(key); }
  }
  add(key: string, card: Card) {
    this.ready.set(key, { card, material: cardMaterial(card, this.base) });
    this.arrived.add(key);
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
