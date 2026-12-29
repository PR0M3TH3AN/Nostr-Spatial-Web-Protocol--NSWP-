import { ChrActor, chrStep } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import { chrNames, type ChrName, chrExample } from "./character-examples.js";
import type { ChrPoint } from "../../../packages/sdk/src/characters/index.js";

const chrIntervals = [1, 1, 4, 7];
export class ChrCast {
  readonly actors: ChrActor[] = [];
  readonly batch: ChrBatch;
  readonly tiers: Uint8Array;
  private order: number[] = [];
  private distances: Float64Array;
  private elapsed: Uint8Array;
  private tick = 0;

  constructor(
    count: number,
    private live?: ChrActor[],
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
  frame(eye: ChrPoint) {
    this.batch.begin();
    if (!this.live)
      for (let i = 0; i < this.actors.length; i++) {
        const actor = this.actors[i];
        actor.route(this.tick * chrStep + Math.floor(i / 6) * 3.2, eye, i === 0);
      }
    if (this.tick % 14 === 0) this.select(eye);
    for (let i = 0; i < this.actors.length; i++) {
      const actor = this.actors[i],
        tier = this.tiers[i],
        binding = this.batch.bindings[i];
      this.elapsed[i]++;
      if (this.tick === 0 || (this.tick + i) % chrIntervals[tier] === 0 || this.elapsed[i] >= 7) {
        actor.pose.step(actor.root, chrStep * this.elapsed[i], actor.ground, actor.input);
        this.elapsed[i] = 0;
        binding.solve(tier);
      }
      this.batch.draw(i, tier);
    }
    this.batch.finish();
    this.tick++;
  }
  dispose() {
    this.batch.dispose();
  }
}
