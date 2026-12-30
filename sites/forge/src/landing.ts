/**
 * A builder's change goes up while somebody stands in the world (docs/plans in the notes: "around you"). A worker works it
 * out (landing-job.ts), light shapes show it, meshes and buffers are made in slices of `LANDING_MS` between the pictures,
 * and only then do the real pieces take their place. Until that moment nothing of the world has changed: it can stop
 * between any two pictures and go on later, or not at all.
 */
import type { MeshAnswer } from "./voxel/worker.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Focus, Tile } from "./voxel/residency.js";
import { studio, type Studio } from "./voxel/studio.js";
import type { Body, Landed, LandAsk } from "./landing-job.js";
import type { RegionStage } from "./region-stage.js";
import { tooNear } from "./around.js";

/** The most work of a landing in one picture, in ms. A step that can't be split may take longer: `figures` say which. */
export const LANDING_MS = 2;
/** How long it waits for somebody who stands too near, and how often it looks. */
export const NEAR_WAIT_MS = 5000, NEAR_LOOK_MS = 500;
/** While nobody can see it, it rests; it goes on when they are back within this time. */
export const AWAY_MS = 30 * 60_000;
/** Something else changed the layout in the meantime: work it out again. */
export const CHANGED = "The world changed meanwhile.";
/** The person pressed Stop before it stood. */
export const STOPPED = "The person pressed Stop. Nothing of this was changed. Send it again once it goes on.";
export const STEP_BACK = "Step back a little, please.";
export const TOO_NEAR = "The person stands too near, and didn't step back. Nothing was changed. Send it again later, or build somewhere else.", CLOSED_IN = "That would close the person in. Leave them a way out: a door or a passage.";
/** The lists a builder's commands change. Another change goes the usual way, at once. */
const lists = new Set(["blocks", "joints", "lights", "plants", "signs", "models", "decals"]);

export type Figure = { n: number; ms: number; most: number };
/** What the Forge lends a landing. */
export interface Site<M> {
  recipe(): Recipe;
  /** The world's own words and their hash, as last worked out. */
  saved(): { root: string | null; text?: string };
  tiles(): ReadonlyMap<string, Tile> | undefined;
  focus(): Focus | undefined;
  /** Where they stand, or nothing in the overview. One object, always the same. */
  body(): Body & { head: number } | undefined;
  /** Whether nothing that stands there now is in their way when a floor lifts them this far, in metres. */
  room?(up: number): boolean;
  /** Nothing else is being changed at this moment. */
  ready(): boolean;
  /** Keeps the ground's detail as it is while a landing is worked out. */
  hold(on: boolean): boolean;
  stage(patient: { ms: number; finish?: boolean; asleep?(): boolean }): RegionStage;
  meshes(r: Recipe, a: Landed): Promise<MeshAnswer[]>;
  /** Everything that can be made beforehand. */
  prepare(stage: RegionStage, r: Recipe, a: Landed, answers: MeshAnswer[], valid: () => boolean, time: Time): Promise<M | undefined>;
  drop(made: M): void;
  /** Puts it in place. The first step changes the ground, the building, what is solid and the recipe together. */
  install(r: Recipe, a: Landed, answers: MeshAnswer[], made: M, branch: boolean): Generator<string, void>;
  /** Whether the device has it, once it stands. */
  write(root: string, text: string): Promise<void>;
  /** It stands or has failed: nothing waits for it any more. */
  stood?(): void;
  /** Words when they hold something this changes. */
  held(next: Studio): string | undefined;
}
export type Time = <T>(part: string, work: Generator<unknown, T>) => Generator<void, T>;
/** Who shows it: the builder's figure. */
export interface Show { rows(rows: Float32Array): void; built(): boolean; say(words: string): void; clear(): void }

