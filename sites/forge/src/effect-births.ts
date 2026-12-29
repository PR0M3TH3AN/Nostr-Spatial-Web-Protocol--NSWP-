import type * as T from "three";
import { maxRate } from "./fx-data.js";
import { legacyCompany, type FullEffect } from "./effect-style.js";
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
  private primary = 0;
  private counts: number[] = [];
  private moment?: Moment;
  wanted = 0;
  private owed: number[] = [];
  private waited: number[] = [];
  constructor(readonly style: FullEffect) { this.reset(); }
  reset() {
    this.primary = this.wanted = 0;
    this.moment = undefined;
    this.owed = this.style.layers.map(() => 0);
    this.rest();
  }
  /** Switched off: the next time it starts with a puff at once. */
  rest() { this.waited = this.style.layers.map(() => Infinity); }
  /** Goes on where another left off, so an effect that is being changed neither stutters nor starts over. */
  follow(old: Births) {
    this.primary = old.primary;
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
  // Advance the clocks even when there is room for no sprites. Count
  // companion layers arithmetically, without visiting the skipped births.
  plan(dt: number, m: Moment) {
    const { layers, each } = this.style;
    this.moment = m;
    this.wanted = 0;
    let seq = m.seq;
    const base = legacyCompany(this.style) ? seq : this.primary;
    for (let at = 0; at < layers.length; at++) {
      const every = at && layers[at].every;
      const n = every ? Math.floor((base + Math.min(this.counts[0], maxRate)) / every) - Math.floor(base / every) : this.due(at, dt, m);
      this.counts[at] = n;
      this.wanted += Math.min(n, maxRate);
      if (!every && n) seq += each ? n : 1;
    }
    return seq;
  }
  send(batch: Particles, budget: number) {
    const m = this.moment;
    if (!m) return;
    this.moment = undefined;
    const { layers, each } = this.style, { cells, scale, fade, turn } = m;
    let seq = m.seq, demand = this.wanted;
    this.wanted = 0;
    const base = legacyCompany(this.style) ? seq : this.primary;
    this.primary += this.counts[0];
    for (let at = 0; at < layers.length && budget > 0; at++) {
      const layer = layers[at], count = this.counts[at];
      if (!count || (at && layer.every)) continue;
      let group = Math.min(count, maxRate);
      if (!at) for (let k = 1; k < layers.length; k++)
        if (layers[k].every) group += Math.min(this.counts[k], maxRate);
      let room = Math.round(budget * group / demand);
      budget -= room;
      demand -= group;
      if (!each) {
        const origin = cells ? cells[(Math.imul(seq + 1, 2654435761) >>> 0) % Math.max(1, m.front)].point : m.point;
        if (room) batch.add(layer, origin, undefined, room, seq+1, origin, scale, fade, turn);
        seq++;
        continue;
      }
      // Keep a consecutive run. A regular stride through a large puff can
      // miss every even companion. The position hash spreads these seeds
      // over the stroke. After the run, advance past all discarded births.
      const samples = Math.min(count, room, maxRate);
      for (let j = 0; j < samples && room; j++) {
        const offset = j + 1, seed = seq + offset;
        const sample = (Math.imul(seed, 2654435761) >>> 0) / 4294967296;
        const origin = cells?.[Math.floor(sample * m.front)]?.point ?? m.point;
        const middle = cells && m.front && m.core ? m.core : m.point;
        const core = origin.distanceToSquared(middle) < 0.85 ? middle : origin;
        batch.add(layer, origin, undefined, 1, seed, core, scale, fade, turn);
        room--;
        if (!at) for (let k = 1; k < layers.length && room; k++) {
          const guest = layers[k];
          if (guest.every && (base + offset) % guest.every === 0) {
            batch.add(guest, origin, undefined, 1, seed, origin, scale, fade, turn);
            room--;
          }
        }
      }
      seq += count;
    }
  }
  tick(batch: Particles, dt: number, m: Moment) {
    const seq = this.plan(dt, m);
    this.send(batch, Math.min(this.wanted, batch.room));
    return seq;
  }
}

/** How bright a flickering light is at this moment, around 1. */
export function flicker(l: LightSettings, time: number) {
  const t = time * (l.pace / 100), k = l.flicker / 100;
  return 1 + k * 0.13 * Math.sin(12 * t) + k * 0.09 * Math.sin(23 * t) + k * 0.07 * Math.sin(4.7 * t);
}
