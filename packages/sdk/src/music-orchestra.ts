/**
 * WHERE PLAYERS GO, when a world doesn't say (NSWP-18, "A stage": `players`): an orchestra laid out as one sits before
 * a choir, every player facing the conductor.
 *
 * - On rings about the conductor's mark, toward the choir, 2.3 m out and then every 1.2 m (the Cathedral's own marks
 *   for an orchestra of nineteen), each ring's places 1.2 m apart in a straight line, within 61° either side of the line to
 *   the choir, further round only where the choir leaves no room; a ring part filled, even about the middle, or half a
 *   place round where that would put a player straight behind another.
 * - Strings first, on the inner rings, from the audience's left: violins (the firsts before the seconds), violas,
 *   cellos, basses. Winds and any other instrument on the ring after the strings'. Keys at the audience's left side of
 *   everyone, turned across the stage and a little toward the choir, so its hands are seen (the organ's console).
 * - No place within a seated player's reach of the choir's rows or their risers.
 *
 * A world's own `players` wins, part by part: only the parts it leaves out are placed here. The same instruments are
 * placed the same way whichever work is playing: by what they are and their names, not by where a work lists them.
 */
import type { InstrumentDecl } from "./music-instruments.js";
import { hypot } from "@nswp/core";

export interface PlayerPlace {
  x: number;
  z: number;
  /** Radians about y, 0 toward the audience (+z). */
  facing: number;
}

interface Rows {
  rows: readonly { back: number; up: number }[];
  parts: Record<string, { row: number; from: number; to: number }>;
  conductor?: { x: number; z: number };
}

/** How far apart players sit, and the rings they sit on: the first ring's radius and how much further each next is. */
export const ORCHESTRA = { apart: 1.2, firstRing: 2.3, ringsApart: 1.2, spread: (61 * Math.PI) / 180, widest: (88 * Math.PI) / 180, clearOfChoir: 0.8, hidden: 0.4 };

/** Strings in the order they sit from the audience's left; any other instrument after them. */
const STRINGS = ["violin", "viola", "cello", "contrabass"];
const family = (d: InstrumentDecl) => (d.kind === "keys" ? 2 : STRINGS.includes(d.id) ? 0 : 1);

/** The front of the choir: the nearest edge to the audience of any row or riser a part stands on. */
export function choirFront(stage: Rows): number {
  const used = new Set(Object.values(stage.parts).map((p) => p.row));
  let front = -Infinity;
  stage.rows.forEach((r, i) => {
    if (!used.has(i)) return;
    // A riser is 1.2 m deep about its row's line; singers on the floor stand 0.23 m behind it, a body's depth.
    front = Math.max(front, -r.back + (r.up > 0 ? 0.6 : 0.3));
  });
  return Number.isFinite(front) ? front : 0;
}

/**
 * Where each instrument part's player sits, by its part's id, for the parts the world's `players` leaves out. `parts`
 * are every instrument part on the stage: this work's and those waiting through it.
 */
