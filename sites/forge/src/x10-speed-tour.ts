import {frameReadings} from "./frame-meter.js";
declare const __x10Try: boolean;
import { paceSummary } from "./quest-budget.js";
import { frameProfile, type FrameProfile } from "./frame-profile.js";
import { x10Try,x10Menu } from "./address.js";
import type { UiAction } from "nswp-sdk/ui";
import { closedAt, parts, whatItCosts, type CostTurn } from "./room-costs-plan.js";
import { HeadsetClock, type CostEnd, type CostPage } from "./room-costs.js";
import { x10, type CostSpot } from "./x10-spots.js";

export const tourSection = "x10-speed-tour";
type Result = { spot: CostSpot; line: string; tail?:FrameProfile; fps?: number; gpu?: number; turns: CostTurn[] };
interface Host {
  page?: CostPage;
  say?(message: string): void;
  busy(): boolean;
  begin(): void;
  move(spot?: CostSpot, clock?: HeadsetClock): Promise<void>;
  measure(spot: CostSpot): Promise<CostEnd> | undefined;
  stop(): CostTurn[] | void;
  restore(): void;
  refresh(): void;
  finish(why: string): void;
  sharing(): string;
}

export function sumOf(spot: CostSpot, turns: CostTurn[], note = ""): Result {
  const full = turns.filter(t => t.name === "full");
  const fps = full.reduce((n,t) => n + t.frames, 0) / full.reduce((n,t) => n + t.seconds, 0);
  const gpu = full.every(t => t.gpuMs !== null) ? full.reduce((n,t) => n + t.gpuMs!, 0) / full.length : undefined;
  const top = whatItCosts([turns], null).costs.find(c => c.part !== "nothing");
  const dearest = !top || top.ms <= 0 ? "No clear difference" : top.part === "reflections" ? "Water reflections" :
    top.part === "furniture" ? "Furniture" : (parts as Record<string,string>)[top.part];
  const graphics = gpu === undefined ? "graphics time unavailable" : gpu.toFixed(1) + " ms graphics";
  // An unsettled pass can give a rate, but cannot name a reliable winner.
  const tail = frameProfile(full);
  const app=full.flatMap(t=>frameReadings.get(t)?.work??[]).sort((a,b)=>a-b);
  const cpu=app.length?" · app p95 "+app[Math.ceil(app.length*.95)-1].toFixed(1)+" ms":"";
  const spikes = tail ? " · p95 " + tail.p95.toFixed(0) + " ms · p99 " + tail.p99.toFixed(0) + " ms" : "";
  return { spot, turns, fps, gpu, ...(tail ? {tail} : {}), line: [spot.name, fps.toFixed(1) + " fps", graphics, note || dearest].join(" · ") + spikes + cpu };
}