export class Landing<M = unknown> {
  readonly figures = new Map<string, Figure>();
  /** Told to rest: no work in any picture until it is let go. */
  resting = false;
  show?: Show;
  private worker?: Worker;
  private asked = new Map<number, { done(v: unknown): void; fail(e: Error): void }>();
  private n = 0;
  /** Which world the worker has. One without a hash is sent each time: two of those needn't be the same. */
  private sent?: string | null;
  private ended = false;
  /** Off for a test: nothing of what it builds goes to the device. */
  keeps = true;
  rehearsal = false;
  /** Only while installing an approved local plan, never set by a guest. */
  plan?: { previous?: Recipe; installed?: Recipe; interrupted?: boolean };
  /** The exact rehearsal drawing installed, before later edits or command replies. */
  rehearsed?: (drawing: Recipe) => void;
  beforeSwap?: () => string | undefined;
  /** The person's own press takes something back: it is their own step, wherever they stand and whatever they hold. */
  firm = false;
  private line: Promise<unknown> = Promise.resolve();
  /** The boxes of what was worked out last. */
  private rows?: Float32Array;
  /** Whether that would stand too near to them where they are now, or lift them into something. */
  crowds() { const at = this.site.body(); return !!at && !!this.rows && tooNear(this.rows, at, this.site.room); }
  private stops = 0;
  /** The person has pressed Stop: what doesn't stand yet is dropped, and nothing begins until they let it go on. */
  private halted = false;
  halt(on: boolean) {
    this.halted = on;
    if (on) this.stops++;
  }
  constructor(private site: Site<M>, private make = () => new Worker(new URL("./release-worker.js", document.baseURI), { type: "module" })) {}
  /** The worker ends, and what is still being prepared is dropped. */
  end() {
    this.ended = true;
    this.fail("The builder has left.");
  }
  private fail(why: string) {
    this.worker?.terminate();
    this.worker = undefined;
    this.sent = undefined;
    for (const { fail } of this.asked.values()) fail(Error(why));
    this.asked.clear();
  }
  private post<T>(job: object): Promise<T> {
    if (this.ended) return Promise.reject(Error(STOPPED));
    if (!this.worker) {
      const worker = this.worker = this.make();
      worker.onerror = worker.onmessageerror = () => this.fail("The change couldn't be worked out.");
      worker.onmessage = ({ data }) => {
        const one = this.asked.get(data.n);
        this.asked.delete(data.n);
        if (data.error) this.fail(data.error); else one?.done(data.value);
      };
    }
    const n = ++this.n;
    return new Promise<T>((done, fail) => { this.asked.set(n, { done: done as (v: unknown) => void, fail }); this.worker!.postMessage({ ...job, n }); });
  }
  private ask<T>(next: Studio, only?: true): Promise<T> {
    const { root, text } = this.site.saved(), was = (this.site.recipe().studio ?? studio()) as unknown as Record<string, unknown>, now = next as unknown as Record<string, unknown>;
    if (!text) return Promise.reject(Error("The world isn't ready yet."));
    const body = this.site.body(), tiles = this.site.tiles();
    const land: LandAsk = { ...(this.plan ? {localPlan:true} : {}), ...(this.rehearsal && !this.keeps ? {rehearsal:true} : {}), change: Object.fromEntries(Object.keys(now).filter((k) => !alike(was[k], now[k])).map((k) => [k, now[k]])), gone: Object.keys(was).filter((k) => was[k] !== undefined && now[k] === undefined),
      ...(only ? { only } : { body: body && { x: body.x, y: body.y, z: body.z }, focus: this.site.focus(), tiles: tiles && [...tiles.keys()] }), ...(root && this.sent === root ? {} : { text }) };
    const answer = this.post<T>({ land });
    this.sent = root;
    return answer;
  }
  /** Whether a layout may stand: words when not. */
  async check(next: Studio): Promise<string | undefined> {
    try { return (await this.ask<{ why?: string }>(next, true)).why; }
    catch (error) {
      if (this.ended) return STOPPED;
      throw error;
    }
  }

