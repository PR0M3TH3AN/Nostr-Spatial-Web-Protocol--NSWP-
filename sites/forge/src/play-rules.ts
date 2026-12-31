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
  objective: "Room objective",
};
export type PlayEvent = keyof typeof events;
export type PlayRule = {
  when: PlayEvent;
  area?: number;
  cue?: number;
  input?: number;
  title?: string;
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
  const rules = Array.from(list, (r): PlayRule => {
    if (!r || typeof r !== "object" || Array.isArray(r) ||
        Object.keys(r).some(k => !["when","area","cue","title","input","require","channel","set","once"].includes(k)) ||
        typeof r.when !== "string" || !Object.hasOwn(events,r.when) ||
        (areaEvent(r.when) ? !channel(r.area!) : r.area !== undefined) ||
        (r.when==="reply" ? !channel(r.cue!) : r.cue!==undefined) ||
        (r.when === "objective"
          ? !channel(r.input!) || r.channel === r.input || r.channel === r.require ||
            r.set !== "on" || !r.once || typeof r.title !== "string" || !r.title.trim() ||
            r.title.length > 40 || /[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/.test(r.title)
          : r.input !== undefined || r.title !== undefined) ||
        (r.require !== undefined && !channel(r.require)) ||
        !channel(r.channel) || !["on","off","toggle"].includes(r.set) ||
        (r.once !== undefined && r.once !== true)) throw Error("Invalid Director rule.");
    return { ...r };
  });
  for (const r of rules) if (r.when === "objective" && rules.some(other => other !== r && other.channel === r.channel))
    throw Error("Give each room objective a dedicated output channel.");
  return rules;
}

export function receivesEffect(e: NonNullable<Studio["effects"]>[number], ch:number) {
  return e.channel === ch && e.kind !== "Probe" &&
    (!!e.cue || !(e.kind === "Crate" || (e.kind === "Glass" && !e.track) || (e.kind === "Cable" && !e.winch)));
}

export function receivers(s: Studio, ch: number, source?: string) {
  const names = new Set<string>();
  for (const e of s.effects ?? []) {
    if (e.unlock === ch) names.add("Gate lock");
    if (!receivesEffect(e,ch)) continue;
    names.add(e.kind);
  }
  for (const v of s.zones ?? []) if (v.channel === ch) {
    if (v.kind === "sound") names.add("Sound zone");
    if (v.kind === "travel") names.add("Travel");
  }
  for (const p of s.signs ?? []) if (p.channel === ch && p.action !== "level" && p.action !== "benchmark") {
    if (p.action === "wind") names.add("Wind");
    if (["gate","remove","spawn"].includes(p.action)) names.add("Prop");
    if (p.id !== source && (p.next || p.switch)) names.add("Sign");
  }
  if (s.models?.some(m => m.poses.some(p => p.track && p.channel === ch))) names.add("Studio");
  if (s.game?.pieces.some(p => p.channel === ch && (p.value === "signal" || p.show === "signal"))) names.add("HUD");
  if(s.ranger?.actor?.dialogue?.some(b=>b.replies.some(r=>r.require===ch))) names.add("Dialogue");
  if (s.rules?.some(r => r.require === ch || r.input === ch)) names.add("Condition");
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
  if (r.when === "objective") return r.title + " · " + r.input + (r.require ? " + " + r.require : "") + " → " + r.channel;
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
  readonly roomInputs: number = 0;
  readonly roomOutputs: number = 0;
  private roomSlots = 0;
  private sampled = -1;

  constructor(private readonly cards: PlayRule[], private readonly signals: Circuits) {
    for (const [i, r] of cards.entries()) {
      if (r.when !== "objective") continue;
      this.roomSlots |= 1 << i;
      this.roomInputs |= 1 << (r.input! - 1);
      if (r.require) this.roomInputs |= 1 << (r.require - 1);
      this.roomOutputs |= 1 << (r.channel - 1);
    }
    this.director = new WorldDirector({
      id: "forge-play",
      rules: cards.map((r, i) => ({
        id: "rule-" + (i + 1), when: r.when,
        ...(r.when === "objective" ? { if: [{ value: { is: i + 1 } }] } : (r.area || r.cue) ? { if: [{ value: { is: r.area ?? r.cue! } }] } : {}),
        do: [{ call: "output", with: { slot: i } }],
      })),
    }, { agents: () => [], calls: { output: a => this.output(Number(a.slot)) } });
    this.director.begin();
  }
  // Only the current simulator evaluates these. A completion is itself a
  // persistent machine level, so a new host inherits it without firing events.
  get roomState() { return this.signals.levels & (this.roomInputs | this.roomOutputs); }
  updateRoom() {
    if (!this.roomOutputs || this.sampled === this.roomState) return;
    // A latched output may satisfy another card earlier in the list.
    for (let pass = 0; pass < this.cards.length; pass++) {
      this.sampled = this.roomState;
      for (let i = 0; i < this.cards.length; i++) {
        const r = this.cards[i];
        if (r.when === "objective" && !this.signals.steady(r.channel) &&
            this.signals.steady(r.input!) && (!r.require || this.signals.steady(r.require)))
          this.director.happen({ name: "objective", value: i + 1 });
      }
      if (this.sampled === this.roomState) break;
    }
    this.sampled = this.roomState;
  }
  get completed() { return this.done; }
  // Resume edge detectors without publishing any event, even on the next frame.
  resume(done: number, greeted: boolean, air: number, newPlayer = false) {
    // Loading an older checkpoint must never re-arm a completed one-shot.
    this.done = newPlayer ? 0 : this.done | (done & ~this.roomSlots);
    this.greeted = greeted;
    this.low = air <= 25;
    this.empty = air <= 0;
  }
  private output(i: number) {
    const r = this.cards[i], ch = r.channel;
    if (r.when === "objective") {
      this.signals.completeObjective(ch, i + 1);
      return;
    }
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
