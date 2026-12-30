import { x10Try } from "./address.js";
import type { UiAction } from "nswp-sdk/ui";
import { parts, whatItCosts, type CostTurn } from "./room-costs-plan.js";
import type { CostEnd } from "./room-costs.js";
import { x10, type CostSpot } from "./x10-spots.js";

export const tourSection = "x10-speed-tour";
type Result = { spot: CostSpot; line: string; fps?: number; gpu?: number; turns: CostTurn[] };
interface Host {
  busy(): boolean;
  begin(): void;
  move(spot?: CostSpot): Promise<void>;
  measure(spot: CostSpot): Promise<CostEnd> | undefined;
  stop(): void;
  restore(): void;
  refresh(): void;
  finish(why: string): void;
  sharing(): string;
}

export function sumOf(spot: CostSpot, turns: CostTurn[]): Result {
  const full = turns.filter(t => t.name === "full");
  const fps = full.reduce((n,t) => n + t.frames, 0) / full.reduce((n,t) => n + t.seconds, 0);
  const gpu = full.every(t => t.gpuMs !== null) ? full.reduce((n,t) => n + t.gpuMs!, 0) / full.length : undefined;
  const top = whatItCosts([turns], null).costs.find(c => c.part !== "nothing");
  const dearest = !top || top.ms <= 0 ? "No clear difference" : top.part === "reflections" ? "Water reflections" :
    top.part === "furniture" ? "Furniture" : parts[top.part];
  const graphics = gpu === undefined ? "graphics time unavailable" : gpu.toFixed(1) + " ms graphics";
  return { spot, turns, fps, gpu, line: [spot.name, fps.toFixed(1) + " fps", graphics, dearest].join(" · ") };
}

/** Only the itinerary. The same RoomCosts instance warms, times, retries and reports each visit. */
export class X10Tour {
  constructor(private readonly host: Host, readonly spots: readonly CostSpot[] = x10) {}
  private generation = 0;
  private index = 0;
  private deadline?: ReturnType<typeof setTimeout>;
  private paused = false;
  readonly list: Result[] = [];
  running = false;
  done?: Promise<void>;
  get spot() { return this.spots[this.index]; }
  get slowest() {
    // A display holds many spots at one rate. Among those within 3 % of the lowest, the one with the most graphics work is the slowest.
    const known = this.list.filter(r => r.fps !== undefined), low = Math.min(...known.map(r => r.fps!)) * 1.03;
    const slow = known.filter(r => r.fps! <= low).sort((a,b) => (b.gpu ?? 0) - (a.gpu ?? 0) || a.fps! - b.fps!)[0];
    return slow ? "The slowest spot was " + slow.spot.name + "." : "No spot could be measured.";
  }
  start(resume = this.paused) {
    if (this.running) return this.done;
    if (this.host.busy()) return;
    if (!resume || !this.paused) { this.index = 0; this.list.length = 0; }
    this.running = true;
    const generation = ++this.generation;
    if (!x10Try) this.deadline = setTimeout(() => {
      if (this.running && generation === this.generation) this.end("Nine minutes are up.");
    }, 539_000);
    return this.done = this.go(generation);
  }
  stop() { if (this.running) this.end("Stopped."); }
  private end(why: string) {
    clearTimeout(this.deadline);
    ++this.generation;
    this.paused = !!why && !!this.spot;
    try { this.host.stop(); }
    finally {
      this.host.restore();
      this.running = false;
      this.host.finish(why);
    }
  }
  private async go(generation: number) {
    try {
      this.host.begin();
      while (this.spot) {
        const spot = this.spot;
        this.host.refresh();
        await this.host.move(spot);
        if (generation !== this.generation) return;
        // Prioritize parts already measured as expensive on this device.
        const prior = x10Try ? this.list.filter(r => r.turns.some(t => t.name === "nothing")) : [];
        const costs = new Map(whatItCosts(prior.map(r => r.turns), null).costs.map(c => [c.part, c.ms]));
        const result = await this.host.measure(prior.length ? {
          ...spot, parts: [...spot.parts].sort((a,b) => (costs.get(b) ?? 0) - (costs.get(a) ?? 0)),
        } : spot);
        if (generation !== this.generation) return;
        if (!result || result.why) {
          const why = result?.why ?? "No separate parts were available.";
          if (result && !/wasn't ready|kept changing/.test(why)) return this.end(why);
          this.list.push({ spot, turns: [], line: spot.name + " · Skipped. " + why });
        } else this.list.push(sumOf(spot, result.turns));
        this.index++;
      }
      await this.host.move();
      if (generation === this.generation) this.end("");
    } catch (error) {
      if (generation === this.generation) this.end("Could not finish the tour.");
      throw error;
    }
  }
  rows(): UiAction[] {
    const section = tourSection, hidden = () => this.running || this.host.busy();
    return [
      { id: "fg-x10-how", section: "travel", kind: "line", hidden, act() {},
        label: "Stand still and look straight ahead. You will be moved to nine places. Each time the view goes dark for a moment." + (x10Try ? " At 10 fps or below it also goes dark for about six seconds to measure an empty view." : "") },
      { id: "fg-x10-goes", section: "travel", kind: "line", hidden, act() {}, label: () => this.host.sharing() },
      { id: "fg-x10-speed", section: "travel", hidden: () => !this.running && this.host.busy(),
        label: () => this.running ? "Stop · " + (this.spot?.name ?? "Going back") : this.paused ? "Continue X10 speed test · " + this.spot!.name : x10Try ? "Speed test of all of X10 · about 8–12 minutes" : "Speed test of all of X10 · about 8 minutes",
        act: () => { if (this.running) this.stop(); else void this.start(); } },
      ...this.spots.map((s,i) => ({ id: "fg-x10-" + s.id, section, kind: "line" as const, hidden: () => !this.list[i], label: () => this.list[i]?.line ?? "", act() {} })),
      { id: "fg-x10-slowest", section, kind: "line", hidden: () => this.running || !this.list.length || this.paused, label: () => this.slowest, act() {} },
    ];
  }
}
