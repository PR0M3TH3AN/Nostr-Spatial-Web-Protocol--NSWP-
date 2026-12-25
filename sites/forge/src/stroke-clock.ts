/**
 * How long the ground takes to follow the hand, read where a visitor would see it: at the end of the frame that shows it.
 * While drawing, a batch is timed from the oldest point it adds. After letting go, from the release to the finished ground.
 * Times only. Nothing here leaves the page.
 */
export type StrokeBatch = { asked: number; sent: number; points: number; patches: number; answered?: number; drawn?: number; shown?: number; workMs?: number; slowestMs?: number };
export type StrokeEnd = { id: number; began: number; released: number; /** Its finished ground was seen, before the shore, the plants and the saving. */ ground?: number; started?: number; prepared?: number; meshed?: number; drawn?: number; shown?: number; patches?: number; workMs?: number; slowestMs?: number };
type Work = { fieldMs: number; meshMs: number }[];

const KEEP = 600;
const cost = (answers: Work) => {
  let workMs = 0, slowestMs = 0;
  for (const a of answers) {
    workMs += a.fieldMs + a.meshMs;
    slowestMs = Math.max(slowestMs, a.fieldMs + a.meshMs);
  }
  return { workMs, slowestMs };
};

export class StrokeClock {
  readonly batches: StrokeBatch[] = [];
  readonly ends: StrokeEnd[] = [];
  private began = 0;
  private oldest?: number;
  private points = 0;
  private waiting: (StrokeBatch | StrokeEnd)[] = [];
  private grounds: StrokeEnd[] = [];

  clear() { this.batches.length = this.ends.length = this.waiting.length = this.grounds.length = 0; this.drop(); }
  /** Points that will not be shown: the stroke ended or was cancelled first. */
  drop() { this.oldest = undefined; this.points = 0; }
  begin(now: number) { this.drop(); this.began = now; }
  point(now: number) { this.oldest ??= now; this.points++; }
  send(now: number, patches: number): StrokeBatch {
    const batch = { asked: this.oldest ?? now, sent: now, points: this.points, patches };
    this.drop();
    return batch;
  }
  drew(batch: StrokeBatch, answered: number, now: number, answers: Work) {
    Object.assign(batch, { answered, drawn: now }, cost(answers));
    if (this.batches.push(batch) > KEEP) this.batches.shift();
    this.waiting.push(batch);
  }
  release(id: number, now: number) {
    this.drop();
    if (this.ends.push({ id, began: this.began, released: now }) > KEEP) this.ends.shift();
  }
  /** The finished ground up to this stroke is in the scene; what follows from it isn't yet. */
  ground(id: number) { this.grounds.push(...this.ends.filter((end) => end.id <= id && end.drawn === undefined && end.ground === undefined)); }
  /** One commit can finish several strokes released while an earlier one was still being made. */
  land(id: number, at: { started: number; prepared: number; meshed: number }, now: number, answers: Work) {
    for (const end of this.ends) {
      if (end.id > id || end.drawn !== undefined) continue;
      Object.assign(end, at, { drawn: now, patches: answers.length }, cost(answers));
      this.waiting.push(end);
    }
  }
  /** After the world is drawn. */
  frame(now: number) {
    for (const end of this.grounds) end.ground = now;
    this.grounds.length = 0;
    if (!this.waiting.length) return;
    for (const item of this.waiting) item.shown = now;
    this.waiting.length = 0;
  }

  /** Shortest and longest, in ms, once there is something to read. */
  reading() {
    const range = (values: number[]) => values.length ? [Math.min(...values), Math.max(...values)].map(Math.round) as [number, number] : undefined;
    return {
      behind: range(this.batches.flatMap((b) => b.shown === undefined ? [] : b.shown - b.asked)),
      after: range(this.ends.flatMap((e) => e.shown === undefined ? [] : e.shown - e.released)),
    };
  }
}
