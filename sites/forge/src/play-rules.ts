import { WorldDirector } from "./world-director.js";
import type { Circuits } from "./circuits.js";
import type { Studio } from "./voxel/studio.js";

// A small vocabulary of facts about this play session. An output signal is
// never itself an input event. Imported cards cannot name code or host calls.
export const events = {
  depleted: "Health reaches zero",
  recovered: "Health back to 25%",
  "low-air": "Air drops to 25%",
  "no-air": "Tank empty",
  refill: "Air refilled",
  greeting: "First ranger greeting",
  trail: "Trail offer accepted",
  reply: "Dialogue reply",
  enter: "Enter area",
  leave: "Leave area",
};
export type PlayEvent = keyof typeof events;
export type PlayRule = {
  when: PlayEvent;
  area?: number;
  cue?: number;
  require?: number;
  channel: number;
  set: "on" | "off" | "toggle";
  once?: true;
};
export const limit = 8;
export const areaEvent = (event: PlayEvent) => event === "enter" || event === "leave";
const channel = (n: number) => Number.isInteger(n) && n >= 1 && n <= 16;

export function readRules(list: PlayRule[]) {
  if (!Array.isArray(list) || list.length > limit) throw Error("Use up to eight Director rules.");
  if (!list.length) return;
  return Array.from(list, (r): PlayRule => {
    if (!r || typeof r !== "object" || Array.isArray(r) ||
        Object.keys(r).some(k => !["when","area","cue","require","channel","set","once"].includes(k)) ||
        typeof r.when !== "string" || !Object.hasOwn(events,r.when) ||
        (areaEvent(r.when) ? !channel(r.area!) : r.area !== undefined) ||
        (r.when==="reply" ? !channel(r.cue!) : r.cue!==undefined) ||
        (r.require !== undefined && !channel(r.require)) ||
        !channel(r.channel) || !["on","off","toggle"].includes(r.set) ||
        (r.once !== undefined && r.once !== true)) throw Error("Invalid Director rule.");
    return { ...r };
  });
}

export function receivers(s: Studio, ch: number, source?: string) {
  const names = new Set<string>();
  for (const e of s.effects ?? []) {
    if (e.unlock === ch) names.add("Gate lock");
    if (e.channel !== ch || e.kind === "Probe") continue;
    if (!e.cue && (e.kind === "Crate" || (e.kind === "Glass" && !e.track) ||
        (e.kind === "Cable" && !e.winch))) continue;
    names.add(e.kind);
  }
  for (const v of s.zones ?? []) if (v.channel === ch) {
    if (v.kind === "sound") names.add("Sound zone");
    if (v.kind === "travel") names.add("Travel");
  }
  for (const p of s.signs ?? []) if (p.channel === ch && p.action !== "level") {
    if (p.action === "wind") names.add("Wind");
    if (["gate","remove","spawn"].includes(p.action)) names.add("Prop");
    if (p.id !== source && (p.next || p.switch)) names.add("Sign");
  }
  if (s.models?.some(m => m.poses.some(p => p.track && p.channel === ch))) names.add("Studio");
  if (s.game?.pieces.some(p => p.channel === ch && (p.value === "signal" || p.show === "signal"))) names.add("HUD");
  if(s.ranger?.actor?.dialogue?.some(b=>b.replies.some(r=>r.require===ch))) names.add("Dialogue");
  if (s.rules?.some(r => r.require === ch)) names.add("Condition");
  return [...names];
}

export function traceLabel(s: Studio, e?: Circuits["trace"][number]) {
  if (!e) return "";
  const title = s.signs?.find(p => p.id === e.source)?.text ??
    s.zones?.find(z => z.id === e.source)?.kind ?? e.source;
  const label = title.slice(0, 20) + " → " + e.channel;
  if (e.reason) return label + " · " + e.reason;
  const to = receivers(s, e.channel, e.source);
  return label + (e.on ? " ON" : " OFF") + (to.length ? " → " + to.join(", ") : "");
}

export function describe(r: PlayRule) {
  return events[r.when] + (r.cue ? " " + r.cue : "") + (r.area ? " " + r.area : "") + (r.require ? " if " + r.require + " on" : "") +
    " → " + r.channel + " " + r.set;
}

export class PlayRules {
  private director: WorldDirector;
  private depleted = false;
  private low = false;
  private empty = false;
  private greeted = false;
  private done = 0;

  constructor(private readonly cards: PlayRule[], private readonly signals: Circuits) {
    this.director = new WorldDirector({
      id: "forge-play",
      rules: cards.map((r, i) => ({
        id: "rule-" + (i + 1), when: r.when,
        ...((r.area || r.cue) ? { if: [{ value: { is: r.area ?? r.cue! } }] } : {}),
        do: [{ call: "output", with: { slot: i } }],
      })),
    }, { agents: () => [], calls: { output: a => this.output(Number(a.slot)) } });
    this.director.begin();
  }
  get completed() { return this.done; }
  // Resume edge detectors without publishing any event, even on the next frame.
  resume(done: number, greeted: boolean, air: number, newPlayer = false) {
    // Loading an older checkpoint must never re-arm a completed one-shot.
    this.done = newPlayer ? 0 : this.done | done;
    this.greeted = greeted;
    this.low = air <= 25;
    this.empty = air <= 0;
  }
  private output(i: number) {
    const r = this.cards[i], ch = r.channel;
    if (this.done & (1 << i)) return;
    const source = "Rule " + (i + 1) + " · " + r.when;
    if (r.require && !this.signals.active(r.require)) {
      this.signals.refused(ch, source, `NEEDS ${r.require}`);
      return;
    }
    const on = r.set === "toggle" ? !this.signals.steady(ch) : r.set === "on";
    if (on === this.signals.steady(ch)) {
      this.signals.refused(ch, source, on ? "ALREADY ON" : "ALREADY OFF");
      return;
    }
    if (r.once) this.done |= 1 << i;
    this.signals.send(ch, on, source);
  }
  area(event: "enter" | "leave", ch: number) {
    this.director.happen({ name: event, value: ch });
  }
  reply(cue: number) {
    this.director.happen({name:"reply",value:cue});
  }
  trail() {
    this.director.happen("trail");
  }
  refill() {
    this.low = this.empty = false;
    this.director.happen("refill");
  }
  // No allocations or Director calls while the readings are stable.
  sample(health: number, air: number, greeted: boolean) {
    if (health <= 0 && !this.depleted) {
      this.depleted = true;
      this.director.happen("depleted");
    } else if (health >= 25 && this.depleted) {
      this.depleted = false;
      this.director.happen("recovered");
    }
    if (air <= 25 && !this.low) {
      this.low = true;
      this.director.happen("low-air");
    }
    if (air <= 0 && !this.empty) {
      this.empty = true;
      this.director.happen("no-air");
    }
    if (greeted && !this.greeted) {
      this.greeted = true;
      this.director.happen("greeting");
    }
  }
}