const putOn = "Paused: put the headset on";
/** Only the itinerary. The same RoomCosts instance warms, times, retries and reports each visit. */
export class X10Tour {
  constructor(private readonly host: Host, readonly spots: readonly CostSpot[] = x10) {}
  declare bare?: boolean;
  private generation = 0;
  private index = 0;
  private deadline?: ReturnType<typeof setTimeout>;
  clock?: HeadsetClock;
  private paused = false;
  readonly list: Result[] = [];
  running = false;
  done?: Promise<void>;
  get spot() {
    if (typeof __x10Try !== "undefined" && __x10Try && this.bare) {
      if(this.index)return undefined;
      return {...x10.find(s=>s.id==="control")!,parts:["plain","side-pictures","walls-once"]} satisfies CostSpot;
    }
    return this.spots[this.index];
  }
  get slowest() {
    // A display holds many spots at one rate. Among those within 3 % of the lowest, the one with the most graphics work is the slowest.
    if (typeof __x10Try !== "undefined" && __x10Try && this.list[0]?.spot.parts[0]==="plain") {
      const result=whatItCosts([this.list[0].turns],null);
      if(result.uneven)return "The two passes differed. Try again.";
      return result.costs.map(c=> (c.part==="plain"?"Materials and lighting":c.part==="walls-once"?"Visible walls":"Other views")+" saved "+Math.max(0,c.ms).toFixed(1)+" ms").join(" · ");
    }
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
    this.clock = this.host.page?.inXR() ? new HeadsetClock(this.host.page, away => {
      this.host.say?.(away ? putOn : "Continuing X10 · " + (this.spot?.name ?? "Going back"));
      this.host.refresh();
    }, x10Try ? Infinity : 720_000) : undefined;
    if (!x10Try && !this.clock) this.deadline = setTimeout(() => {
      if (this.running && generation === this.generation) this.end("Twelve minutes are up.");
    }, 720_000);
    return this.done = this.go(generation);
  }
  stop() { if (this.running) this.end("Stopped."); }
  private end(why: string) {
    clearTimeout(this.deadline);
    ++this.generation;
    this.paused = !!why && !!this.spot;
    if(typeof __x10Try !== "undefined" && __x10Try && this.bare)this.paused=false;
    try {
      const closed = this.host.stop();
      if (this.spot && closed?.length) this.list[this.index] = sumOf(this.spot, closed, why);
    }
    finally {
      this.host.restore();
      this.clock = undefined;
      this.running = false;
      if(typeof __x10Try !== "undefined" && __x10Try)this.bare=false;
      // Only a tour that can resume says so. The bare room test starts over.
      this.host.finish(why && why + (this.paused ? (x10Menu?" Continue from Tests.":" Continue from Travel.") : ""));
    }
  }
  private async go(generation: number) {
    try {
      this.host.begin();
      while (this.spot) {
        const spot = this.spot;
        this.host.refresh();
        await this.host.move(spot, this.clock);
        if (generation !== this.generation) return;
        if (this.clock?.expired) return this.end("Twelve minutes are up.");
        // Prioritize parts already measured as expensive on this device.
        const prior = x10Try ? this.list.filter(r => r.turns.some(t => t.name === "nothing")) : [];
        const costs = new Map(whatItCosts(prior.map(r => r.turns), null).costs.map(c => [c.part, c.ms]));
        const result = await this.host.measure(prior.length ? {
          ...spot, parts: [...spot.parts].sort((a,b) => (costs.get(b) ?? 0) - (costs.get(a) ?? 0)),
        } : spot);
        if (generation !== this.generation) return;
        if (!result) return this.end("The room closed or another test started.");
        if (result.why) {
          const closed = result.turns.slice(0, closedAt(result.order, result.turns.length));
          if (closed.length) this.list[this.index] = sumOf(spot, closed, result.why);
          return this.end(result.why);
        }
        this.list[this.index] = sumOf(spot, result.turns, result.stillChanging ? "still changing · " + result.stillChanging : "");
        this.index++;
      }
      await this.host.move(undefined, this.clock);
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
        label: "Stand still and look straight ahead. You will be moved to nine places. Each time the view goes dark for a moment. Then parts of it, such as fine textures or reflections in water, go away for a few seconds and come back: that is the test." + (x10Try ? " At 10 fps or below it also goes dark for about six seconds to measure an empty view." : "") },
      { id: "fg-x10-goes", section: "travel", kind: "line", hidden, act() {}, label: () => this.host.sharing() },
      { id: "fg-x10-speed", section: "travel", hidden: () => typeof __x10Try !== "undefined" && __x10Try && this.running && !!this.bare || !this.running && this.host.busy(),
        label: () => this.clock?.paused ? putOn + " · Stop" : this.running ? "Stop · " + (this.spot?.name ?? "Going back") : this.paused ? "Continue X10 speed test · " + this.spot!.name : "Speed test of all of X10 · about 8–12 minutes",
        act: () => { if (this.running) this.stop(); else void this.start(); } },
      ...(typeof __x10Try !== "undefined" && __x10Try ? [
        {id:"fg-x10-bare-how",section:"travel",kind:"line" as const,hidden,act(){},
          label:"The room turns gray for a few seconds at a time. That is the test. Stand still and look ahead."},
        {id:"fg-x10-bare",section:"travel",hidden:()=>this.running ? !this.bare : this.host.busy(),
          label:()=>this.running ? (this.clock?.paused ? putOn+" · Stop" : "Stop the bare room test") : "What the bare room costs · about 1 minute",
          act:()=>{
            if(this.running){if(this.bare)this.stop();return;}
            if(this.host.busy())return;
            this.bare=true;
            void this.start(false);
          }},
      ] : []),
      ...this.spots.map((s,i) => ({ id: "fg-x10-" + s.id, section, kind: "line" as const, hidden: () => !this.list[i], label: () => this.list[i]?.line ?? "", act() {} })),
      ...(x10Try?[{id:"fg-x10-target",section,kind:"line" as const,hidden:()=>this.running||!this.list.length||this.paused||!!this.bare,label:()=>paceSummary(this.list),act(){}}]:[]),
      { id: "fg-x10-slowest", section, kind: "line", hidden: () => this.running || !this.list.length || this.paused, label: () => this.slowest, act() {} },
    ];
  }
}
