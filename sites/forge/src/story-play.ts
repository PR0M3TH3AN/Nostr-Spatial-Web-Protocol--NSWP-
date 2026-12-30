/**
 * A scene as it is spoken: who says what now, and when the next line comes. The same for everybody there.
 *
 * Lines aren't announced: a room says a value once a second at most. Everybody works out the same lengths from the saved text, and the
 * one who decides (world-play.ts) says how far each scene is and how long ago its line began. Never a time of day: devices' clocks differ.
 * Only the first line waits for its voice, a moment (`patience`). After that words come on time, and a voice that is late is left out.
 */
import { personOf, inScene, type Line, type Scene } from "./story-data.js";
import type { Point, Stage, StageState } from "./world-play.js";
import type { Studio } from "./voxel/studio.js";

/** Seconds that a line takes: a little more than the slowest of the kit's voices needs for it. `pace` in percent. */
export function lineLasts(text: string, pace = 100): number {
  const inside = text.trim().replace(/[.!?…\s]+$/u, "");
  return 0.6 + (text.length / 16) * (100 / pace) + 0.5 * (inside.match(/[.!?…]+(?=\s)/gu)?.length ?? 0) + 0.25 * (inside.match(/[,;:]/g)?.length ?? 0);
}
/** Metres: heard and read from here, gone from here, and back again. */
export const earshot = 12, backWithin = 6;
/** With others there, they turn to the player first, and everybody has heard of it by the first line. */
const lead = 1.2, alone = 60, apart = 0.3;
/** Seconds from the beginning that the first line waits for its voice at most. They turn to each other meanwhile. */
const patience = 2.5;
/** `line` -1: not a word yet. `held`: nobody was there for the next one. */
type Running = { line: number; at: number; held: number | undefined };
export type Speaking = { scene: number; index: number; line: Line; at: number; lasts: number };

