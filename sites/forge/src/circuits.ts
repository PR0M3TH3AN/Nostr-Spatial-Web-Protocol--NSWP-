import { button, type Sign, type Signal } from "./signs.js";
import { PlayRules, type PlayRule } from "./play-rules.js";
import { WorldDirector } from "./world-director.js";
// Play state is local and never mutates the recipe. Subscribers can drive
// authored effects without allowing a note to name arbitrary host methods.
export type Refusal =
  | "OBJECTIVE" | "LOCKED" | "NO TRACK" | "OUT OF REACH" | "NO DESTINATION" | "NO BINDING"
  | "ALREADY ON" | "ALREADY OFF" | `NEEDS ${number}`
  | "TANK FULL" | "SURFACE FIRST" | "NO FILTERS" | "REFILL REFUSED"
  | "BLOCKED" | "JAMMED" | "QUENCHED" | "MASKED" | "UNDERWATER" | "NO SURFACE" | "SILENT";
export class Circuits {
  private director?: WorldDirector;
  rules?: PlayRules;
  startRules(cards?: PlayRule[]) {
    this.rules = cards?.length ? new PlayRules(cards, this) : undefined;
  }
  private readonly volumes = new WorldDirector(
    {
      id: "forge-volumes",
      rules: ["enter", "leave", "use", "menu", "trail"].map((event) => ({
        id: "zone-" + event,
        when: event,
        do: [{ call: event }],
      })),
    },
    {
      agents: () => [],
      calls: {
        enter: () => this.emit(true),
        leave: () => this.emit(false),
        use: () => this.emit(true),
        trail: (_, event) => {
          const channel = event.value;
          if (channel !== undefined && !this.active(channel)) this.send(channel, true, "ranger");
        },
        menu: (_, event) => {
          const channel = event.value;
          if (channel !== undefined) this.send(channel, !this.active(channel), "game-menu");
        },
      },
    },
  );
  revealTrail(channel: number) {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw Error("Invalid channel.");
    this.volumes.happen({ name: "trail", value: channel });
    this.rules?.trail();
  }
  toggleFromMenu(channel: number) {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw Error("Invalid channel.");
    this.volumes.happen({ name: "menu", value: channel });
  }
  private zone?: { id: string; channel: number };
  private emit(on: boolean) {
    if (this.zone) this.send(this.zone.channel, on, this.zone.id);
  }
  volume(p: { id: string; channel: number }, event: "enter" | "leave" | "use") {
    this.zone = p;
    try {
      this.volumes.happen(event);
      if (event !== "use") this.rules?.area(event, p.channel);
    } finally {
      this.zone = undefined;
    }
  }
  // A hold is a temporary layer over steady machine levels. The room
  // exchanges each player's current contribution separately, never events.
  private remote = 0;
  private held?: Sign;
  private mask = 0;
  // Network the persistent switch even if a second player is holding its
  // channel high. Replaying "on" here could start a sound or open a door.
  private switches = new Set<(channel: number, source: string) => void>();
  onSwitch(fn: (channel: number, source: string) => void) {
    this.switches.add(fn);
    return () => this.switches.delete(fn);
  }
  get holdMask() { return this.mask; }
  get localHold() { return this.held ? 1 << (this.held.channel - 1) : 0; }
  private bits = 0;
  get levels() { return this.bits; }
  steady(channel: number) {
    return channel >= 1 && channel <= 16 && Number.isInteger(channel) && !!(this.bits & (1 << (channel - 1)));
  }
  remoteHolds(bits: number) {
    const next = bits & this.mask & ~(this.rules?.roomOutputs ?? 0);
    if (this.remote === next) return;
    this.remote = next;
    this.refresh?.();
  }
  release() {
    const p = this.held;
    if (!p) return;
    this.held = undefined;
    if (!this.active(p.channel)) this.notify(p.channel, false, p.id, "toggle");
  }
  configure(list: Sign[]) {
    this.release();
    this.remote = this.mask = 0;
    for (const p of list) if (p.hold) this.mask |= 1 << (p.channel - 1);
    this.director = new WorldDirector(
      {
        id: "forge-panels",
        rules: list
          .filter((p) => button(p) && p.action !== "level" && p.action !== "benchmark")
          .map((p) => ({
            id: "switch-" + p.id,
            when: "press-" + p.id,
            do: [{ call: "panel", with: { id: p.id } }],
          })),
      },
      {
        agents: () => [],
        calls: {
          panel: (args) => {
            const p = list.find((p) => p.id === args.id);
            if (p?.hold) {
              if (!this.held) {
                const already = this.active(p.channel);
                this.held = p;
                if (!already) this.notify(p.channel, true, p.id, "toggle");
              }
            } else if (p)
              this.send(
                p.channel,
                p.action === "start" || (p.action !== "stop" && !this.active(p.channel)),
                p.id,
                p.action,
              );
          },
        },
      },
    );
    this.director.begin();
  }
  readonly trace: (Signal & { reason?: string })[] = [];
  // Refused actions belong in the local playtest log only. They must never
  // notify a listener, change a channel, travel, or become room messages.
  refused(channel: number, source: string, reason: Refusal) {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16) return;
    this.trace.unshift({ channel, on: this.active(channel), source, action: "director", reason });
    if (this.trace.length > 16) this.trace.pop();
  }
  private reserved(ch: number) {
    return !!((this.rules?.roomOutputs ?? 0) & (1 << (ch - 1)));
  }
  completeObjective(channel: number, slot: number) {
    if (!this.reserved(channel) || this.steady(channel)) return;
    const bit = 1 << (channel - 1);
    this.reconcile(bit, bit);
    this.trace.unshift({ channel, on: true, source: "Objective " + slot, action: "director" });
    if (this.trace.length > 16) this.trace.pop();
  }
  private listeners = new Set<(s: Signal) => void>();
  onSignal(listener: (s: Signal) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  active(channel: number) {
    return this.steady(channel) || this.heldHigh(channel);
  }
  private heldHigh(channel: number) {
    return channel >= 1 && channel <= 16 && !!((this.localHold | this.remote) & (1 << (channel - 1)));
  }
  // Room snapshots may update an authored machine level. They must not
  // invoke listeners for press, travel, sound, rewards or quest events.
  refresh?: () => void;
  reconcile(bits: number, mask: number) {
    const next = ((this.bits & ~mask) | (bits & mask)) & 0xffff;
    if (this.bits === next) return;
    this.bits = next;
    this.refresh?.();
  }
  reset() {
    this.held = undefined;
    this.remote = 0;
    this.bits = 0;
    this.rules = undefined;
  }
  press(p: Sign) {
    if (!button(p) || p.action === "level") return;
    if (this.reserved(p.channel)) return this.refused(p.channel, p.id, "OBJECTIVE");
    this.director?.happen("press-" + p.id);
  }
  send(channel: number, on: boolean, source = "director", action: Signal["action"] = "director") {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16 || typeof on !== "boolean")
      throw Error("Invalid signal.");
    if (this.reserved(channel)) return this.refused(channel, source, "OBJECTIVE");
    const bit = 1 << (channel - 1);
    this.bits = on ? this.bits | bit : this.bits & ~bit;
    for (const listener of this.switches) listener(channel, source);
    if (!this.heldHigh(channel)) this.notify(channel, on, source, action);
  }
  private notify(channel: number, on: boolean, source: string, action: Signal["action"]) {
    this.trace.unshift({ channel, on, source, action });
    if (this.trace.length > 16) this.trace.pop();
    for (const listen of this.listeners) listen({ channel, on, source, action });
  }
}