  private note(part: string, ms: number) {
    const f = this.figures.get(part);
    if (!f) this.figures.set(part, { n: 1, ms, most: ms });
    else { f.n++; f.ms += ms; f.most = Math.max(f.most, ms); }
  }
  /** The same steps, with their time noted. A step that names itself is noted by that name. */
  private time: Time = function* (this: Landing<M>, part: string, work: Generator<unknown, unknown>) {
    for (;;) {
      const t = performance.now(), step = work.next();
      this.note(!step.done && typeof step.value === "string" ? step.value : part, performance.now() - t);
      if (step.done) return step.value;
      yield;
    }
  }.bind(this) as Time;

  /**
   * Puts a layout in place. Words when it can't be; `false` when it has to go the usual way. `branch`: a new step of Undo.
   * `swap`: asked in the moment before it stands. Words from it: it doesn't. `removeLayout`: none is there afterwards.
   */
  land(next: Studio, branch: boolean, swap?: () => string | undefined, removeLayout = false): Promise<string | false | undefined> {
    // It was made from the world as it is at this moment, also when it has to wait.
    const stops = this.stops, was = this.site.recipe().studio, { firm } = this, one = this.line.then(() => (stops === this.stops || firm ? this.place(next, branch, was, firm, swap, removeLayout) : this.halted ? STOPPED : CHANGED));
    this.line = one.catch(() => {});
    return one;
  }
  /**
   * The person's own Undo or Redo goes first: what is being prepared is worked out again after it, what is already going
   * in place comes to its end, and nothing lands between their press and their step.
   */
  async drained(){await this.line;}
  giveWay<T>(step: () => Promise<T>): Promise<T> {
    this.stops++;
    // Waiting on the worker is cancelable. An installation already swapping still
    // finishes its save on this line before Forge performs the history step.
    if(this.plan){this.plan.interrupted=true;this.end();}
    const one = this.line.then(step);
    this.line = one.catch(() => {});
    return one;
  }
  /** `firm`: the person's own step. It gives way to nobody, and isn't kept from what they hold or where they stand. */
  async place(next: Studio, branch: boolean, was = this.site.recipe().studio, firm = false, swap?: () => string | undefined, removeLayout = false): Promise<string | false | undefined> {
    const stops = this.stops, site = this.site, patient = { ms: this.plan || (this.rehearsal && !this.keeps) ? 1 : LANDING_MS, finish: false, asleep: () => this.resting }, stage = site.stage(patient);
    let made: M | undefined;
    try {
      // Ground that is being refined first comes to its end.
      while (!site.hold(true)) { await stage.flush(); if (this.ended) return "The builder has left."; }
      for (let again = 0; again < 5; again++) {
        const from = site.recipe();
        if (!firm && this.halted) return STOPPED;
        if (from.studio !== was || (!firm && stops !== this.stops)) return CHANGED;
        const valid = () => !this.ended && (firm || (!this.halted && stops === this.stops)) && site.recipe() === from && stage.idle < AWAY_MS;
        const a = await this.ask<Landed>(next);
        if (a.why) return a.why;
        this.rows = a.rows;
        if (!valid()) { if (this.ended || stage.idle >= AWAY_MS) break; continue; }
        if (a.closed && !firm) return CLOSED_IN;
        let no = firm ? undefined : await this.near(a.rows, stage, valid);
        if (no) return no;
        if (!valid()) { if (this.ended || stage.idle >= AWAY_MS) break; continue; }
        // A missing layout must be hashed and installed as absent. The
        // incremental installer always constructs a Studio, even when empty.
        if (removeLayout || a.wet || a.traced || (!a.scene && [...Object.keys(a.change), ...a.gone].some((k) => !lists.has(k)))) {
          no = firm ? undefined : site.held(next);
          return no ?? false;
        }
        const t = performance.now(), r = merged(from, a);
        this.note("merge", performance.now() - t);
        if (!firm) this.show?.rows(a.rows);
        if(a.scene)await stage.flush();
        const answers = a.keys.length ? await site.meshes(r, a) : [];
        await stage.flush();
        if (valid()) made = await site.prepare(stage, r, a, answers, valid, this.time);
        while (made && valid() && this.show && !this.show.built()) await stage.flush();
        // Their stroke or drag comes to its end first.
        for (let waited = 0; made && valid() && !site.ready(); ) {
          const s = performance.now();
          await stage.flush();
          if ((waited += Math.min(1000, performance.now() - s)) > NEAR_WAIT_MS) return "The person is in the middle of a change. Send it again later.";
        }
        // They may have moved since: looked at once more, right before it stands.
        if (!firm && made && valid() && (no = await this.near(a.rows, stage, valid))) return no;
        const body = site.body();
        if (!firm && made && valid() && body && a.built && !(await this.post<boolean>({ way: { x: body.x, y: body.y, z: body.z } }))) return CLOSED_IN;
        await stage.flush();
        if (made && valid() && site.ready()) {
          if (a.scene && !this.plan && (this.keeps || !this.rehearsal)) return STOPPED;
          if (!firm && (no = (swap ? undefined : this.beforeSwap?.()) ?? site.held(r.studio!))) return no;
          const at = firm ? undefined : site.body();
          if (at && tooNear(a.rows, at, site.room)) no = STEP_BACK;
          // Last of all: once it has said yes, the change stands.
          else if (swap && (no = swap())) return no;
          if (!no) {
            const ready = made;
            made = undefined;
            // From here on it is finished also when no more pictures come: nothing stays half in place.
            patient.finish = true;
            const install = this.time("install", site.install(r, a, answers, ready, branch));
            // A rehearsal lands its floor, low plants, each model batch, then signs on separate pictures.
            // The site has already made its one history entry by the first yield.
            try {
              if (a.scene) {
                while (!install.next().done) await stage.flush();
                if (branch && !firm) this.rehearsed?.(r);
              } else await stage.assemble(install, () => true);
              if (branch && this.plan) this.plan.installed = r;
              this.show?.clear();
              await stage.flush();
              await site.write(a.hash, a.text);
            } finally { site.stood?.(); }
            return;
          }
        }
        if (made) site.drop(made);
        made = undefined;
        if (this.ended || stage.idle >= AWAY_MS) break;
      }
      return this.ended ? "The builder has left." : !firm && this.halted ? STOPPED : stage.idle >= AWAY_MS ? "The person was away for too long. Nothing was changed." : "The person is busy just there. Send it again later.";
    } finally {
      if (made) site.drop(made);
      this.show?.clear();
      site.hold(false);
    }
  }
  /** Waits until they have stepped back. Words when they don't. */
  private async near(rows: Float32Array, stage: RegionStage, valid: () => boolean): Promise<string | undefined> {
    for (let waited = 0, looked = -NEAR_LOOK_MS, asked = false; valid(); ) {
      if (waited - looked >= NEAR_LOOK_MS) {
        looked = waited;
        const body = this.site.body();
        if (!body || !tooNear(rows, body, this.site.room)) { if (asked) this.show?.say(""); return; }
        if (!asked) { asked = true; this.show?.say(STEP_BACK); }
      }
      if (waited > NEAR_WAIT_MS) { this.show?.say(""); return TOO_NEAR; }
      const s = performance.now();
      await stage.flush();
      waited += Math.min(1000, performance.now() - s);
    }
  }
}
const alike = (a: unknown, b: unknown) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));
/** The world with the change in it. Lists that stay are the very same ones. */
export function merged(from: Recipe, a: Pick<Landed, "change" | "gone" | "format">): Recipe {
  const s = { ...(from.studio ?? studio()), ...a.change } as Studio & Record<string, unknown>, r = { ...from, studio: s };
  for (const k of a.gone) delete s[k];
  if (a.format) r.format = a.format as Recipe["format"]; else delete r.format;
  return r;
}