export class StoryPlay implements Stage {
  private readonly running = new Map<number, Running>();
  /** How long each character has stood still for scenes, in seconds. Whoever walks around walks on from there. */
  private readonly still = new Map<number, number>();
  private readonly who: Set<number>[];
  private readonly lasts: number[][];
  constructor(
    readonly scenes: readonly Scene[],
    people: Studio["people"],
    private readonly at: (character: number) => Point | undefined,
    /** Where the others' eyes are. */
    private readonly others: () => Iterable<readonly [string, Point]> = () => [],
    /** One that may go along with one visitor. Only their page knows where, so its scene goes on. */
    private readonly goes: (character: number) => boolean = () => false,
    /** Whether the first line of a scene can be heard now, or never will be. */
    private readonly ready: (i: number) => boolean = () => true,
  ) {
    const pace = new Map((people ?? []).flatMap((v) => { const p = personOf(v); return p?.voice ? [[p.id, p.voice.pace] as const] : []; }));
    this.who = scenes.map(inScene);
    this.lasts = scenes.map((s) => s.lines.map((l) => lineLasts(l.text, pace.get(l.by))));
  }
  free(i: number) {
    return !!this.scenes[i] && [...this.who[i]!].every((id) => !this.busy(id));
  }
  begin(i: number) {
    const company = [...this.others()].length > 0;
    this.running.set(i, { line: company || !this.ready(i) ? -1 : 0, at: 0, held: undefined });
  }
  /** It has begun, and not a word is said yet. */
  waits(i: number) { return this.running.get(i)?.line === -1; }
  clear() { this.running.clear(); }
  /** It has a part in a scene that is being played, and stands still for it. */
  busy(id: number) {
    for (const i of this.running.keys()) if (this.who[i]!.has(id)) return true;
    return false;
  }
  /**
   * Whom it looks at: who speaks looks at whom they speak to, or at the nearest person, and the others look at who speaks. A person's
   * eyes, or the number of a character.
   */
  looks(id: number, eye: Point): Point | number | undefined {
    for (const [i, r] of this.running) {
      if (!this.who[i]!.has(id)) continue;
      const { by, to } = this.scenes[i]!.lines[Math.max(0, r.line)]!;
      if (by !== id) return by;
      if (to !== undefined) return to;
      let best = eye;
      for (const [, p] of this.others()) if (this.gap(id, p) < this.gap(id, best)) best = p;
      return best;
    }
    return;
  }
  stood(id: number) { return this.still.get(id) ?? 0; }
  /** What is being said, in every scene. While a scene waits, its last line has been said. */
  get speaking(): Speaking[] {
    return [...this.running].flatMap(([i, r]) => (r.line < 0 || r.held !== undefined ? [] : [{ scene: i, index: r.line, line: this.scenes[i]!.lines[r.line]!, at: r.at, lasts: this.lasts[i]![r.line]! }]));
  }
  /** The scene that somebody here hears and reads, if any: the nearest one, by who speaks in it. */
  heard(eye: Point): Speaking | undefined {
    let best: Speaking | undefined, least = earshot;
    for (const s of this.speaking) {
      const d = this.gap(s.line.by, eye);
      if (d <= least) { best = s; least = d; }
    }
    return best;
  }
  private gap(id: number, eye: Point) {
    const p = this.at(id);
    return p ? Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) : Infinity;
  }
  private somebody(i: number, eyes: Point[], reach: number) {
    return eyes.some((e) => [...this.who[i]!].some((id) => this.goes(id) || this.gap(id, e) <= reach));
  }
  step(dt: number, eye: Point) {
    if (!this.running.size) return;
    const eyes = [eye, ...[...this.others()].map(([, p]) => p)], standing = new Set<number>();
    for (const [i, r] of [...this.running]) {
      for (const id of this.who[i]!) standing.add(id);
      const lengths = this.lasts[i]!;
      if (r.held !== undefined) {
        r.held += dt;
        if (this.somebody(i, eyes, backWithin)) Object.assign(r, { line: r.line + 1, at: 0, held: undefined });
        else if (r.held > alone) this.running.delete(i);
        continue;
      }
      r.at += dt;
      for (;;) {
        if (r.line < 0) {
          const least = eyes.length > 1 ? lead : 0;
          if (r.at < least || (r.at < patience && !this.ready(i))) break;
          // It begins now, and not when it could have.
          Object.assign(r, { line: 0, at: Math.min(r.at - least, dt) });
        }
        const lasts = lengths[r.line]!;
        if (r.at < lasts) break;
        if (r.line === lengths.length - 1) { this.running.delete(i); break; }
        if (!this.somebody(i, eyes, earshot)) { r.at = lasts; r.held = 0; break; }
        r.at -= lasts;
        r.line++;
      }
    }
    for (const id of standing) this.still.set(id, this.stood(id) + dt);
  }
  /** What the one who decides says of it, beside what has begun. */
  state(): StageState {
    const now = [...this.running].map(([i, r]): [number, number, number, number] => [i, r.line, Math.round(1000 * r.at), r.held === undefined ? 0 : 1 + Math.round(1000 * r.held)]);
    const still = [...this.still].map(([id, s]): [number, number] => [id, Math.round(1000 * s)]);
    return { ...(now.length ? { now } : {}), ...(still.length ? { still } : {}) };
  }
  adopt({ now = [], still = [] }: StageState) {
    const on = new Set(now.map(([i]) => i));
    for (const i of this.running.keys()) if (!on.has(i)) this.running.delete(i);
    for (const [i, line, ms, held] of now) {
      const lengths = this.lasts[i], at = ms / 1000;
      if (!lengths || line >= lengths.length) continue;
      const r = this.running.get(i);
      // Heard sooner here than there: nobody takes back a word.
      if (r?.line === 0 && line < 0) continue;
      const next: Running = { line, at, held: held ? (held - 1) / 1000 : undefined };
      // Its own clock runs on between two words from the other. Only what can be noticed is put right.
      if (r && r.line === line && (r.held === undefined) === !held && Math.abs(r.at - at) < apart) continue;
      if (r && !held && r.held === undefined && Math.abs(this.along(i, r) - this.along(i, next)) < apart) continue;
      this.running.set(i, next);
    }
    for (const [id, ms] of still) this.still.set(id, ms / 1000);
  }
  private along(i: number, r: Running) {
    return r.at + (r.line < 0 ? 0 : lead) + this.lasts[i]!.slice(0, Math.max(0, r.line)).reduce((a, b) => a + b, 0);
  }
}

/**
 * How far somebody who walks around has come, on a clock of their own: it stands while they have a part in a scene, and goes on from there.
 * `still` can come late from another device. Then they wait for it, or go a little faster. They never jump.
 */
export class OwnClock {
  private at?: number;
  step(dt: number, shared: number, still: number, busy: boolean): number {
    const goal = shared - still;
    if (this.at === undefined || Math.abs(goal - this.at) > 5) return (this.at = goal);
    if (!busy) this.at += Math.min(Math.max(0, goal - this.at), 1.4 * dt);
    return this.at;
  }
}
