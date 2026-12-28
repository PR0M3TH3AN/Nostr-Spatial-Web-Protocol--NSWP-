import type * as T from "three";
import { maxRate } from "./fx-data.js";
import type { FullEffect } from "./effect-style.js";
import type { LightSettings } from "./effect-fields.js";
import type { Particles } from "./particles.js";

type Cells = readonly { point: T.Vector3 }[];
export type Moment = {
  loop: boolean;
  /** Its first frame since it was switched on: a burst goes off now. */
  started: boolean;
  /** How many are born against what the settings say, for the length of a stroke and the distance to the visitor. */
  amount: number; lod: number; scale: number; fade: number;
  /** Which way the placed effect is turned, in radians. */
  turn?: number;
  seq: number;
  point: T.Vector3;
  /** A painted stroke: its cells, and how far along them the effect has spread. */
  cells?: Cells; front: number; core?: T.Vector3;
};

/** Brings the particles of one placed effect into the world, layer by layer. The editor's preview plays through it too. */
export class Births {
  private owed: number[] = [];
  private waited: number[] = [];
  constructor(readonly style: FullEffect) { this.reset(); }
  reset() {
    this.owed = this.style.layers.map(() => 0);
    this.rest();
  }
  /** Switched off: the next time it starts with a puff at once. */
  rest() { this.waited = this.style.layers.map(() => Infinity); }
  /** Goes on where another left off, so an effect that is being changed neither stutters nor starts over. */
  follow(old: Births) {
    this.style.layers.forEach((_, i) => {
      if (old.owed[i] === undefined) return;
      this.owed[i] = old.owed[i];
      this.waited[i] = old.waited[i];
    });
    return this;
  }
  private due(at: number, dt: number, m: Moment) {
    const layer = this.style.layers[at];
    this.owed[at] += dt * layer.rate * m.amount;
    if (!m.loop) {
      this.owed[at] %= 1;
      return m.started ? Math.ceil(layer.rate * m.lod) : 0;
    }
    if (layer.puff) {
      // Everything born since the last puff goes off together. The first one doesn't keep anybody waiting.
      this.waited[at] += dt * 1000;
      if (this.waited[at] < layer.puff) return 0;
      const first = this.waited[at] === Infinity;
      this.waited[at] = 0;
      if (first) this.owed[at] = (layer.puff / 1000) * layer.rate * m.amount;
    }
    const count = Math.floor(this.owed[at]);
    this.owed[at] %= 1;
    return count;
  }
  tick(batch: Particles, dt: number, m: Moment) {
    const { layers, each } = this.style, { cells, scale, fade, turn } = m;
    let seq = m.seq;
    for (let at = 0; at < layers.length; at++) {
      const layer = layers[at];
      if (at && layer.every) continue;
      const count = this.due(at, dt, m);
      if (!count) continue;
      if (!each) {
        const origin = cells ? cells[(Math.imul(seq + 1, 2654435761) >>> 0) % Math.max(1, m.front)].point : m.point;
        batch.add(layer, origin, undefined, count, ++seq, origin, scale, fade, turn);
        continue;
      }
      // Keep each tongue local on long strokes. Sample once per birth,
      // independent of frame batching, even at low frame rates.
      for (let j = 0; j < Math.min(count, maxRate); j++) {
        ++seq;
        // Consecutive multiplicative hashes modulo small cell counts
        // can revisit a single strip. Select with the high bits instead.
        const sample = (Math.imul(seq, 2654435761) >>> 0) / 4294967296;
        const origin = cells?.[Math.floor(sample * m.front)]?.point ?? m.point;
        const middle = cells && m.front && m.core ? m.core : m.point;
        const core = origin.distanceToSquared(middle) < 0.85 ? middle : origin;
        batch.add(layer, origin, undefined, 1, seq, core, scale, fade, turn);
        if (!at) for (let k = 1; k < layers.length; k++) {
          const guest = layers[k];
          if (guest.every && seq % guest.every === 0) batch.add(guest, origin, undefined, 1, seq, origin, scale, fade, turn);
        }
      }
    }
    return seq;
  }
}

/** How bright a flickering light is at this moment, around 1. */
export function flicker(l: LightSettings, time: number) {
  const t = time * (l.pace / 100), k = l.flicker / 100;
  return 1 + k * 0.13 * Math.sin(12 * t) + k * 0.09 * Math.sin(23 * t) + k * 0.07 * Math.sin(4.7 * t);
}
