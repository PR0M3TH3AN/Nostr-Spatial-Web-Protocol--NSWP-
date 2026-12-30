import { FarCast } from "./far-cast.js";
declare const __forgeFar: boolean;
import { ChrActor, chrStep } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import { chrNames, type ChrName, chrExample } from "./character-examples.js";
import type { ChrPoint } from "../../../packages/sdk/src/characters/index.js";

const chrIntervals = [1, 1, 4, 7];
export type CastCost = { selection:number; movement:number; drawing:number };
export class ChrCast {
  readonly actors: ChrActor[] = [];
  readonly batch: ChrBatch;
  readonly tiers: Uint8Array;
  private order: number[] = [];
  private distances: Float64Array;
  private elapsed: Uint8Array;
  private solved?: Uint8Array;
  private tick = 0;
  private displayChanged = false;
  pictures?: FarCast;

  constructor(
    count: number,
    private live?: ChrActor[],
    pictures: boolean | FarCast = false,
  ) {
    const drafts = new Map<ChrName, ReturnType<typeof chrExample>>();
    this.distances = new Float64Array(count);
    this.tiers = new Uint8Array(count);
    this.elapsed = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      if (live) {
        this.actors.push(live[i]);
        this.order.push(i);
        continue;
      }
      const name = chrNames[i % 6];
      if (!drafts.has(name)) drafts.set(name, chrExample(name));
      this.actors.push(new ChrActor(drafts.get(name)!, [0, -1.25, 1.35, -2.55, 2.75, -3.8][i % 6]));
      this.order.push(i);
    }
    this.batch = new ChrBatch(this.actors);
    if (typeof __forgeFar !== "undefined" && __forgeFar && pictures && this.batch.skins.length) {
      this.pictures = pictures === true ? new FarCast(this.batch, this.actors) : pictures.bind(this.batch, this.actors);
      this.solved = new Uint8Array(count).fill(255);
    }
  }
  // A display change keeps the cast, its sample cadence and elapsed fractions.
  setPictures(on: boolean) {
    if (typeof __forgeFar === "undefined" || !__forgeFar || !!this.pictures === on || !this.batch.skins.length) return;
    if (on) {
      this.pictures = new FarCast(this.batch, this.actors);
      this.solved = new Uint8Array(this.actors.length).fill(255);
    } else {
      this.pictures?.detach();
      this.pictures = undefined;
      this.solved = undefined;
    }
    this.displayChanged = true;
  }
  get needsDisplay() {
    return this.displayChanged || !!this.pictures?.needsDisplay;
  }
  // Transfer ownership before retiring the old meshes. When no fitted
  // actor survives, disposal also stops any remaining capture work.
  rebuild(actors: ChrActor[], enabled = !!this.pictures) {
    const next = new ChrCast(actors.length, actors, enabled && (this.pictures ?? true));
    if (next.pictures === this.pictures) this.pictures = undefined;
    this.dispose();
    return next;
  }
  private select(eye: ChrPoint) {
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i],
        r = a.root;
      this.distances[i] = a.input.reach ? 0 : Math.hypot(r.x - eye.x, r.y - eye.y, r.z - eye.z);
    }
    // The previous order is usually almost sorted. Reuse the same slots.
    for (let i = 1; i < this.order.length; i++) {
      const a = this.order[i];
      let k = i;
      while (k > 0) {
        const b = this.order[k - 1];
        if (this.distances[b] < this.distances[a] || (this.distances[b] === this.distances[a] && b < a)) break;
        this.order[k--] = b;
      }
      this.order[k] = a;
    }
    let full = 0,
      reduced = 0,
      far = 0;
    for (let k = 0; k < this.order.length; k++) {
      const i = this.order[k],
        d = this.distances[i],
        old = this.tiers[i];
      if (this.actors[i].figureData) {
        this.tiers[i] = d < 4 && full < 8 ? 0 : d < 12 ? 1 : d < 36 ? 2 : 3;
        if (this.tiers[i] === 0) full++;
        continue;
      }
      if (full < 4 && d < (old === 0 ? 5 : 4)) {
        this.tiers[i] = 0;
        full++;
      } else if (reduced < 8 && d < (old <= 1 ? 15 : 12)) {
        this.tiers[i] = 1;
        reduced++;
      } else if (far < 12 && d < (old <= 2 ? 36 : 30)) {
        this.tiers[i] = 2;
        far++;
      } else this.tiers[i] = 3;
    }
  }
  // Before displaying a newly placed crowd, the caller can spread the
  // first fixed tick across frames. No partial set of rows is presented.
  *prepare(eye:ChrPoint) {
    if (this.tick || !this.live || !this.pictures) return;
    this.select(eye);
    this.batch.begin(eye);
    this.pictures.begin(eye);
    for (let i=0;i<this.actors.length;i++) {
      this.pose(i,eye,false,false,undefined,true);
      yield;
    }
    this.tick++;
  }
  private pose(i:number,eye:ChrPoint,paused:boolean,redraw:boolean, cost?:CastCost, present=true) {
    const actor=this.actors[i], tier=this.tiers[i];
    const mix=this.pictures?.place(i,eye,paused) ?? 0;
    const frozen=paused && this.tick!==0;
    if (!frozen) this.elapsed[i]++;
    const sample=!frozen && (this.tick===0 || (this.pictures?.enabled && actor.gesturePending) ||
      (this.tick+i)%chrIntervals[tier]===0 || this.elapsed[i]>=7);
    if (sample) {
      actor.pose.step(actor.root,chrStep*this.elapsed[i],actor.ground,actor.input);
      actor.gesturePending=false;
      this.elapsed[i]=0;
      if (this.solved) this.solved[i]=255;
    }
    const start=cost ? performance.now() : 0;
    // Only the last tick needs a palette. A skipped sample leaves its
    // row dirty until then, even if that actor is sampled every seventh tick.
    if (mix<1 && (present || !this.pictures)) {
      if (sample || redraw || this.pictures?.refresh(i) || this.solved?.[i]===255 ||
          (frozen && this.solved?.[i]!==tier)) {
        this.batch.bindings[i].solve(tier);
        if (this.solved) this.solved[i]=tier;
      }
      this.batch.draw(i,tier);
      this.pictures?.fade(i,tier);
    }
    if(cost) cost.drawing+=performance.now()-start;
  }
  frame(eye: ChrPoint, paused=false, present=true, cost?:CastCost) {
    const start=cost ? performance.now() : 0;
    const redraw=this.needsDisplay;
    this.displayChanged=false;
    this.batch.begin(eye);
    this.pictures?.begin(eye);
    if (!this.live)
      for (let i=0;i<this.actors.length;i++) {
        const actor=this.actors[i];
        actor.route(this.tick*chrStep+Math.floor(i/6)*3.2,eye,i===0);
      }
    // A paused comparison follows the viewer. A one-off redraw between
    // ticks must keep the current tier, which controls the pose sample rate.
    if (paused ? !redraw || !this.tick : this.tick%14===0) this.select(eye);
    const selected=cost ? performance.now() : 0;
    const drawing=cost?.drawing ?? 0;
    for (let i=0;i<this.actors.length;i++) this.pose(i,eye,paused,redraw,cost,present);
    if (cost) {
      cost.selection+=selected-start;
      cost.movement+=performance.now()-selected-(cost.drawing-drawing);
    }
    if (present) {
      this.batch.finish();
      this.pictures?.finish();
    }
    if (!paused || !this.tick) this.tick++;
  }
  dispose() {
    this.pictures?.dispose();
    this.batch.dispose();
  }
}