export function orchestraLayout(stage: Rows & { players?: Record<string, PlayerPlace> }, parts: readonly { id: string; label: string; instrument: InstrumentDecl }[]): Record<string, PlayerPlace> {
  const own = stage.players ?? {};
  const todo = parts.filter((p) => !own[p.id]);
  const out: Record<string, PlayerPlace> = {};
  if (!todo.length) return out;
  const clear = choirFront(stage) + ORCHESTRA.clearOfChoir;
  const c = stage.conductor ?? { x: 0, z: clear + ORCHESTRA.firstRing + 1 };
  const facingConductor = (x: number, z: number) => Math.atan2(c.x - x, c.z - z);
  const byName = (a: (typeof todo)[number], b: (typeof todo)[number]) =>
    family(a.instrument) - family(b.instrument) ||
    (STRINGS.indexOf(a.instrument.id) + 1 || 99) - (STRINGS.indexOf(b.instrument.id) + 1 || 99) ||
    a.instrument.id.localeCompare(b.instrument.id) ||
    a.label.localeCompare(b.label, "en", { numeric: true }) ||
    a.id.localeCompare(b.id, "en", { numeric: true });
  const sorted = [...todo].sort(byName);
  const seated = sorted.filter((p) => p.instrument.kind !== "keys");
  const keys = sorted.filter((p) => p.instrument.kind === "keys");
  const taken: { x: number; z: number }[] = [...Object.values(own)];
  const free = (x: number, z: number) => taken.every((t) => hypot(t.x - x, t.z - z) >= ORCHESTRA.apart - 1e-9);

  /** A ring's free places, from the audience's left, within `spread` either side, or further round if none fit. */
  const placesOn = (r: number): { x: number; z: number }[] => {
    for (const span of [ORCHESTRA.spread, ORCHESTRA.widest]) {
      // 1.2 m apart in a straight line, not along the arc.
      const step = 2 * Math.asin(Math.min(1, ORCHESTRA.apart / (2 * r)));
      const n = Math.floor((2 * span) / step + 1e-9);
      const at: { x: number; z: number }[] = [];
      for (let k = 0; k <= n; k++) {
        const a = -(n * step) / 2 + k * step;
        const x = c.x + r * Math.sin(a);
        const z = c.z - r * Math.cos(a);
        if (z >= clear && free(x, z)) at.push({ x, z });
      }
      if (at.length) return at;
    }
    return [];
  };

  /**
   * Just `k` places on a ring, 1.2 m apart and centred on the line to the choir, or null where one isn't free: a family's
   * last ring, part filled, sits even about the middle, two winds in the gaps between the strings before them rather
   * than one straight behind the middle string (the trial's pictures: hidden from the middle of the nave).
   */
  const centredOn = (r: number, k: number): { x: number; z: number }[] | null => {
    const step = 2 * Math.asin(Math.min(1, ORCHESTRA.apart / (2 * r)));
    const placed = (shift: number) =>
      Array.from({ length: k }, (_, i) => {
        const a = -((k - 1) * step) / 2 + i * step + shift;
        return { x: c.x + r * Math.sin(a), z: c.z - r * Math.cos(a) };
      });
    const fits = (at: { x: number; z: number }[]) => at.every((p) => p.z >= clear && free(p.x, p.z));
    // Never straight behind a player nearer the audience: seen from the nave, one hides the other (one oboe behind the
    // middle string of five, in the trial's pictures). Then half a place round, toward the audience's left (-x, the
    // violins' side).
    const behind = (at: { x: number; z: number }[]) => at.some((p) => taken.some((t) => t.z > p.z && Math.abs(t.x - p.x) < ORCHESTRA.hidden));
    const even = placed(0);
    if (fits(even) && !behind(even)) return even;
    const half = placed(-step / 2);
    if (fits(half) && !behind(half)) return half;
    return fits(even) ? even : null;
  };

  // Strings, then the rest, ring by ring; each family starts on a ring of its own, filling its rings from the inside,
  // the last one's places centred on its middle; then its players sit across them from the audience's left.
  let ring = 0;
  for (const fam of [0, 1]) {
    const players = seated.filter((p) => family(p.instrument) === fam);
    const chosen: { x: number; z: number }[] = [];
    while (chosen.length < players.length) {
      const r = ORCHESTRA.firstRing + ring * ORCHESTRA.ringsApart;
      ring++;
      if (ring > 40) throw new Error("orchestraLayout: no room for every player");
      const at = placesOn(r);
      const want = Math.min(at.length, players.length - chosen.length);
      const from = Math.floor((at.length - want) / 2);
      chosen.push(...((want < at.length && centredOn(r, want)) || at.slice(from, from + want)));
    }
    chosen.sort((a, b) => a.x - b.x);
    players.forEach((p, i) => {
      const { x, z } = chosen[i]!;
      out[p.id] = { x, z, facing: facingConductor(x, z) };
      taken.push({ x, z });
    });
  }

  // Keys at the audience's left of everyone, a console's width further each, turned across and toward the choir.
  const leftmost = Math.min(c.x, ...taken.map((t) => t.x), ...Object.values(stage.parts).map((p) => p.from));
  keys.forEach((p, i) => {
    const x = leftmost - 1.6 - i * 1.8;
    out[p.id] = { x, z: clear + 0.4, facing: (2 * Math.PI) / 3 };
    taken.push({ x, z: clear + 0.4 });
  });
  return out;
}
